import { randomUUID } from 'node:crypto'
import {
  audit, BODY_TOO_LARGE, currentUser, fail, getDb, isMaterialUrl, price,
  readJson, reply, sameOriginJson, setSetting, setting, supportContact,
} from '@/lib/workable'
import { materialToken } from '@/lib/security'
import { normalizeSupportContact } from '@/lib/support'

// Pending payment applications expire after 48 hours so a typo'd or
// squatted TrxID cannot lock a student (or the real payer) forever.
// Expired/rejected/cancelled TrxIDs are released: the unique index only
// covers pending/approved rows.
const PENDING_TTL_MS = 48 * 3600 * 1000
async function expirePendingPayments() {
  const cutoff = new Date(Date.now() - PENDING_TTL_MS).toISOString()
  ;(await (await getDb()).execute("UPDATE payments SET status='expired', reviewed=? WHERE status='pending' AND submitted<?", [new Date().toISOString(), cutoff]))
}

const digits = (text: string) =>
  text.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
const mobile = /^01[3-9]\d{8}$/
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const settings = async () => ({
  number: await setting('bkash_number'),
  method: await setting('bkash_method') === 'send' ? 'send' : 'payment',
  price: await price(),
  supportContact: await supportContact(),
})

type PaymentRow = {
  id: string; user_id: string; name: string; sender: string; trx: string
  amount: number; number: string; method: string; status: string
  submitted: string; reviewer: string | null; reviewed: string | null; email: string
}
const publicPayment = (row: PaymentRow) => ({
  id: row.id, student: row.user_id, email: row.email, name: row.name,
  sender: row.sender, trx: row.trx, amount: row.amount, number: row.number,
  method: row.method, status: row.status, submitted: row.submitted,
  reviewer: row.reviewer ?? undefined, reviewed: row.reviewed ?? undefined,
})

