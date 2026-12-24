import { randomUUID } from 'node:crypto'
import {
  audit, BODY_TOO_LARGE, catalog, currentUser, fail, getDb, isMaterialUrl,
  normalizeCoverColour, readJson, reply, sameOriginJson,
} from '@/lib/workable'
import { deletePdfObject, r2Config } from '@/lib/r2'

// Best-effort R2 cleanup when chapters/books with uploaded PDFs go away.
async function deletePdfObjects(keys: (string | null)[]) {
  const config = r2Config()
  if (!config) return
  for (const key of keys) if (key) await deletePdfObject(config, key)
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

async function requireAdmin() {
  const user = await currentUser()
  return user?.role === 'admin' ? user : null
}

export async function GET() {
  if (!(await requireAdmin()))
    return fail('সম্পাদনার অনুমতিসহ অ্যাডমিন হিসেবে লগইন করুন।', 403)
  return reply({ books: await catalog(true) })
}

export async function POST(request: Request) {
  const admin = await requireAdmin()
  if (!admin)
    return fail('সম্পাদনার অনুমতিসহ অ্যাডমিন হিসেবে লগইন করুন।', 403)
  if (!sameOriginJson(request)) return fail('অনুরোধটি সঠিক নয়।', 403)
  const parsed = await readJson(request, 512 * 1024)
  if (parsed === BODY_TOO_LARGE) return fail('অনুরোধটি অনেক বড়।', 413)
  const input = parsed as Record<string, any> | null
  if (!input || typeof input !== 'object') return fail('অনুরোধটি সঠিক নয়।')
  const database = await getDb()
  if (input.action === 'delete') {
    if (typeof input.id !== 'string' || !input.id) return fail('বইটি পাওয়া যায়নি।')
    const book = (await database.execute('SELECT title FROM books WHERE id=?', [input.id])).rows[0] as { title: string } | undefined
    if (!book) return fail('বইটি পাওয়া যায়নি।', 404)
    const pdfKeys = ((await database.execute(
      'SELECT pdf_key FROM chapters WHERE book_id=? AND pdf_key IS NOT NULL', [input.id],
    )).rows as unknown as { pdf_key: string }[]).map((row) => row.pdf_key)
    await database.batch([
      { sql: 'DELETE FROM flashcard_state WHERE card_id IN (SELECT id FROM flashcards WHERE book_id=?)', args: [input.id] },
      { sql: 'DELETE FROM flashcards WHERE book_id=?', args: [input.id] },
      { sql: 'DELETE FROM chapters WHERE book_id=?', args: [input.id] },
      { sql: 'DELETE FROM progress WHERE book_id=?', args: [input.id] },
      { sql: 'DELETE FROM books WHERE id=?', args: [input.id] },
    ])
    await deletePdfObjects(pdfKeys)
    await audit(admin.email, 'book-delete', input.id, book?.title)
    return reply({ deleted: true })
  }
  if (
    typeof input.id !== 'string' || !Array.isArray(input.chapters) ||
    !Array.isArray(input.batches) || !input.batches.length ||
    input.batches.some((b: unknown) => b !== '2027' && b !== '2028') ||
    !['আবশ্যিক', 'মানবিক', 'অন্যান্য'].includes(input.category) ||
    // Cover colour: 'auto' or one of 16 variations 'c0'..'c15'
    // (legacy 't0'..'t7' accepted and read as the matching colour).
    typeof input.theme !== 'string' || !/^(auto|c([0-9]|1[0-5])|t[0-7])$/.test(input.theme) ||
    typeof input.sample !== 'boolean' || !text(input.title) || !text(input.subject) ||
    text(input.title).length > 200 || text(input.subject).length > 200 ||
    input.id.length > 100 || input.chapters.length > 200
  ) return fail('বইয়ের নাম, বিষয়, ব্যাচ ও প্রচ্ছদ যাচাই করুন।')
  const current = input.id
    ? ((await database.execute('SELECT * FROM books WHERE id=?', [input.id])).rows[0] as
        | { id: string; updated_at: string; sort: number }
        | undefined)
    : undefined
  if (input.id && (!current || current.updated_at !== input.updatedAt))
    return fail('বইটি বদলে গেছে। পৃষ্ঠা রিফ্রেশ করে আবার চেষ্টা করুন।', 409)
  const previous = current
    ? ((await database.execute('SELECT id, pdf_key FROM chapters WHERE book_id=?', [current.id])).rows as unknown as { id: string; pdf_key: string | null }[])
    : []
  const previousIds = new Set(previous.map((row) => row.id))
  const previousPdf = new Map(previous.map((row) => [row.id, row.pdf_key]))
  const chapters: {
    id: string; chapterName: string | null; title: string
    isFree: boolean; materialUrl: string | null; status: string
  }[] = []
  for (const row of input.chapters) {
    const title = text(row?.title)
    const name = row?.chapterName
    if (name != null && (typeof name !== 'string' || name.trim().length > 100))
      return fail('অধ্যায়ের নাম ১০০ অক্ষরের মধ্যে লিখুন।')
    if (!title || title.length > 300)
      return fail('প্রতিটি অধ্যায়ের শিরোনাম লিখুন (সর্বোচ্চ ৩০০ অক্ষর)।')
    const materialUrl = text(row?.materialUrl)
    const status = row?.status ?? 'draft'
    if (!['published', 'draft'].includes(status))
      return fail('প্রতিটি অধ্যায়ের অবস্থা যাচাই করুন।')
    const id =
      typeof row.id === 'string' && previousIds.has(row.id) ? row.id : randomUUID()
    // Published needs material: an external HTTPS link OR an uploaded
    // R2 PDF already on this chapter (pdf fields survive book saves).
    const hasPdf = Boolean(previousPdf.get(id))
    if (materialUrl && !isMaterialUrl(materialUrl))
      return fail(`“${title}” এর জন্য বৈধ HTTPS PDF/পাঠের লিংক দিন।`)
    if (status === 'published' && !materialUrl && !hasPdf)
      return fail(`“${title}” প্রকাশ করতে PDF আপলোড করুন অথবা বৈধ HTTPS লিংক দিন।`)
    if (typeof row.isFree !== 'boolean' && row.isFree !== undefined)
      return fail('পাঠটি ফ্রি কি না নির্ধারণ করুন।')
    chapters.push({
      id, chapterName: text(name) || null, title,
      isFree: row.isFree === true, materialUrl: materialUrl || null, status,
    })
  }
  const now = new Date().toISOString()
  const bookId = current?.id ?? randomUUID()
  const coverStyle = normalizeCoverColour(input.theme)
  const stmts: { sql: string; args: (string | number | null)[] }[] = []
  if (current) {
    stmts.push({
      sql: `UPDATE books SET title=?,subject=?,category=?,theme=?,sample=?,batches=?,updated_at=?
            WHERE id=?`,
      args: [text(input.title), text(input.subject), input.category, coverStyle,
        input.sample ? 1 : 0, JSON.stringify([...new Set(input.batches)]), now, bookId],
    })
  } else {
    const sort = (await database.execute('SELECT COALESCE(MAX(sort),-1)+1 AS n FROM books', [])).rows[0] as { n: number }
    stmts.push({
      sql: `INSERT INTO books(id,title,subject,category,theme,pattern,sample,batches,department,sort,updated_at)
            VALUES (?,?,?,?,?,'auto',?,?, 'মানবিক',?,?)`,
      args: [bookId, text(input.title), text(input.subject), input.category, coverStyle,
        input.sample ? 1 : 0, JSON.stringify([...new Set(input.batches)]), sort.n, now],
    })
  }
  const keep = new Set(chapters.map((chapter) => chapter.id))
  for (const old of previous) {
    if (!keep.has(old.id)) {
      // Explicit child deletes: FK cascade is not guaranteed on every
      // libSQL/Turso connection, so do not rely on it.
      stmts.push(
        { sql: 'DELETE FROM flashcard_state WHERE card_id IN (SELECT id FROM flashcards WHERE chapter_id=?)', args: [old.id] },
        { sql: 'DELETE FROM flashcards WHERE chapter_id=?', args: [old.id] },
        { sql: 'DELETE FROM chapters WHERE id=?', args: [old.id] },
        { sql: 'DELETE FROM progress WHERE chapter_id=?', args: [old.id] },
      )
    }
  }
  chapters.forEach((chapter, index) =>
    stmts.push({
      sql: `INSERT INTO chapters(id,book_id,position,chapter_name,title,is_free,material_url,status)
            VALUES (?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET position=excluded.position,
              chapter_name=excluded.chapter_name, title=excluded.title,
              is_free=excluded.is_free, material_url=excluded.material_url,
              status=excluded.status`,
      args: [chapter.id, bookId, index, chapter.chapterName, chapter.title,
        chapter.isFree ? 1 : 0, chapter.materialUrl, chapter.status],
    }),
  )
  await database.batch(stmts)
  await deletePdfObjects(
    previous.filter((old) => !keep.has(old.id)).map((old) => old.pdf_key),
  )
  const book = (await catalog(true)).find((entry) => entry.id === bookId)
  return reply({ book })
}
