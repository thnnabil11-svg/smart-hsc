import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { rawDb, type Db, type Stmt } from './db'
import { localSampleCatalog } from './local-sample-catalog'
import { normalizeSupportContact } from './support'

// Genuinely workable backend (2026-12-16; Turso/Vercel-ready
// 2026-12-22): one async SQL layer (src/lib/db.ts) — Turso/libSQL over
// HTTPS when TURSO_DATABASE_URL/TURSO_AUTH_TOKEN are set (Vercel), a
// local node:sqlite file otherwise (outside the project zip, so
// accounts/payments never ship in a package).
export type { Db, Stmt }

export type Role = 'student' | 'admin'
export type Avatar = 'boy' | 'girl'
export const normalizeAvatar = (v: unknown): Avatar => v === 'girl' ? 'girl' : 'boy'
export type UserRow = {
  id: string
  email: string
  password_hash: string
  role: Role
  batch: string
  lifetime: number
  created_at: string
  email_verified: number
  totp_secret: string | null
  totp_pending_secret: string | null
  totp_enabled: number
  avatar: Avatar
}

let initPromise: Promise<Db> | undefined

// Initialized once per process: schema + additive columns + seed.
// Concurrent first requests share the same promise; a failed init is
// retried on the next request instead of caching the rejection.
export function getDb(): Promise<Db> {
  if (!initPromise) {
    initPromise = initDb().catch((error) => {
      initPromise = undefined
      throw error
    })
  }
  return initPromise
}

