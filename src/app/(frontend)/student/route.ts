import { randomBytes } from 'node:crypto'
import {
  audit, authRateLimited, BODY_TOO_LARGE, createSession, createUser, currentUser,
  destroySession, dummyVerify, fail, getDb, hashPassword, passwordNeedsRehash,
  normalizeAvatar, price, rateLimited, readJson, reply, sameOriginJson, supportContact,
  userByEmail, validEmailPassword, verifyPassword,
} from '@/lib/workable'
import {
  consumeEmailToken, consumeRecoveryCode, emailLinksConfigured,
  emailVerificationEnforced, issueEmailToken, sendResetEmail,
  sendVerificationEmail, verifyTotp,
} from '@/lib/security'

const result = async (extra: Record<string, unknown> = {}) => {
  const user = await currentUser()
  const study: Record<string, number> = {}
  if (user) {
    const rows = (await (await getDb()).execute('SELECT batch,book_id,chapter_id,value FROM progress WHERE user_id=?', [user.id])).rows as unknown as { batch: string; book_id: string; chapter_id: string; value: number }[]
    for (const row of rows) {
      study[`${row.batch}:${row.book_id}:${row.chapter_id}`] = row.value
    }
  }
  return reply({
    email: user?.email || '', study, canReview: user?.role === 'admin',
    batch: user?.batch || '2027', lifetime: Boolean(user?.lifetime), price: await price(),
    emailVerified: user ? Boolean(user.email_verified) : false,
    avatar: user ? normalizeAvatar(user.avatar) : 'boy',
    emailVerificationEnforced: emailVerificationEnforced(),
    // Public help info for the login/forgot-password/footer UI.
    supportContact: await supportContact(),
    emailResetAvailable: emailLinksConfigured(),
    ...extra,
  })
}

export async function GET() { return result() }

// Same reply whether or not the email is registered (no account
// enumeration). When email sending is not configured yet, say so
// plainly — never pretend a link was sent — and point to the support
// contact / admin manual reset instead.
const genericEmailReply = async () =>
  result({
    message: emailLinksConfigured()
      ? 'ইমেইলটির অ্যাকাউন্ট থাকলে সেখানে একটি লিংক পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার দেখো।'
      : await supportContact()
        ? 'ইমেইল দিয়ে পাসওয়ার্ড বদলানোর ব্যবস্থা এখনো চালু হয়নি, তাই কোনো ইমেইল পাঠানো হয়নি। নিচের সাপোর্ট যোগাযোগে তোমার অ্যাকাউন্টের ইমেইল জানাও — অ্যাডমিন যাচাই করে অস্থায়ী পাসওয়ার্ড দিতে পারবেন।'
        : 'ইমেইল দিয়ে পাসওয়ার্ড বদলানোর ব্যবস্থা এখনো চালু হয়নি, তাই কোনো ইমেইল পাঠানো হয়নি। সাপোর্ট যোগাযোগও এখনো বসানো হয়নি — অ্যাডমিনের সঙ্গে অন্য উপায়ে যোগাযোগ করে অস্থায়ী পাসওয়ার্ড চাও।',
  })

