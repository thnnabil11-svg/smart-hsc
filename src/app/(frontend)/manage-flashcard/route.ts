import {
  BODY_TOO_LARGE, currentUser, fail, getDb, readJson, reply, sameOriginJson,
} from '@/lib/workable'
import {
  adminCard, chapterCards, flashcardChapter, insertFlashcard,
  parseBulkFlashcards, validateFlashcard,
} from '@/lib/flashcard'

// Admin-only Smart Flash Card management: list/add/edit/delete cards per
// book chapter, plus bulk paste import.
// Tanvir writes his own real cards here; the seeded নমুনা samples can be
// deleted like any other card.
async function requireAdmin() {
  const user = await currentUser()
  return user?.role === 'admin' ? user : null
}

export async function GET(request: Request) {
  if (!(await requireAdmin()))
    return fail('প্রথমে অ্যাডমিন হিসেবে লগইন করুন।', 403)
  const params = new URL(request.url).searchParams
  const chapter = await flashcardChapter(params.get('book'), params.get('chapter'))
  if (!chapter) return fail('অধ্যায়টি পাওয়া যায়নি।', 404)
  return reply({
    cards: (await chapterCards(chapter.book_id, chapter.chapter_id)).map(adminCard),
  })
}

export async function POST(request: Request) {
  if (!(await requireAdmin()))
    return fail('প্রথমে অ্যাডমিন হিসেবে লগইন করুন।', 403)
  if (!sameOriginJson(request)) return fail('অনুরোধটি সঠিক নয়।', 403)
  const parsed = await readJson(request, 1024 * 1024)
  if (parsed === BODY_TOO_LARGE) return fail('অনুরোধটি অনেক বড়।', 413)
  const data = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, any>
  const chapter = await flashcardChapter(data.book, data.chapter)
  if (!chapter) return fail('অধ্যায়টি পাওয়া যায়নি।', 404)
  const database = await getDb()

  if (data.action === 'delete') {
    if (typeof data.id !== 'string') return fail('কার্ডটি পাওয়া যায়নি।', 404)
    const result = (await database.execute('DELETE FROM flashcards WHERE id=? AND book_id=? AND chapter_id=?', [data.id, chapter.book_id, chapter.chapter_id]))
    if (!result.changes) return fail('কার্ডটি পাওয়া যায়নি।', 404)
    return reply({ deleted: true })
  }

  if (data.action === 'bulk') {
    const cards = parseBulkFlashcards(data.text)
    if (typeof cards === 'string') return fail(cards)
    // Cards were fully validated by parseBulkFlashcards before any
    // insert, so a bad card never half-imports. Explicit positions
    // keep order stable without a read per card.
    const existing = await chapterCards(chapter.book_id, chapter.chapter_id)
    let position = existing.length
      ? Math.max(...existing.map((card) => card.position)) + 1
      : 0
    for (const card of cards)
      await insertFlashcard(chapter.book_id, chapter.chapter_id, card, position++)
    return reply({
      added: cards.length,
      cards: (await chapterCards(chapter.book_id, chapter.chapter_id)).map(adminCard),
    })
  }

  if (data.action !== 'save') return fail('অনুরোধটি সঠিক নয়।')
  const input = validateFlashcard(data)
  if (typeof input === 'string') return fail(input)
  if (typeof data.id === 'string' && data.id) {
    const result = (await database.execute(`UPDATE flashcards SET front=?,back=?,explanation=?,sample=0,updated_at=?
         WHERE id=? AND book_id=? AND chapter_id=?`, [input.front, input.back, input.explanation, new Date().toISOString(), data.id, chapter.book_id, chapter.chapter_id]))
    if (!result.changes) return fail('কার্ডটি পাওয়া যায়নি।', 404)
  } else {
    await insertFlashcard(chapter.book_id, chapter.chapter_id, input)
  }
  return reply({
    cards: (await chapterCards(chapter.book_id, chapter.chapter_id)).map(adminCard),
  })
}