async function initDb(): Promise<Db> {
  const db = rawDb()
  const schema = `
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student',
      batch TEXT NOT NULL DEFAULT '2027', lifetime INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS progress (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      batch TEXT NOT NULL, book_id TEXT NOT NULL, chapter_id TEXT NOT NULL,
      value INTEGER NOT NULL, updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, batch, book_id, chapter_id));
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, subject TEXT NOT NULL,
      category TEXT NOT NULL, theme TEXT NOT NULL, sample INTEGER NOT NULL DEFAULT 1,
      batches TEXT NOT NULL, department TEXT NOT NULL DEFAULT 'মানবিক',
      sort INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS chapters (
      id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      position INTEGER NOT NULL, chapter_name TEXT, title TEXT NOT NULL,
      is_free INTEGER NOT NULL DEFAULT 0, material_url TEXT,
      status TEXT NOT NULL DEFAULT 'draft');
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
      name TEXT NOT NULL, sender TEXT NOT NULL, trx TEXT NOT NULL,
      amount INTEGER NOT NULL, number TEXT NOT NULL, method TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', submitted TEXT NOT NULL,
      reviewer TEXT, reviewed TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS payments_trx_active
      ON payments(trx) WHERE status IN ('pending','approved');
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS attempts (
      key TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL);
    -- MCQ feature removed 2026-12-22 (Tanvir: flash card is enough).
    -- Tables/rows kept dormant for reversibility; no UI or API serves them.
    CREATE TABLE IF NOT EXISTS mcq_questions (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      stimulus TEXT, question TEXT NOT NULL, options TEXT NOT NULL,
      correct_index INTEGER NOT NULL, explanation TEXT,
      sample INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS mcq_questions_chapter
      ON mcq_questions(book_id, chapter_id, position);
    CREATE TABLE IF NOT EXISTS mcq_results (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      best_correct INTEGER NOT NULL, best_total INTEGER NOT NULL,
      best_percent INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, book_id, chapter_id));
    CREATE TABLE IF NOT EXISTS flashcards (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      front TEXT NOT NULL, back TEXT NOT NULL, explanation TEXT,
      sample INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS flashcards_chapter
      ON flashcards(book_id, chapter_id, position);
    CREATE TABLE IF NOT EXISTS flashcard_state (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      card_id TEXT NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
      state TEXT NOT NULL CHECK (state IN ('known','again')),
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, card_id));
    CREATE TABLE IF NOT EXISTS admin_audit (
      id TEXT PRIMARY KEY, admin_email TEXT NOT NULL, action TEXT NOT NULL,
      target TEXT, detail TEXT, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS admin_audit_created ON admin_audit(created_at);
    CREATE TABLE IF NOT EXISTS email_tokens (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL, used_at TEXT, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS email_tokens_user ON email_tokens(user_id, kind);
    CREATE TABLE IF NOT EXISTS recovery_codes (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL, used_at TEXT,
      PRIMARY KEY (user_id, code_hash));
  `
  await db.batch(
    schema.replace(/^\s*--.*$/gm, '').split(';')
      .map((sql) => sql.trim())
      .filter(Boolean)
      .map((sql) => ({ sql })),
  )
  // Additive security columns (2026-12-16): email verification + admin
  // TOTP 2FA. Existing accounts count as verified (they predate the
  // feature); new signups start unverified. 2FA is opt-in, off default.
  const userColumns = (await db.execute('PRAGMA table_info(users)')).rows as unknown as { name: string }[]
  const hasColumn = (name: string) => userColumns.some((c) => c.name === name)
  if (!hasColumn('email_verified'))
    await db.execute('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1')
  if (!hasColumn('totp_secret'))
    await db.execute('ALTER TABLE users ADD COLUMN totp_secret TEXT')
  if (!hasColumn('totp_pending_secret'))
    await db.execute('ALTER TABLE users ADD COLUMN totp_pending_secret TEXT')
  if (!hasColumn('totp_enabled'))
    await db.execute('ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0')
  // Profile illustration choice (2026-12-22): ছেলে/মেয়ে avatar picked
  // at signup, editable in account settings. Existing users default
  // to the current boy illustration and can change it anytime.
  if (!hasColumn('avatar'))
    await db.execute("ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT 'boy'")
  await cleanupExpired(db)
  // Legacy column: geometric cover patterns were removed 2026-12-22
  // (covers are just colour, 16 variations in `theme`). Column kept
  // dormant for reversibility; nothing reads or writes it now.
  const bookColumns = (await db.execute('PRAGMA table_info(books)')).rows as unknown as { name: string }[]
  if (!bookColumns.some((column) => column.name === 'pattern'))
    await db.execute("ALTER TABLE books ADD COLUMN pattern TEXT NOT NULL DEFAULT 'auto'")
  // Chapter PDF in Cloudflare R2 (2026-12-24): additive columns beside
  // the legacy external material_url, which keeps working for old
  // chapters. pdf_key is the private R2 object key (never sent to
  // students); name/size/uploaded_at are admin display metadata.
  const chapterColumns = (await db.execute('PRAGMA table_info(chapters)')).rows as unknown as { name: string }[]
  const hasChapterColumn = (name: string) => chapterColumns.some((c) => c.name === name)
  if (!hasChapterColumn('pdf_key'))
    await db.execute('ALTER TABLE chapters ADD COLUMN pdf_key TEXT')
  if (!hasChapterColumn('pdf_name'))
    await db.execute('ALTER TABLE chapters ADD COLUMN pdf_name TEXT')
  if (!hasChapterColumn('pdf_size'))
    await db.execute('ALTER TABLE chapters ADD COLUMN pdf_size INTEGER')
  if (!hasChapterColumn('pdf_uploaded_at'))
    await db.execute('ALTER TABLE chapters ADD COLUMN pdf_uploaded_at TEXT')
  await seed(db)
  return db
}

// Cover colour whitelist: 'auto' or one of 16 variations 'c0'..'c15';
// legacy 't0'..'t7' read as the matching colour, anything else 'auto'.
export const normalizeCoverColour = (theme?: string | null) =>
  theme === 'auto' || /^c([0-9]|1[0-5])$/.test(theme ?? '')
    ? (theme as string)
    : /^t[0-7]$/.test(theme ?? '')
      ? `c${(theme as string)[1]}`
      : 'auto'

