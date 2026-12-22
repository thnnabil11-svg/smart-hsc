import { randomBytes } from 'node:crypto'
import {
  audit, BODY_TOO_LARGE, currentUser, fail, getDb, hashPassword, rateLimited,
  readJson, reply, sameOriginJson, setSetting, supportContact, verifyPassword,
} from '@/lib/workable'
import {
  consumeRecoveryCode, emailLinksConfigured, issueRecoveryCodes,
  newTotpSecret, totpUri, verifyTotp,
} from '@/lib/security'
import { normalizeSupportContact } from '@/lib/support'

async function requireAdmin() {
  const user = await currentUser()
  return user?.role === 'admin' ? user : null
}

export async function GET() {
  if (!(await requireAdmin()))
    return fail('প্রথমে অ্যাডমিন হিসেবে লগইন করো।', 403)
  const database = await getDb()
  const users = (await database.execute(`SELECT u.id,u.email,u.role,u.batch,u.lifetime,u.created_at,
         (SELECT COUNT(*) FROM payments p WHERE p.user_id=u.id) AS payments,
         (SELECT COUNT(*) FROM progress pr WHERE pr.user_id=u.id) AS progress_rows
       FROM users u ORDER BY u.created_at DESC LIMIT 500`, [])).rows as unknown as Record<string, unknown>[]
  const stats = (await database.execute(`SELECT (SELECT COUNT(*) FROM users) AS users,
         (SELECT COUNT(*) FROM users WHERE lifetime=1) AS lifetime,
         (SELECT COUNT(*) FROM payments WHERE status='pending') AS pending,
         (SELECT COUNT(*) FROM books) AS books`, [])).rows[0]
  const auditLog = (await database.execute(`SELECT admin_email, action, target, detail, created_at
       FROM admin_audit ORDER BY created_at DESC LIMIT 50`, [])).rows as unknown as Record<string, unknown>[]
  const me = await currentUser()
  return reply({
    totpEnabled: Boolean(me?.totp_enabled),
    supportContact: await supportContact(),
    emailResetAvailable: emailLinksConfigured(),
    stats,
    users: users.map((user) => ({
      id: user.id, email: user.email, role: user.role, batch: user.batch,
      lifetime: Boolean(user.lifetime), createdAt: user.created_at,
      payments: user.payments, progressRows: user.progress_rows,
    })),
    audit: auditLog.map((row) => ({
      admin: row.admin_email, action: row.action, target: row.target,
      detail: row.detail, at: row.created_at,
    })),
  })
}

