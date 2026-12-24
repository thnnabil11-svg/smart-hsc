import { randomUUID } from 'node:crypto'
import {
  audit, BODY_TOO_LARGE, currentUser, fail, getDb, rateLimited,
  readJson, reply, sameOriginJson,
} from '@/lib/workable'
import {
  deletePdfObject, PDF_MAX_BYTES, pdfObjectKey, presignPdfUpload,
  r2Config, verifyUploadedPdf,
} from '@/lib/r2'

// Admin PDF upload to Cloudflare R2 (2026-12-24). Flow:
//   presign  -> short-lived direct browser->R2 PUT URL (signed
//               content-type/length, PDF + 50MB cap checked here)
//   complete -> server verifies the object (size + %PDF magic bytes),
//               saves key/name/size on the chapter, deletes the old
//               object on replace, audit-logs
//   remove   -> deletes the object and clears the chapter PDF fields
//   status   -> whether R2 env is configured (admin UI notice)
// The chapter must already exist (save the book first, then upload).
// Without R2 env everything else keeps working; uploads say so in Bangla.

const NOT_CONFIGURED =
  'PDF স্টোরেজ (Cloudflare R2) এখনো সেটআপ করা হয়নি। সেটআপ শেষ হলে এখান থেকে PDF আপলোড করা যাবে।'

type ChapterPdfRow = {
  id: string; book_id: string; title: string; pdf_key: string | null
}

async function chapterRow(bookId: unknown, chapterId: unknown) {
  if (typeof bookId !== 'string' || typeof chapterId !== 'string' ||
      !bookId || !chapterId || bookId.length > 100 || chapterId.length > 100)
    return null
  return (await (await getDb()).execute(
    'SELECT id, book_id, title, pdf_key FROM chapters WHERE book_id=? AND id=?',
    [bookId, chapterId],
  )).rows[0] as ChapterPdfRow | undefined ?? null
}

export async function POST(request: Request) {
  const admin = await currentUser()
  if (admin?.role !== 'admin')
    return fail('সম্পাদনার অনুমতিসহ অ্যাডমিন হিসেবে লগইন করুন।', 403)
  if (!sameOriginJson(request)) return fail('অনুরোধটি সঠিক নয়।', 403)
  const parsed = await readJson(request)
  if (parsed === BODY_TOO_LARGE) return fail('অনুরোধটি অনেক বড়।', 413)
  const input = parsed as Record<string, unknown> | null
  if (!input || typeof input !== 'object') return fail('অনুরোধটি সঠিক নয়।')
  const config = r2Config()
  if (input.action === 'status')
    return reply({ configured: Boolean(config) })
  if (!config) return fail(NOT_CONFIGURED, 503)
  if (await rateLimited(`pdf-upload:${admin.id}`, 60))
    return fail('অনেকবার চেষ্টা করা হয়েছে। একটু পরে আবার চেষ্টা করুন।', 429)

  const chapter = await chapterRow(input.bookId, input.chapterId)
  if (!chapter)
    return fail('অধ্যায়টি পাওয়া যায়নি। আগে বইটি সেভ করুন, তারপর PDF আপলোড করুন।', 404)
  const database = await getDb()

  if (input.action === 'presign') {
    const filename = typeof input.filename === 'string' ? input.filename.trim() : ''
    const size = input.size
    if (!/\.pdf$/i.test(filename) || filename.length > 200)
      return fail('শুধু PDF ফাইল আপলোড করা যাবে।')
    if (typeof size !== 'number' || !Number.isSafeInteger(size) ||
        size <= 0 || size > PDF_MAX_BYTES)
      return fail('PDF ফাইলটি সর্বোচ্চ ৫০ MB হতে পারবে।')
    const key = pdfObjectKey(chapter.book_id, chapter.id, randomUUID())
    return reply({ key, uploadUrl: presignPdfUpload(config, key, size) })
  }

  if (input.action === 'complete') {
    const key = typeof input.key === 'string' ? input.key : ''
    const filename = typeof input.filename === 'string' ? input.filename.trim() : ''
    const size = input.size
    // Only keys this server minted for this chapter are accepted.
    if (!key.startsWith(`pdfs/${chapter.book_id}/${chapter.id}/`) ||
        !key.endsWith('.pdf') || key.length > 300 ||
        !/\.pdf$/i.test(filename) || filename.length > 200 ||
        typeof size !== 'number' || !Number.isSafeInteger(size) ||
        size <= 0 || size > PDF_MAX_BYTES)
      return fail('আপলোডের তথ্য সঠিক নয়। আবার চেষ্টা করুন।')
    if (!(await verifyUploadedPdf(config, key, size))) {
      await deletePdfObject(config, key)
      return fail('ফাইলটি আসল PDF মনে হচ্ছে না, তাই রাখা হয়নি। সঠিক PDF আপলোড করুন।', 422)
    }
    const previousKey = chapter.pdf_key
    const now = new Date().toISOString()
    await database.execute(
      `UPDATE chapters SET pdf_key=?, pdf_name=?, pdf_size=?, pdf_uploaded_at=?
       WHERE book_id=? AND id=?`,
      [key, filename, size, now, chapter.book_id, chapter.id],
    )
    if (previousKey && previousKey !== key)
      await deletePdfObject(config, previousKey)
    await audit(admin.email, previousKey ? 'pdf-replace' : 'pdf-upload',
      `${chapter.book_id}/${chapter.id}`, `${filename} (${size} bytes)`)
    return reply({ pdfName: filename, pdfSize: size, pdfUploadedAt: now })
  }

  if (input.action === 'remove') {
    if (!chapter.pdf_key) return fail('এই অধ্যায়ে কোনো PDF নেই।', 404)
    await database.execute(
      `UPDATE chapters SET pdf_key=NULL, pdf_name=NULL, pdf_size=NULL,
       pdf_uploaded_at=NULL WHERE book_id=? AND id=?`,
      [chapter.book_id, chapter.id],
    )
    await deletePdfObject(config, chapter.pdf_key)
    await audit(admin.email, 'pdf-delete', `${chapter.book_id}/${chapter.id}`, chapter.title)
    return reply({ removed: true })
  }

  return fail('অনুরোধটি সঠিক নয়।')
}