async function seed(database: Db) {
  const defaults: Record<string, string> = {
    bkash_number: '',
    bkash_method: 'payment',
    price: '90',
    // Tanvir's authorized public WhatsApp support contact
    // (01925450289, supplied 2026-12-22). Admin can change/clear it
    // in the panel; INSERT OR IGNORE means an existing setting wins.
    support_contact: 'https://wa.me/8801925450289',
  }
  for (const [key, value] of Object.entries(defaults))
    await database.execute('INSERT OR IGNORE INTO settings(key,value) VALUES (?,?)', [key, value])
  const count = (await database.execute('SELECT COUNT(*) AS n FROM books', [])).rows[0] as { n: number }
  if (count.n > 0) {
    await seedSampleFlashcards(database)
    return
  }
  const now = new Date().toISOString()
  const stmts: Stmt[] = []
  localSampleCatalog.forEach((book, i) => {
    stmts.push({
      sql: `INSERT INTO books(id,title,subject,category,theme,pattern,sample,batches,department,sort,updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      args: [      book.id, book.title, book.subject, book.category, normalizeCoverColour(book.theme), 'auto',
      book.sample ? 1 : 0, JSON.stringify(book.batches), 'মানবিক', i, now,],
    })
    ;(book.chapters ?? []).forEach((chapter, j) =>
      stmts.push({
        sql: `INSERT INTO chapters(id,book_id,position,chapter_name,title,is_free,material_url,status)
              VALUES (?,?,?,?,?,?,?,?)`,
        args: [        chapter.id ?? randomUUID(), book.id, j, chapter.chapterName ?? null,
        chapter.title, chapter.isFree ? 1 : 0, null, chapter.status ?? 'draft',],
      }),
    )
  })
  await database.batch(stmts)
  await seedSampleFlashcards(database)
}

// One-time নমুনা Smart Flash Card seed (2026-12-22) so Tanvir can test
// the deck. Generic demo cards only — NOT textbook content — clearly
// labelled নমুনা in the UI/admin, on the existing নমুনা sample book only:
// free chapter cards for guests, paid chapter cards for the Lifetime
// lock. The settings marker makes this idempotent: deleting the samples
// in the admin panel never brings them back, and existing users/books/
// payments/progress are never touched.
async function seedSampleFlashcards(database: Db) {
  const marker = (await database.execute("SELECT value FROM settings WHERE key='flashcard_sample_seeded_v1'", [])).rows[0] as { value: string } | undefined
  if (marker) return
  const now = new Date().toISOString()
  ;(await database.execute("INSERT OR IGNORE INTO settings(key,value) VALUES ('flashcard_sample_seeded_v1',?)", [now]))
  const book = (await database.execute("SELECT id FROM books WHERE id='sample-book-1' AND sample=1", [])).rows[0] as { id: string } | undefined
  if (!book) return
  const chapters = (await database.execute('SELECT id, material_url, status FROM chapters WHERE book_id=? ORDER BY position', [book.id])).rows as unknown as
    { id: string; material_url: string | null; status: string }[]
  if (!chapters.length) return
  const freeCards: [string, string, string | null][] = [
    ['নমুনা কার্ড ১: বাংলাদেশের রাজধানী কোনটি?', 'ঢাকা',
      'নমুনা ব্যাখ্যা: বাংলাদেশের রাজধানী ঢাকা।'],
    ['নমুনা কার্ড ২: সপ্তাহে কয় দিন?', '৭ দিন', null],
    ['নমুনা কার্ড ৩: কোনটি একটি ফল — আম, না আলু?', 'আম',
      'নমুনা ব্যাখ্যা: আম একটি ফল।'],
    ['নমুনা কার্ড ৪: ৭ + ৫ = কত?', '১২', null],
    ['নমুনা কার্ড ৫: পড়া মনে রাখার একটি ভালো উপায় কী?',
      'পড়ার পর নিজেকে প্রশ্ন করে যাচাই করা',
      'নমুনা ব্যাখ্যা: নিজেকে যাচাই করলে ভুলগুলো ধরা পড়ে।'],
    ['নমুনা কার্ড ৬: এই কার্ডগুলো কী?',
      'নমুনা কার্ড — আসল বইয়ের পড়া নয়',
      'নমুনা ব্যাখ্যা: আসল কার্ড অ্যাডমিন প্যানেল থেকে যোগ করা হবে।'],
  ]
  const paidCards: [string, string, string | null][] = [
    ['নমুনা কার্ড (Lifetime): কোনটি একটি ঋতুর নাম?', 'বর্ষা', null],
    ['নমুনা কার্ড (Lifetime): কোন রঙটি প্রাথমিক রঙ — লাল, না সবুজ?', 'লাল',
      'নমুনা ব্যাখ্যা: লাল একটি প্রাথমিক রঙ।'],
    ['নমুনা কার্ড (Lifetime): বছরে কয় মাস?', '১২ মাস', null],
  ]
  const stmts: Stmt[] = []
  const insertSql = `INSERT OR IGNORE INTO flashcards
    (id,book_id,chapter_id,front,back,explanation,sample,position,created_at,updated_at)
    VALUES (?,?,?,?,?,?,1,?,?,?)`
  freeCards.forEach(([front, back, explanation], i) =>
    stmts.push({
      sql: insertSql,
      args: [`sample-flashcard-free-${i + 1}`, book.id, chapters[0].id,
        front, back, explanation, i, now, now],
    }),
  )
  if (chapters[1])
    paidCards.forEach(([front, back, explanation], i) =>
      stmts.push({
        sql: insertSql,
        args: [`sample-flashcard-paid-${i + 1}`, book.id, chapters[1].id,
          front, back, explanation, i, now, now],
      }),
    )
  // Free so guests/students can test the deck right away; only while
  // the sample chapter still has no material link and is unpublished.
  // (This marking previously lived in the removed MCQ sample seed.)
  if (!chapters[0].material_url && chapters[0].status !== 'published')
    stmts.push({ sql: 'UPDATE chapters SET is_free=1 WHERE id=?', args: [chapters[0].id] })
  await database.batch(stmts)
}

export const setting = async (key: string) =>
  ((await (await getDb()).execute('SELECT value FROM settings WHERE key=?', [key])).rows[0] as
    | { value: string }
    | undefined)?.value ?? ''

export async function setSetting(key: string, value: string) {
  ;(await (await getDb()).execute('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [key, value]))
}

// Canonical public support contact, or '' when the admin has not set
// one (a legacy/invalid stored value is treated as unset, never shown).
export const supportContact = async () => normalizeSupportContact(await setting('support_contact')) ?? ''

export const price = async () => {
  const value = Number(await setting('price'))
  return Number.isSafeInteger(value) && value > 0 ? value : 90
}

// --- passwords & sessions -------------------------------------------------
// OWASP-recommended scrypt cost (N=2^17, r=8, p=1). The parameters are
// stored in the hash string, so older hashes (N=16384) still verify and
// are transparently rehashed on the next successful login.
export const SCRYPT_N = 131072
const scryptOptions = (n: number, r: number, p: number) => ({
  N: n, r, p, maxmem: 256 * 1024 * 1024,
})
export function hashPassword(password: string) {
  const salt = randomBytes(16)
  const hash = scryptSync(password, salt, 64, scryptOptions(SCRYPT_N, 8, 1))
  return `scrypt$${SCRYPT_N}$8$1$${salt.toString('base64')}$${hash.toString('base64')}`
}

export function verifyPassword(password: string, stored: string) {
  try {
    const [, n, r, p, salt, hash] = stored.split('$')
    const expected = Buffer.from(hash, 'base64')
    const actual = scryptSync(password, Buffer.from(salt, 'base64'), expected.length,
      scryptOptions(Number(n), Number(r), Number(p)))
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

export const passwordNeedsRehash = (stored: string) =>
  Number(stored.split('$')[1]) < SCRYPT_N

// Verified against when the email does not exist, so login timing does
// not reveal whether an account is registered. Not a real credential.
const DUMMY_HASH =
  'scrypt$131072$8$1$Uu+r9lxE2DmWVrowHB5EQA==$u/gSDBNXHH2kMfWMdpX7C/d8QpteiTsoDmA4nLC8dqgSN1RlyArdwAMBpE29uqqH+UeCfkfv9qN23Tth7rLXvg=='
export const dummyVerify = (password: string) => { verifyPassword(password, DUMMY_HASH) }

const COOKIE = 'smart-hsc-session'
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')

export async function createSession(userId: string, request: Request) {
  const token = randomBytes(32).toString('base64url')
  const expires = Date.now() + 7 * 24 * 3600 * 1000
  ;(await (await getDb()).execute('INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)', [tokenHash(token), userId, expires, new Date().toISOString()]))
  const secure =
    request.headers.get('x-forwarded-proto') === 'https' ||
    new URL(request.url).protocol === 'https:'
  ;(await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 3600, secure,
  })
}

export async function currentUser(): Promise<UserRow | null> {
  const token = (await cookies()).get(COOKIE)?.value
  if (!token) return null
  const row = (await (await getDb()).execute(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
       WHERE s.token_hash=? AND s.expires_at>?`, [tokenHash(token), Date.now()])).rows[0] as UserRow | undefined
  return row ?? null
}

export async function destroySession() {
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (token) (await (await getDb()).execute('DELETE FROM sessions WHERE token_hash=?', [tokenHash(token)]))
  jar.delete(COOKIE)
}

export async function cleanupExpired(database?: Db) {
  database ??= await getDb()
  ;(await database.execute('DELETE FROM sessions WHERE expires_at<=?', [Date.now()]))
  try {
    ;(await database.execute('DELETE FROM email_tokens WHERE expires_at<=?', [Date.now()]))
  } catch { /* table created right after on first run */ }
  ;(await database.execute('DELETE FROM attempts WHERE window_start<?', [Date.now() - 24 * 3600 * 1000]))
}

// Admin audit trail: who did what to whom (payment review, lifetime
// grant/revoke, settings, password reset, book delete).
export async function audit(adminEmail: string, action: string, target?: string, detail?: string) {
  ;(await (await getDb()).execute('INSERT INTO admin_audit(id,admin_email,action,target,detail,created_at) VALUES (?,?,?,?,?,?)', [randomUUID(), adminEmail, action, target ?? null, detail ?? null, new Date().toISOString()]))
}

// --- request guards ---------------------------------------------------------
export const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
export const fail = (error: string, status = 400) => reply({ error }, status)

export function sameOriginJson(request: Request) {
  if (request.headers.get('content-type') !== 'application/json') return false
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none') return false
  const origin = request.headers.get('origin')
  if (origin) {
    try {
      if (new URL(origin).host !== request.headers.get('host')) return false
    } catch {
      return false
    }
  }
  return true
}

export const BODY_TOO_LARGE = Symbol('body-too-large')

// JSON body reader with a hard size cap, so a huge payload cannot be
// buffered into memory. Returns BODY_TOO_LARGE, the parsed value, or
// null for malformed JSON.
export async function readJson(request: Request, maxBytes = 64 * 1024) {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) return BODY_TOO_LARGE
  const reader = request.body?.getReader()
  if (!reader) return null
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) { await reader.cancel().catch(() => {}); return BODY_TOO_LARGE }
    chunks.push(value)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return null
  }
}