export async function POST(request: Request) {
  const admin = await requireAdmin()
  if (!admin) return fail('প্রথমে অ্যাডমিন হিসেবে লগইন করো।', 403)
  if (!sameOriginJson(request)) return fail('অনুরোধটি সঠিক নয়।', 403)
  const parsed = await readJson(request)
  if (parsed === BODY_TOO_LARGE) return fail('অনুরোধটি অনেক বড়।', 413)
  const data = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>
  const database = await getDb()

  // Public support contact (email / phone / WhatsApp link) shown in
  // login, forgot-password, footer, privacy and payment help. Empty
  // clears it; the site then honestly says no contact is set yet.
  if (data.action === 'support-contact') {
    const normalized = normalizeSupportContact(data.supportContact)
    if (normalized === null)
      return fail('সাপোর্ট যোগাযোগ সঠিক নয়। ইমেইল, মোবাইল নম্বর (01… / +8801…) অথবা WhatsApp লিংক (https://wa.me/…) দিন, অথবা খালি রেখে মুছে ফেলুন।')
    await setSetting('support_contact', normalized)
    await audit(admin.email, 'support-contact', normalized || '(cleared)')
    return reply({ saved: true, supportContact: normalized })
  }

  if (data.action === 'lifetime') {
    if (typeof data.userId !== 'string' || data.userId.length > 100 ||
        typeof data.lifetime !== 'boolean')
      return fail('অনুরোধটি সঠিক নয়।')
    if (data.userId === admin.id && !data.lifetime)
      return fail('নিজের Lifetime Access বন্ধ করা যাবে না।')
    const target = (await database.execute('SELECT email FROM users WHERE id=?', [data.userId])).rows[0] as { email: string } | undefined
    if (!target) return fail('ব্যবহারকারী পাওয়া যায়নি।', 404)
    ;(await database.execute('UPDATE users SET lifetime=? WHERE id=?', [data.lifetime ? 1 : 0, data.userId]))
    await audit(admin.email, data.lifetime ? 'lifetime-grant' : 'lifetime-revoke', target.email)
    return reply({ saved: true })
  }

  // Manual password recovery (the fallback while SMTP email reset is
  // not configured, and for students who cannot use their inbox):
  // admin sets a one-time temporary password and tells it to the
  // student directly via the support contact. All of the student's
  // sessions are revoked. Shown once — only its hash is stored.
  if (data.action === 'reset-password') {
    if (typeof data.userId !== 'string' || data.userId.length > 100)
      return fail('অনুরোধটি সঠিক নয়।')
    const target = (await database.execute('SELECT email, role FROM users WHERE id=?', [data.userId])).rows[0] as { email: string; role: string } | undefined
    if (!target) return fail('ব্যবহারকারী পাওয়া যায়নি।', 404)
    if (target.role !== 'student')
      return fail('অ্যাডমিন অ্যাকাউন্টের পাসওয়ার্ড এখান থেকে রিসেট করা যাবে না।', 403)
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
    const temporaryPassword = [...randomBytes(16)]
      .map((byte) => alphabet[byte % alphabet.length]).join('')
    await database.batch([
      { sql: 'UPDATE users SET password_hash=? WHERE id=?',
        args: [hashPassword(temporaryPassword), data.userId] },
      { sql: 'DELETE FROM sessions WHERE user_id=?', args: [data.userId] },
    ])
    await audit(admin.email, 'password-reset', target.email)
    return reply({ saved: true, temporaryPassword })
  }

  // --- admin TOTP 2FA (opt-in, off by default) ---
  if (data.action === 'totp-enroll') {
    if (typeof data.password !== 'string' || !verifyPassword(data.password, admin.password_hash))
      return fail('পাসওয়ার্ড সঠিক নয়।')
    if (admin.totp_enabled) return fail('2FA আগেই চালু আছে। আগে বন্ধ করে আবার চালু করুন।', 409)
    const secret = newTotpSecret()
    ;(await database.execute('UPDATE users SET totp_pending_secret=? WHERE id=?', [secret, admin.id]))
    await audit(admin.email, 'totp-enroll-started', admin.email)
    return reply({ saved: true, secret, uri: totpUri(secret, admin.email) })
  }
  if (data.action === 'totp-confirm') {
    if (await rateLimited(`totp:${admin.id}`, 10))
      return fail('অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।', 429)
    const pending = admin.totp_pending_secret
    if (!pending) return fail('আগে 2FA চালুর ধাপ শুরু করুন।', 409)
    if (typeof data.code !== 'string' || !verifyTotp(pending, data.code))
      return fail('কোডটি সঠিক নয়। Authenticator অ্যাপের ৬ সংখ্যার কোড দিন।')
    let recoveryCodes: string[]
    {
      ;(await database.execute('UPDATE users SET totp_secret=?, totp_pending_secret=NULL, totp_enabled=1 WHERE id=?', [pending, admin.id]))
      recoveryCodes = await issueRecoveryCodes(admin.id)
    }
    await audit(admin.email, 'totp-enabled', admin.email)
    // Recovery codes are shown exactly once; only hashes are stored.
    return reply({ saved: true, recoveryCodes })
  }
  if (data.action === 'totp-disable') {
    if (await rateLimited(`totp:${admin.id}`, 10))
      return fail('অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।', 429)
    if (typeof data.password !== 'string' || !verifyPassword(data.password, admin.password_hash))
      return fail('পাসওয়ার্ড সঠিক নয়।')
    if (!admin.totp_enabled || !admin.totp_secret)
      return fail('2FA চালু নেই।', 409)
    const code = typeof data.code === 'string' ? data.code.trim() : ''
    if (!verifyTotp(admin.totp_secret, code) && !await consumeRecoveryCode(admin.id, code))
      return fail('কোডটি সঠিক নয়।')
    {
      ;(await database.execute('UPDATE users SET totp_secret=NULL, totp_pending_secret=NULL, totp_enabled=0 WHERE id=?', [admin.id]))
      ;(await database.execute('DELETE FROM recovery_codes WHERE user_id=?', [admin.id]))
    }
    await audit(admin.email, 'totp-disabled', admin.email)
    return reply({ saved: true })
  }

  return fail('অনুরোধটি সঠিক নয়।')
}
