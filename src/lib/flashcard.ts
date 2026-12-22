import { randomUUID } from 'node:crypto'
import { getDb, type UserRow } from './workable'

// Smart Flash Card (2026-12-22, approved by Tanvir). Cards are admin-managed per book chapter and shown as a
// one-card-at-a-time sliding deck from a highlighted button on each
// chapter page (chapter-wise, not book-level; unlimited cards). Access mirrors chapter material: free chapters are open to
// everyone (including guests), paid chapters only to Lifetime Access
// members and admins — enforced here on the server, so paid card fronts
// and backs are never sent to non-members. Logged-in students save a
// simple জানি / আবার দেখতে হবে state per card; there is deliberately no
// revision-date/spaced-repetition system (Tanvir's decision is pending).

export type FlashcardRow = {
  id: string; book_id: string; chapter_id: string
  front: string; back: string; explanation: string | null
  sample: number; position: number; created_at: string; updated_at: string
}

export type FlashcardChapter = {
  book_id: string; chapter_id: string; is_free: number
  book_title: string; chapter_title: string; chapter_name: string | null
  chapter_position: number; sample_book: number; status: string
}

export async function flashcardChapter(
  bookId: unknown, chapterId: unknown,
): Promise<FlashcardChapter | null> {
  if (typeof bookId !== 'string' || typeof chapterId !== 'string') return null
  const row = (await (await getDb()).execute(`SELECT b.id AS book_id, c.id AS chapter_id, c.is_free,
              b.title AS book_title, c.title AS chapter_title,
              c.chapter_name, c.position AS chapter_position,
              b.sample AS sample_book, c.status AS status
       FROM books b JOIN chapters c ON c.book_id=b.id
       WHERE b.id=? AND c.id=?`, [bookId, chapterId])).rows[0] as FlashcardChapter | undefined
  return row ?? null
}

// Published + entitlement. Draft chapters of real books are closed to
// everyone except admins; নমুনা sample books stay open for demo testing
// (generic cards, clearly labelled). Paid chapters additionally require
// Lifetime Access (or admin).
export const flashcardAllowed = (user: UserRow | null, chapter: FlashcardChapter) => {
  if (user?.role === 'admin') return true
  if (chapter.status !== 'published' && !chapter.sample_book) return false
  return chapter.is_free === 1 || Boolean(user?.lifetime)
}

// A chapter is "visible" when students may know it exists (published, or
// a নমুনা sample chapter). Cards in invisible chapters contribute neither
// content nor counts; cards in visible-but-paid chapters contribute only
// a locked count, never their text.
const chapterVisible = (user: UserRow | null, chapter: FlashcardChapter) =>
  user?.role === 'admin' || chapter.status === 'published' || Boolean(chapter.sample_book)

export const chapterCards = async (bookId: string, chapterId: string) =>
  (await (await getDb()).execute(`SELECT * FROM flashcards WHERE book_id=? AND chapter_id=?
       ORDER BY position, created_at`, [bookId, chapterId])).rows as unknown as FlashcardRow[]

export const adminCard = (row: FlashcardRow) => ({
  id: row.id,
  front: row.front,
  back: row.back,
  explanation: row.explanation,
  sample: Boolean(row.sample),
})

export type DeckCard = ReturnType<typeof adminCard> & {
  chapterId: string
  chapterName: string | null
  chapterTitle: string
  chapterPosition: number
  state: 'known' | 'again' | null
}

// The entitled deck for ONE chapter (chapter-wise, Tanvir 2026-12-22:
// highlighted Smart Flash Card button on each chapter page, not the
// book page; no card-count limit — admin adds as many as he wants,
// samples are only নমুনা). Invisible (draft real) chapters return null
// so neither content nor counts leak; visible paid chapters contribute
// only a locked count. Saved জানি/আবার state rides along for students.
export async function chapterDeck(user: UserRow | null, bookId: unknown, chapterId: unknown) {
  const chapter = await flashcardChapter(bookId, chapterId)
  if (!chapter || !chapterVisible(user, chapter)) return null
  const rows = await chapterCards(chapter.book_id, chapter.chapter_id)
  const allowed = flashcardAllowed(user, chapter)
  const states = new Map<string, 'known' | 'again'>()
  if (user && allowed)
    for (const row of (await (await getDb()).execute('SELECT card_id, state FROM flashcard_state WHERE user_id=?', [user.id])).rows as unknown as { card_id: string; state: 'known' | 'again' }[])
      states.set(row.card_id, row.state)
  const cards: DeckCard[] = allowed
    ? rows.map((row) => ({
        ...adminCard(row),
        chapterId: chapter.chapter_id,
        chapterName: chapter.chapter_name,
        chapterTitle: chapter.chapter_title,
        chapterPosition: chapter.chapter_position,
        state: states.get(row.id) ?? null,
      }))
    : []
  return {
    bookTitle: chapter.book_title,
    chapterTitle: chapter.chapter_title,
    chapterName: chapter.chapter_name,
    chapterPosition: chapter.chapter_position,
    sampleBook: Boolean(chapter.sample_book),
    cards,
    lockedCount: allowed ? 0 : rows.length,
    sampleCount: cards.filter((card) => card.sample).length,
  }
}