export async function rateLimited(key: string, limit = 10, windowMs = 15 * 60 * 1000) {
  const database = await getDb()
  const now = Date.now()
  const row = (await database.execute('SELECT * FROM attempts WHERE key=?', [key])).rows[0] as
    | { count: number; window_start: number }
    | undefined
  if (!row || now - row.window_start > windowMs) {
    ;(await database.execute('INSERT INTO attempts(key,count,window_start) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=1, window_start=excluded.window_start', [key, now]))
    return false
  }
  ;(await database.execute('UPDATE attempts SET count=count+1 WHERE key=?', [key]))
  return row.count >= limit
}

// X-Forwarded-For is only trusted when SMART_HSC_TRUST_PROXY=1 (i.e. the
// app sits behind a proxy that sets/strips the header itself). Otherwise
// anyone could rotate the header and bypass the login limiter.
export const clientIp = (request: Request) =>
  process.env.SMART_HSC_TRUST_PROXY === '1'
    ? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
    : 'local'
export const clientKey = (request: Request, email: string) =>
  `${clientIp(request)}:${email.toLowerCase()}`

// Layered auth limiter: per account+IP, per IP, and a global ceiling.
// Returns true when any layer is exceeded.
export async function authRateLimited(request: Request, email: string, limit = 10) {
  await cleanupExpired()
  const ip = clientIp(request)
  const account = await rateLimited(`${ip}:${email.toLowerCase()}`, limit)
  const perIp = await rateLimited(`ip:${ip}`, limit * 3)
  const global = await rateLimited('global:auth', 300)
  return account || perIp || global
}