export async function POST(request: Request) {
  if (!sameOriginJson(request)) return fail('অনুরোধটি সঠিক নয়।', 403)
  const parsed = await readJson(request)
  if (parsed === BODY_TOO_LARGE) return fail('অনুরোধটি অনেক বড়।', 413)
  const data = parsed as Record<string, unknown> | null
  if (!data || typeof data !== 'object' || Array.isArray(data))
    return fail('অনুরোধটি সঠিক নয়।')
  await expirePendingPayments()
  const user = await currentUser()
  if (['list', 'configure', 'review'].includes(data.action as string)) {
    if (!user || user.role !== 'admin')
      return fail('প্রথমে অ্যাডমিন হিসেবে লগইন করো।', 403)
    return await admin(data, user.email)
  }
  if (!user) return fail('আবার লগইন করো।', 401)
  const database = await getDb()
  const last = (await database.execute(`SELECT p.*, u.email FROM payments p JOIN users u ON u.id=p.user_id
       WHERE p.user_id=? ORDER BY (p.status='approved') DESC, (p.status='pending') DESC, COALESCE(p.reviewed, p.submitted) DESC LIMIT 1`, [user.id])).rows[0] as PaymentRow | undefined
  const status = user.lifetime ? 'approved' : last?.status ?? 'none'
  if (data.action === 'status') {
    // Paid material: never return the raw URL. Entitled students get a
    // 5-minute signed /material token bound to their account; the
    // endpoint re-checks entitlement before redirecting.
    let openPath: string | undefined
    if ((user.lifetime === 1 || user.role === 'admin') &&
        typeof data.book === 'string' && typeof data.chapter === 'string' &&
        data.book.length <= 100 && data.chapter.length <= 100) {
      const chapter = (await database.execute(`SELECT material_url, pdf_key FROM chapters WHERE book_id=? AND id=? AND status='published'`, [data.book as string, data.chapter as string])).rows[0] as { material_url: string | null; pdf_key: string | null } | undefined
      if (chapter?.pdf_key)
        // Uploaded PDF: viewer page re-checks entitlement by session
        // and presigns R2 view/download URLs there.
        openPath = `/pdf-viewer?book=${encodeURIComponent(data.book as string)}&chapter=${encodeURIComponent(data.chapter as string)}`
      else if (chapter?.material_url && isMaterialUrl(chapter.material_url))
        openPath = `/material?token=${await materialToken(user.id, data.book as string, data.chapter as string)}`
    }
    return reply({ ...(await settings()), status, trx: last?.trx, openPath })
  }
  if (data.action === 'cancel') {
    const result = (await database.execute("UPDATE payments SET status='cancelled', reviewed=? WHERE user_id=? AND status='pending'", [new Date().toISOString(), user.id]))
    if (!result.changes) return fail('বাতিল করার মতো কোনো আবেদন নেই।', 409)
    return reply({ ...(await settings()), status: 'cancelled', trx: last?.trx })
  }
  if (data.action !== 'submit') return fail('পেমেন্টের তথ্য সঠিক নয়।')
  const current = await settings()
  const number = digits(text(data.number))
  const sender = digits(text(data.sender))
  const trx = digits(text(data.trx)).toUpperCase()
  const name = text(data.name)
  if (!current.number) return fail('পেমেন্ট আপাতত বন্ধ। এখন টাকা পাঠিও না।', 503)
  if (data.amount !== current.price || number !== current.number || data.method !== current.method || !mobile.test(number))
    return fail('পেমেন্টের তথ্য সঠিক নয়।')
  if (!/^[-\p{L}\p{M} .’']{2,80}$/u.test(name) || !/\p{L}/u.test(name))
    return fail('তোমার পুরো নাম লেখো।')
  if (!mobile.test(sender) || sender === number)
    return fail('যে বিকাশ নম্বর থেকে টাকা পাঠিয়েছ সেটি দাও।')
  if (!/^[0-9A-Z]{10}$/.test(trx))
    return fail('বিকাশের মেসেজ থেকে ১০ অক্ষরের ট্রানজেকশন আইডি দাও।')
  if (status === 'approved') return fail('তোমার Lifetime Access আগেই চালু আছে।', 409)
  if (last?.status === 'pending')
    return fail('তোমার আগের আবেদন যাচাই চলছে। আবার টাকা পাঠিও না।', 409)
  const duplicate = (await database.execute("SELECT id FROM payments WHERE trx=? AND status IN ('pending','approved')", [trx])).rows[0]
  if (duplicate) return fail('এই TrxID দিয়ে আগেই আবেদন করা হয়েছে। আবার টাকা পাঠিও না।', 409)
  try {
    ;(await database.execute(`INSERT INTO payments(id,user_id,name,sender,trx,amount,number,method,status,submitted)
         VALUES (?,?,?,?,?,?,?,?,'pending',?)`, [randomUUID(), user.id, name, sender, trx, current.price, number, current.method, new Date().toISOString()]))
  } catch {
    return fail('এই TrxID দিয়ে আগেই আবেদন করা হয়েছে। আবার টাকা পাঠিও না।', 409)
  }
  return reply({ ...current, status: 'pending', trx })
}

async function admin(data: Record<string, unknown>, reviewerEmail: string) {
  const database = await getDb()
  if (data.action === 'configure') {
    const number = digits(text(data.number))
    const method = data.method
    const newPrice = data.price === undefined ? await price() : data.price
    // Support contact may also be edited here (same setting as the
    // admin panel); omitted = leave unchanged, empty = clear.
    const support = data.supportContact === undefined
      ? undefined
      : normalizeSupportContact(data.supportContact)
    if (
      (number && !mobile.test(number)) ||
      (method !== 'payment' && method !== 'send') ||
      typeof newPrice !== 'number' || !Number.isSafeInteger(newPrice) ||
      newPrice < 1 || newPrice > 100000 || support === null
    ) return fail('বিকাশ নম্বর, পদ্ধতি, দাম ও সাপোর্ট যোগাযোগ যাচাই করো।')
    await setSetting('bkash_number', number)
    await setSetting('bkash_method', method)
    await setSetting('price', String(newPrice))
    if (support !== undefined) await setSetting('support_contact', support)
    await audit(reviewerEmail, 'bkash-settings', number || '(payment closed)',
      `method=${method} price=${newPrice}`)
    return reply({ saved: true })
  }
  if (data.action === 'list') {
    const page = data.page
    if (typeof page !== 'number' || !Number.isSafeInteger(page) || page < 0 || page >= 100000)
      return fail('পৃষ্ঠা সঠিক নয়।')
    const rows = (await database.execute(`SELECT p.*, u.email FROM payments p JOIN users u ON u.id=p.user_id
         ORDER BY p.submitted DESC LIMIT 26 OFFSET ?`, [page * 25])).rows as unknown as PaymentRow[]
    return reply({ ...(await settings()), payments: rows.slice(0, 25).map(publicPayment), more: rows.length > 25 })
  }
  if (data.action === 'review') {
    const { id, decision, verified } = data
    if (typeof id !== 'string' || (decision !== 'rejected' && !(decision === 'approved' && verified === true)))
      return fail('বিকাশের হিসাবের সঙ্গে তথ্য মিলিয়ে সিদ্ধান্ত দাও।')
    const payment = (await database.execute('SELECT * FROM payments WHERE id=?', [id])).rows[0] as PaymentRow | undefined
    if (!payment || payment.status !== 'pending')
      return fail('আবেদনটি আর যাচাইয়ের অপেক্ষায় নেই।', 409)
    await database.batch([
      { sql: 'UPDATE payments SET status=?, reviewer=?, reviewed=? WHERE id=?',
        args: [decision as string, reviewerEmail, new Date().toISOString(), id] },
      ...(decision === 'approved'
        ? [{ sql: 'UPDATE users SET lifetime=1 WHERE id=?', args: [payment.user_id] }]
        : []),
    ])
    await audit(reviewerEmail, `payment-${decision}`, payment.trx,
      `amount=${payment.amount} sender=${payment.sender}`)
    return reply({ saved: true })
  }
  return fail('অনুরোধটি সঠিক নয়।')
}