// One card with its chapter, for the state-save entitlement check.
export async function cardWithChapter(cardId: unknown) {
  if (typeof cardId !== 'string' || !cardId) return null
  const row = (await (await getDb()).execute('SELECT book_id, chapter_id FROM flashcards WHERE id=?', [cardId])).rows[0] as { book_id: string; chapter_id: string } | undefined
  if (!row) return null
  const chapter = await flashcardChapter(row.book_id, row.chapter_id)
  return chapter ? { cardId, chapter } : null
}

// --- validation -------------------------------------------------------------
export type FlashcardInput = {
  front: string; back: string; explanation: string | null
}

const clean = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim().length <= max ? value.trim() : null

export function validateFlashcard(input: unknown): FlashcardInput | string {
  if (!input || typeof input !== 'object') return 'কার্ডটি সঠিক নয়।'
  const data = input as Record<string, unknown>
  const front = clean(data.front, 1000)
  if (!front) return 'কার্ডের সামনের লেখা দিন (সর্বোচ্চ ১০০০ অক্ষর)।'
  const back = clean(data.back, 2000)
  if (!back) return 'কার্ডের পেছনের উত্তর দিন (সর্বোচ্চ ২০০০ অক্ষর)।'
  const explanation =
    data.explanation == null || data.explanation === ''
      ? null
      : clean(data.explanation, 2000)
  if (data.explanation && !explanation)
    return 'ব্যাখ্যা সর্বোচ্চ ২০০০ অক্ষরের মধ্যে লিখুন।'
  return { front, back, explanation }
}

export async function insertFlashcard(bookId: string, chapterId: string, input: FlashcardInput, positionOverride?: number) {
  const database = await getDb()
  const now = new Date().toISOString()
  const position = (await database.execute(`SELECT COALESCE(MAX(position),-1)+1 AS n FROM flashcards
       WHERE book_id=? AND chapter_id=?`, [bookId, chapterId])).rows[0] as { n: number }
  const id = randomUUID()
  ;(await database.execute(`INSERT INTO flashcards
       (id,book_id,chapter_id,front,back,explanation,sample,position,created_at,updated_at)
       VALUES (?,?,?,?,?,?,0,?,?,?)`, [id, bookId, chapterId, input.front, input.back, input.explanation, position.n, now, now]))
  return id
}

// --- bulk paste import --------------------------------------------------------
// One card per block, blocks separated by a blank line or a --- line:
//
//   সামনে: কার্ডের সামনের লেখা (প্রশ্ন/শব্দ)
//   পেছনে: উত্তর
//   ব্যাখ্যা: (চাইলে)
//
// English labels work too (Front:/Back:/Explanation:). Unlabelled first
// lines are treated as the front text; later lines continue the field
// above them.
export function parseBulkFlashcards(text: unknown): FlashcardInput[] | string {
  if (typeof text !== 'string' || !text.trim()) return 'কার্ডগুলো পেস্ট করুন।'
  const blocks = text
    .split(/\n\s*(?:-{3,}\s*)?\n/)
    .map((block) => block.trim())
    .filter(Boolean)
  if (!blocks.length) return 'কার্ডগুলো পেস্ট করুন।'
  // No card-count limit: Tanvir adds as many cards as he wants.
  const parsed: FlashcardInput[] = []
  for (const [index, block] of blocks.entries()) {
    const fields: Record<string, string> = {}
    let current: ((value: string) => void) | null = null
    for (const rawLine of block.split('\n')) {
      const line = rawLine.trim()
      if (!line) continue
      const labelled = line.match(
        /^(সামনে|front|পেছনে|back|ব্যাখ্যা|explanation)\s*[:：]\s*(.*)$/i,
      )
      if (labelled) {
        const key = {
          'সামনে': 'front', front: 'front',
          'পেছনে': 'back', back: 'back',
          'ব্যাখ্যা': 'explanation', explanation: 'explanation',
        }[labelled[1].toLowerCase()] as string
        fields[key] = labelled[2]
        current = (value) => { fields[key] = `${fields[key]}\n${value}` }
      } else if (current) {
        current(line)
      } else {
        fields.front = fields.front ? `${fields.front}\n${line}` : line
        current = (value) => { fields.front = `${fields.front}\n${value}` }
      }
    }
    const result = validateFlashcard({
      front: fields.front, back: fields.back, explanation: fields.explanation,
    })
    if (typeof result === 'string')
      return `${index + 1} নম্বর কার্ডে সমস্যা: ${result} কোনো কার্ডই যোগ করা হয়নি।`
    parsed.push(result)
  }
  return parsed
}