export const validEmailPassword = (email: unknown, password: unknown, minPassword = 8) =>
  typeof email === 'string' &&
  /^\S+@\S+\.\S+$/.test(email.trim()) &&
  email.trim().length <= 254 &&
  typeof password === 'string' &&
  password.length >= minPassword &&
  password.length <= 128

export async function createUser(email: string, password: string, role: Role, batch = '2027', avatar: Avatar = 'boy') {
  const user: UserRow = {
    id: randomUUID(),
    email: email.trim().toLowerCase(),
    password_hash: hashPassword(password),
    role,
    batch: batch === '2028' ? '2028' : '2027',
    lifetime: role === 'admin' ? 1 : 0,
    created_at: new Date().toISOString(),
    // Admin (created by Tanvir at setup) is trusted; students verify by
    // email when SMTP + enforcement are configured (default off).
    email_verified: role === 'admin' ? 1 : 0,
    totp_secret: null,
    totp_pending_secret: null,
    totp_enabled: 0,
    avatar: normalizeAvatar(avatar),
  }
  ;(await (await getDb()).execute(`INSERT INTO users(id,email,password_hash,role,batch,lifetime,created_at,email_verified,avatar)
       VALUES (?,?,?,?,?,?,?,?,?)`, [user.id, user.email, user.password_hash, user.role, user.batch, user.lifetime, user.created_at, user.email_verified, user.avatar]))
  return user
}

