import {
  createHash, createHmac, randomBytes, randomUUID, timingSafeEqual,
} from 'node:crypto'
import net from 'node:net'
import tls from 'node:tls'
import { getDb, setting, setSetting } from './workable'

// Extra security layer (2026-12-16, Tanvir: "sob security fix koro"):
// admin TOTP 2FA (opt-in), email verification + password reset tokens,
// dependency-free SMTP sending, and short-lived signed material links.
// Secrets/tokens are never logged; only hashes are stored.

// --- server secret for signed material tokens -------------------------------
// SMART_HSC_SECRET env wins; otherwise a random secret is generated once
// and kept in the settings table (inside the 0600 DB file, never shipped).
export async function serverSecret() {
  if (process.env.SMART_HSC_SECRET) return process.env.SMART_HSC_SECRET
  let secret = await setting('server_secret')
  if (!secret) {
    secret = randomBytes(32).toString('base64url')
    await setSetting('server_secret', secret)
  }
  return secret
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
const b64url = (buf: Buffer) => buf.toString('base64url')

// --- TOTP (RFC 6238, SHA-1, 30s, 6 digits — authenticator-app standard) ----
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export function base32Encode(buf: Buffer) {
  let bits = 0, value = 0, out = ''
  for (const byte of buf) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31]
  return out
}
function base32Decode(text: string) {
  let bits = 0, value = 0
  const bytes: number[] = []
  for (const char of text.toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    value = (value << 5) | BASE32.indexOf(char)
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}
export const newTotpSecret = () => base32Encode(randomBytes(20))
export function totpCode(secret: string, atMs = Date.now()) {
  const counter = Math.floor(atMs / 30000)
  const msg = Buffer.alloc(8)
  msg.writeBigUInt64BE(BigInt(counter))
  const digest = createHmac('sha1', base32Decode(secret)).update(msg).digest()
  const offset = digest[digest.length - 1] & 15
  const code =
    ((digest[offset] & 127) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3]
  return String(code % 1000000).padStart(6, '0')
}
// ±1 step window for clock drift; constant-time compare.
export function verifyTotp(secret: string, code: string) {
  const given = code.replace(/\D/g, '')
  if (given.length !== 6) return false
  for (const drift of [-30000, 0, 30000]) {
    const expected = Buffer.from(totpCode(secret, Date.now() + drift))
    if (timingSafeEqual(expected, Buffer.from(given))) return true
  }
  return false
}
export const totpUri = (secret: string, email: string) =>
  `otpauth://totp/${encodeURIComponent(`Smart HSC:${email}`)}?secret=${secret}` +
  `&issuer=${encodeURIComponent('Smart HSC')}&digits=6&period=30`

// Recovery codes: shown once at enrollment, stored only as SHA-256 hashes.
export async function issueRecoveryCodes(userId: string) {
  const database = await getDb()
  ;(await database.execute('DELETE FROM recovery_codes WHERE user_id=?', [userId]))
  const codes: string[] = []
  const stmts = []
  for (let i = 0; i < 8; i++) {
    const raw = randomBytes(6).toString('hex').toUpperCase()
    const code = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`
    codes.push(code)
    stmts.push({
      sql: 'INSERT INTO recovery_codes(user_id,code_hash,used_at) VALUES (?,?,NULL)',
      args: [userId, sha256(code.replace(/-/g, ''))],
    })
  }
  await database.batch(stmts)
  return codes
}
export async function consumeRecoveryCode(userId: string, code: string) {
  const normalized = code.replace(/[^0-9A-Za-z]/g, '').toUpperCase()
  if (normalized.length !== 12) return false
  const result = (await (await getDb()).execute('UPDATE recovery_codes SET used_at=? WHERE user_id=? AND code_hash=? AND used_at IS NULL', [new Date().toISOString(), userId, sha256(normalized)]))
  return result.changes === 1
}

// --- email tokens (verification / password reset) ---------------------------
// Random token in the email link; only its SHA-256 hash is stored.
// Single-use, expiring; issuing a new one invalidates older ones.
export type EmailTokenKind = 'verify' | 'reset'
const TOKEN_TTL: Record<EmailTokenKind, number> = {
  verify: 24 * 3600 * 1000,
  reset: 3600 * 1000,
}
export async function issueEmailToken(userId: string, kind: EmailTokenKind) {
  const database = await getDb()
  ;(await database.execute('DELETE FROM email_tokens WHERE user_id=? AND kind=? AND used_at IS NULL', [userId, kind]))
  const token = randomBytes(32).toString('base64url')
  ;(await database.execute('INSERT INTO email_tokens(id,user_id,kind,token_hash,expires_at,used_at,created_at) VALUES (?,?,?,?,?,NULL,?)', [randomUUID(), userId, kind, sha256(token), Date.now() + TOKEN_TTL[kind], new Date().toISOString()]))
  return token
}
// Returns the user id and burns the token (single-use), or null.
export async function consumeEmailToken(token: string, kind: EmailTokenKind) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null
  const database = await getDb()
  const row = (await database.execute('SELECT id,user_id FROM email_tokens WHERE token_hash=? AND kind=? AND used_at IS NULL AND expires_at>?', [sha256(token), kind, Date.now()])).rows[0] as { id: string; user_id: string } | undefined
  if (!row) return null
  const result = (await database.execute('UPDATE email_tokens SET used_at=? WHERE id=? AND used_at IS NULL', [new Date().toISOString(), row.id]))
  return result.changes === 1 ? row.user_id : null
}

// --- SMTP sending (dependency-free) -----------------------------------------
// Configure via env: SMTP_HOST, SMTP_PORT (587 STARTTLS default, 465
// implicit TLS with SMTP_SECURE=1), SMTP_USER, SMTP_PASS, SMTP_FROM,
// APP_BASE_URL (public origin used in email links). Without SMTP_HOST,
// sending is disabled and callers must not pretend an email was sent.
export const smtpConfigured = () =>
  Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM)
export const appBaseUrl = () =>
  (process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000')
    .replace(/\/+$/, '')
// Email links are only usable when SMTP can send AND the public origin
// for the link is configured — otherwise the reset/verification link
// would point at localhost and strand the student. Until both are set,
// the UI must say email reset is not live yet and route students to
// the support contact / admin manual reset instead of pretending an
// email was sent.
export const emailLinksConfigured = () =>
  smtpConfigured() &&
  Boolean(process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL)
// Verification is enforced only when explicitly switched on AND SMTP can
// actually send — otherwise signup would lock students out with no way
// to verify. Default OFF (see .env.example / WORKABLE.md).
export const emailVerificationEnforced = () =>
  process.env.SMART_HSC_REQUIRE_EMAIL_VERIFICATION === '1' && emailLinksConfigured()

type SmtpSocket = net.Socket | tls.TLSSocket
function smtpSession(socket: SmtpSocket, lines: string[], startImmediately = false) {
  return new Promise<void>((resolve, reject) => {
    let buffer = ''
    let step = 0
    const timer = setTimeout(() => { socket.destroy(); reject(new Error('smtp timeout')) }, 15000)
    const fail = (error: Error) => { clearTimeout(timer); socket.destroy(); reject(error) }
    socket.on('error', fail)
    if (startImmediately && lines.length) socket.write(`${lines[step++]}\r\n`)
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      // Wait for a complete reply (last line "NNN " not "NNN-").
      if (!/\r\n\d{3} /.test(`\r\n${buffer}`) && !/^\d{3} /.test(buffer)) return
      const reply = buffer
      buffer = ''
      const code = Number(reply.slice(0, 3))
      if (code >= 400) return fail(new Error(`smtp ${code}`))
      if (step >= lines.length) {
        clearTimeout(timer)
        socket.end()
        return resolve()
      }
      socket.write(`${lines[step++]}\r\n`)
    })
  })
}

export async function sendEmail(to: string, subject: string, text: string) {
  if (!emailLinksConfigured()) return false
  const host = process.env.SMTP_HOST as string
  const port = Number(process.env.SMTP_PORT || 587)
  const secure = process.env.SMTP_SECURE === '1' || port === 465
  const from = process.env.SMTP_FROM as string
  const user = process.env.SMTP_USER || ''
  const pass = process.env.SMTP_PASS || ''
  const ehlo = `EHLO ${new URL(appBaseUrl()).hostname || 'localhost'}`
  const headers = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(text).toString('base64').replace(/(.{76})/g, '$1\r\n'),
    '.',
  ].join('\r\n')
  const authLines = user
    ? ['AUTH LOGIN', Buffer.from(user).toString('base64'),
       Buffer.from(pass).toString('base64')]
    : []
  const mailLines = [
    `MAIL FROM:<${from.replace(/^.*<|>.*$/g, '')}>`,
    `RCPT TO:<${to}>`,
    'DATA',
    headers,
    'QUIT',
  ]
  if (secure) {
    const socket = tls.connect({ host, port, servername: host })
    await smtpSession(socket, [ehlo, ...authLines, ...mailLines])
    return true
  }
  // Plain connect, then STARTTLS upgrade when the server offers it
  // (required if credentials are configured, except on localhost relays).
  const plain = net.connect({ host, port })
  await new Promise<void>((resolve, reject) => {
    let buffer = ''
    const timer = setTimeout(() => { plain.destroy(); reject(new Error('smtp timeout')) }, 15000)
    plain.on('error', (e) => { clearTimeout(timer); reject(e) })
    let greeted = false
    plain.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      if (!/\d{3} [^\r\n]*\r\n$/.test(buffer)) return
      const reply = buffer
      buffer = ''
      if (!greeted) {
        greeted = true
        plain.write(`${ehlo}\r\n`)
        return
      }
      clearTimeout(timer)
      plain.removeAllListeners('data')
      plain.removeAllListeners('error')
      const offersStartTls = /250[ -]STARTTLS/i.test(reply)
      if (!offersStartTls) {
        if (user && host !== 'localhost' && host !== '127.0.0.1') {
          plain.destroy()
          return reject(new Error('smtp: STARTTLS not offered'))
        }
        smtpSession(plain, [...authLines, ...mailLines], true).then(resolve, reject)
        return
      }
      plain.write('STARTTLS\r\n')
      plain.once('data', () => {
        const upgraded = tls.connect({ socket: plain, servername: host }, () => {
          smtpSession(upgraded, [ehlo, ...authLines, ...mailLines], true).then(resolve, reject)
        })
        upgraded.on('error', reject)
      })
    })
  })
  return true
}

export async function sendVerificationEmail(email: string, token: string) {
  const link = `${appBaseUrl()}/#verify?token=${encodeURIComponent(token)}`
  return sendEmail(
    email,
    'Smart HSC — ইমেইল যাচাই করো',
    `Smart HSC-তে স্বাগতম!\n\nতোমার ইমেইল যাচাই করতে এই লিংকে যাও (২৪ ঘণ্টা পর্যন্ত কাজ করবে):\n${link}\n\nতুমি অ্যাকাউন্ট না খুলে থাকলে এই ইমেইলটি উপেক্ষা করো।\n— Smart HSC`,
  )
}
export async function sendResetEmail(email: string, token: string) {
  const link = `${appBaseUrl()}/#reset?token=${encodeURIComponent(token)}`
  return sendEmail(
    email,
    'Smart HSC — পাসওয়ার্ড বদলাও',
    `পাসওয়ার্ড বদলাতে এই লিংকে যাও (১ ঘণ্টা পর্যন্ত কাজ করবে, একবারই ব্যবহার করা যাবে):\n${link}\n\nতুমি অনুরোধ না করে থাকলে এই ইমেইলটি উপেক্ষা করো — তোমার পাসওয়ার্ড আগেরটাই থাকবে।\n— Smart HSC`,
  )
}

// --- signed short-lived material links --------------------------------------
// The raw paid material URL never appears in catalog HTML/payloads. An
// entitled student gets a 5-minute HMAC token bound to their account +
// chapter; /material re-checks entitlement before redirecting. Honest
// limit: once redirected, the final external URL can be copied/shared —
// only an expiring-URL host or in-app viewer can prevent that.
const MATERIAL_TTL_MS = 5 * 60 * 1000
export async function materialToken(userId: string, bookId: string, chapterId: string) {
  const payload = b64url(Buffer.from(JSON.stringify({
    u: userId, b: bookId, c: chapterId, exp: Date.now() + MATERIAL_TTL_MS,
  })))
  const signature = b64url(
    createHmac('sha256', await serverSecret()).update(`material.${payload}`).digest(),
  )
  return `${payload}.${signature}`
}
export async function verifyMaterialToken(token: string) {
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null
  const expected = b64url(
    createHmac('sha256', await serverSecret()).update(`material.${payload}`).digest(),
  )
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as
      { u: string; b: string; c: string; exp: number }
    if (!data.u || !data.b || !data.c || data.exp <= Date.now()) return null
    return data
  } catch {
    return null
  }
}