export async function POST(req: Request) {
  if (!sameOriginJson(req)) return fail('অনুরোধটি সঠিক নয়।', 403)
  const parsed = await readJson(req)
  if (parsed === BODY_TOO_LARGE) return fail('অনুরোধটি অনেক বড়।', 413)
  const data = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>
  const { action, email, password, batch, book, chapter, value } = data
  if (action === 'logout') { await destroySession(); return result() }

  // --- email verification / password reset (token from email link) ---
  if (action === 'verify-email' || action === 'reset-password') {
    const token = typeof data.token === 'string' ? data.token : ''
    if (await rateLimited(`email-token:${token.slice(0, 16)}`, 10))
      return fail('অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করো।', 429)
    if (action === 'verify-email') {
      const userId = await consumeEmailToken(token, 'verify')
      if (!userId) return fail('লিংকটির মেয়াদ শেষ বা আগেই ব্যবহার করা হয়েছে। নতুন লিংক চাও।')
      ;(await (await getDb()).execute('UPDATE users SET email_verified=1 WHERE id=?', [userId]))
      return result({ message: 'ইমেইল যাচাই সম্পন্ন হয়েছে। এখন লগইন করো।' })
    }
    const newPassword = data.newPassword
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128)
      return fail('অন্তত ৮ অক্ষরের নতুন পাসওয়ার্ড দাও।')
    const userId = await consumeEmailToken(token, 'reset')
    if (!userId) return fail('লিংকটির মেয়াদ শেষ বা আগেই ব্যবহার করা হয়েছে। নতুন লিংক চাও।')
    const database = await getDb()
    // Reset link proves inbox ownership, so the email counts verified.
    await database.batch([
      { sql: 'UPDATE users SET password_hash=?, email_verified=1 WHERE id=?',
        args: [hashPassword(newPassword), userId] },
      { sql: 'DELETE FROM sessions WHERE user_id=?', args: [userId] },
    ])
    await destroySession()
    return result({ message: 'পাসওয়ার্ড বদলানো হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করো।' })
  }
  if (action === 'request-reset' || action === 'resend-verification') {
    if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email.trim()))
      return fail('সঠিক ইমেইল দাও।')
    if (await authRateLimited(req, email, 5))
      return fail('অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করো।', 429)
    const user = await userByEmail(email)
    // Always the same reply: never reveal whether the email is
    // registered. No token is issued while email sending is off.
    if (user && emailLinksConfigured()) {
      try {
        if (action === 'request-reset')
          await sendResetEmail(user.email, await issueEmailToken(user.id, 'reset'))
        else if (!user.email_verified)
          await sendVerificationEmail(user.email, await issueEmailToken(user.id, 'verify'))
      } catch { /* sending failure must not leak account existence */ }
    }
    return await genericEmailReply()
  }

  if (action === 'signup' || action === 'login' || action === 'admin-login') {
    if (!validEmailPassword(email, password) || typeof email !== 'string' || typeof password !== 'string')
      return fail('সঠিক ইমেইল ও অন্তত ৮ অক্ষরের পাসওয়ার্ড দাও।')
    if (await authRateLimited(req, email))
      return fail('অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করো।', 429)
    if (action === 'signup') {
      if (await userByEmail(email))
        return fail('অ্যাকাউন্ট খোলা যায়নি। ইমেইলটি আগে ব্যবহার করে থাকলে লগইন করো।')
      const user = await createUser(email, password, 'student', typeof batch === 'string' ? batch : undefined, normalizeAvatar(data.avatar))
      if (emailLinksConfigured()) {
        try {
          await sendVerificationEmail(user.email, await issueEmailToken(user.id, 'verify'))
        } catch { /* account still created; resend is available */ }
      }
      if (emailVerificationEnforced()) {
        return result({
          message: 'অ্যাকাউন্ট খোলা হয়েছে। ইমেইলে পাঠানো লিংকে যাচাই করে তারপর লগইন করো।',
        })
      }
      await createSession(user.id, req)
      return result()
    }
    const user = await userByEmail(email)
    if (!user) {
      dummyVerify(password) // same timing as a real verify: no enumeration
      return fail('লগইন হয়নি। ইমেইল ও পাসওয়ার্ড যাচাই করো।')
    }
    if (!verifyPassword(password, user.password_hash))
      return fail('লগইন হয়নি। ইমেইল ও পাসওয়ার্ড যাচাই করো।')
    // Student and admin logins are completely separate, enforced here
    // on the server: each form only ever creates a session for its
    // own role, and no session is touched on a role mismatch.
    if (action === 'login' && user.role === 'admin')
      return fail('এটি অ্যাডমিন অ্যাকাউন্ট। শিক্ষার্থী লগইন দিয়ে অ্যাডমিন লগইন হবে না — পেজের নিচের ফুটার থেকে অ্যাডমিন লগইন ব্যবহার করো।', 403)
    if (action === 'admin-login' && user.role !== 'admin')
      return fail('এটি শিক্ষার্থীর অ্যাকাউন্ট। অ্যাডমিন লগইনে শুধু অ্যাডমিন অ্যাকাউন্ট দিয়ে লগইন করা যাবে।', 403)
    if (emailVerificationEnforced() && user.role === 'student' && !user.email_verified)
      return fail('আগে ইমেইল যাচাই করো। লিংক না পেলে নিচে থেকে আবার পাঠাও।', 403)
    // Admin TOTP 2FA (opt-in): password alone is not enough once enabled.
    if (action === 'admin-login' && user.totp_enabled && user.totp_secret) {
      const code = typeof data.totp === 'string' ? data.totp.trim() : ''
      if (!code) return result({ totpRequired: true })
      const ok = verifyTotp(user.totp_secret, code) ||
        await consumeRecoveryCode(user.id, code)
      if (!ok) return fail('লগইন হয়নি। ইমেইল ও পাসওয়ার্ড যাচাই করো।')
    }
    if (passwordNeedsRehash(user.password_hash))
      await (await getDb()).execute('UPDATE users SET password_hash=? WHERE id=?', [hashPassword(password), user.id])
    await createSession(user.id, req)
    if (action === 'admin-login') await audit(user.email, 'admin-login', user.email)
    return result()
  }
  const user = await currentUser()
  if (!user) return fail('আবার লগইন করো।', 401)

  // --- own-data export (JSON download, own account only) ---
  if (action === 'export') {
    const database = await getDb()
    return reply({
      exportedAt: new Date().toISOString(),
      account: {
        email: user.email, role: user.role, batch: user.batch,
        lifetimeAccess: Boolean(user.lifetime),
        emailVerified: Boolean(user.email_verified), createdAt: user.created_at,
        avatar: normalizeAvatar(user.avatar),
      },
      progress: (await database.execute('SELECT batch,book_id,chapter_id,value,updated_at FROM progress WHERE user_id=? ORDER BY updated_at', [user.id])).rows,
      mcqResults: (await database.execute('SELECT book_id,chapter_id,best_correct,best_total,best_percent,attempts,updated_at FROM mcq_results WHERE user_id=?', [user.id])).rows,
      flashcardState: (await database.execute('SELECT card_id,state,updated_at FROM flashcard_state WHERE user_id=? ORDER BY updated_at', [user.id])).rows,
      payments: (await database.execute('SELECT name,sender,trx,amount,number,method,status,submitted,reviewed FROM payments WHERE user_id=? ORDER BY submitted', [user.id])).rows,
    })
  }

  // --- account deletion (password-confirmed, students only) ---
  // Personal data is deleted/anonymized; payment rows keep only
  // amount/TrxID/status for accounting, with name/sender wiped.
  if (action === 'delete-account') {
    if (user.role === 'admin')
      return fail('অ্যাডমিন অ্যাকাউন্ট এখান থেকে মুছে ফেলা যাবে না।', 403)
    if (typeof password !== 'string' || !verifyPassword(password, user.password_hash))
      return fail('পাসওয়ার্ড সঠিক নয়। অ্যাকাউন্ট মোছা হয়নি।')
    if (await rateLimited(`delete:${user.id}`, 5))
      return fail('অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করো।', 429)
    const database = await getDb()
    await database.batch([
      { sql: 'DELETE FROM sessions WHERE user_id=?', args: [user.id] },
      { sql: 'DELETE FROM progress WHERE user_id=?', args: [user.id] },
      { sql: 'DELETE FROM mcq_results WHERE user_id=?', args: [user.id] },
      { sql: 'DELETE FROM flashcard_state WHERE user_id=?', args: [user.id] },
      { sql: 'DELETE FROM email_tokens WHERE user_id=?', args: [user.id] },
      { sql: 'DELETE FROM recovery_codes WHERE user_id=?', args: [user.id] },
      { sql: "UPDATE payments SET name='মুছে ফেলা অ্যাকাউন্ট', sender='00000000000', reviewer=NULL WHERE user_id=?",
        args: [user.id] },
      { sql: `UPDATE users SET email=?, password_hash=?, batch='2027', lifetime=0,
         email_verified=0, totp_secret=NULL, totp_pending_secret=NULL, totp_enabled=0
         WHERE id=?`,
        args: [`deleted-${user.id}@deleted.invalid`,
          hashPassword(randomBytes(32).toString('base64url')), user.id] },
    ])
    await destroySession()
    return result({ message: 'তোমার অ্যাকাউন্ট ও ব্যক্তিগত তথ্য মুছে ফেলা হয়েছে।' })
  }

  if (action === 'change-password') {
    const newPassword = data.newPassword
    if (typeof password !== 'string' || !verifyPassword(password, user.password_hash))
      return fail('বর্তমান পাসওয়ার্ড সঠিক নয়।')
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128)
      return fail('অন্তত ৮ অক্ষরের নতুন পাসওয়ার্ড দাও।')
    const database = await getDb()
    ;(await database.execute('UPDATE users SET password_hash=? WHERE id=?', [hashPassword(newPassword), user.id]))
    ;(await database.execute('DELETE FROM sessions WHERE user_id=?', [user.id]))
    await createSession(user.id, req)
    return result({ message: 'পাসওয়ার্ড বদলানো হয়েছে। অন্য ডিভাইসের লগইন বন্ধ করা হয়েছে।' })
  }
  if (action === 'logout-all') {
    ;(await (await getDb()).execute('DELETE FROM sessions WHERE user_id=?', [user.id]))
    await destroySession()
    return result()
  }

  if (action === 'avatar') {
    if (data.avatar !== 'boy' && data.avatar !== 'girl')
      return fail('প্রোফাইল ছবি সঠিক নয়।')
    ;(await (await getDb()).execute('UPDATE users SET avatar=? WHERE id=?', [data.avatar, user.id]))
    return result({ message: 'প্রোফাইল ছবি বদলানো হয়েছে।' })
  }
  if (action === 'batch') {
    if (batch !== '2027' && batch !== '2028') return fail('ব্যাচ সঠিক নয়।')
    ;(await (await getDb()).execute('UPDATE users SET batch=? WHERE id=?', [batch, user.id]))
    return result()
  }
  if (
    action !== 'save' || typeof book !== 'string' || typeof chapter !== 'string' ||
    book.length > 100 || chapter.length > 100 ||
    (batch !== '2027' && batch !== '2028') ||
    ![25, 50, 75, 100].includes(value as number)
  ) return fail('অগ্রগতি সঠিক নয়।')
  const row = (await (await getDb()).execute(`SELECT b.batches, b.sample, c.status, c.is_free
       FROM books b JOIN chapters c ON c.book_id=b.id
       WHERE b.id=? AND c.id=?`, [book, chapter])).rows[0] as
    | { batches: string; sample: number; status: string; is_free: number }
    | undefined
  if (!row || !(JSON.parse(row.batches) as string[]).includes(batch))
    return fail('অধ্যায়টি পাওয়া যায়নি।')
  // Progress only for published chapters the student can actually read
  // (free, Lifetime, or admin). নমুনা sample books stay markable so the
  // demo flow remains testable.
  const entitled = row.is_free === 1 || user.lifetime === 1 || user.role === 'admin'
  if (!row.sample && (row.status !== 'published' || !entitled))
    return fail('এই অধ্যায়ের অগ্রগতি এখন সেভ করা যাবে না।', 403)
  ;(await (await getDb()).execute(`INSERT INTO progress(user_id,batch,book_id,chapter_id,value,updated_at)
       VALUES (?,?,?,?,?,?)
       ON CONFLICT(user_id,batch,book_id,chapter_id)
       DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`, [user.id, batch as string, book, chapter, value as number, new Date().toISOString()]))
  return result()
}