export const userByEmail = async (email: string) =>
  (await (await getDb()).execute('SELECT * FROM users WHERE email=?', [email.trim().toLowerCase()])).rows[0] as UserRow | undefined

export const hasAdmin = async () =>
  Boolean((await (await getDb()).execute("SELECT id FROM users WHERE role='admin' LIMIT 1", [])).rows[0])

// --- catalog ----------------------------------------------------------------
type BookRow = {
  id: string; title: string; subject: string; category: string; theme: string
  pattern?: string; sample: number; batches: string; updated_at: string
}
type ChapterRow = {
  id: string; book_id: string; position: number; chapter_name: string | null
  title: string; is_free: number; material_url: string | null; status: string
  pdf_key: string | null; pdf_name: string | null
  pdf_size: number | null; pdf_uploaded_at: string | null
}

export async function catalog(admin = false) {
  const database = await getDb()
  const books = (await database.execute('SELECT * FROM books ORDER BY sort, title', [])).rows as unknown as BookRow[]
  const chapters = (await database.execute('SELECT * FROM chapters ORDER BY book_id, position', [])).rows as unknown as ChapterRow[]
  const flashcardCounts = new Map<string, { count: number; sampleCount: number }>()
  for (const row of (await database.execute(`SELECT chapter_id, COUNT(*) AS count, SUM(sample) AS sample_count
       FROM flashcards GROUP BY chapter_id`, [])).rows as unknown as { chapter_id: string; count: number; sample_count: number }[])
    flashcardCounts.set(row.chapter_id, { count: row.count, sampleCount: row.sample_count ?? 0 })
  return books.map((book) => ({
    id: book.id,
    title: book.title,
    subject: book.subject,
    category: book.category,
    // Cover colour: 'auto' or 'c0'..'c15' (16 variations, no patterns);
    // legacy values normalized safely, existing colour preserved.
    theme: normalizeCoverColour(book.theme),
    sample: Boolean(book.sample),
    batches: JSON.parse(book.batches) as string[],
    updatedAt: book.updated_at,
    chapters: chapters
      .filter((chapter) => chapter.book_id === book.id)
      // Guard against duplicate chapter rows ever rendering twice.
      .filter((chapter, i, all) => all.findIndex((c) => c.id === chapter.id) === i)
      // Draft/unpublished chapters are admin-only: their titles never
      // reach students/guests. Clearly-marked নমুনা sample books are
      // the one exception (generic demo titles, no material links) so
      // the demo stays testable before real content exists.
      .filter((chapter) => admin || book.sample || chapter.status === 'published')
      .map((chapter) => ({
        id: chapter.id,
        chapterName: chapter.chapter_name,
        title: chapter.title,
        isFree: Boolean(chapter.is_free),
        status: chapter.status,
        // Raw material URLs never leave the server in the catalog —
        // not even free ones. Students open material via /material,
        // which re-checks free/Lifetime entitlement and redirects;
        // paid links additionally need a short-lived signed token.
        // Only the admin editor (admin=true) sees the stored URL.
        materialUrl: admin ? chapter.material_url : null,
        hasMaterial: Boolean(chapter.material_url || chapter.pdf_key),
        // Uploaded R2 PDF: students only learn one exists (viewer
        // route re-checks entitlement and mints a presigned URL);
        // the object key itself is admin/server-only.
        hasPdf: Boolean(chapter.pdf_key),
        pdfName: admin ? chapter.pdf_name : null,
        pdfSize: admin ? chapter.pdf_size : null,
        pdfUploadedAt: admin ? chapter.pdf_uploaded_at : null,
        // Flashcard count only — card text is served by /flashcard after
        // the free/Lifetime access check, never in the catalog.
        flashcardCount: flashcardCounts.get(chapter.id)?.count ?? 0,
        flashcardSampleCount: flashcardCounts.get(chapter.id)?.sampleCount ?? 0,
      })),
  }))
}

export const isMaterialUrl = (value: unknown): value is string => {
  if (typeof value !== 'string' || value.length > 2048 || !URL.canParse(value)) return false
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password && !url.port
}
