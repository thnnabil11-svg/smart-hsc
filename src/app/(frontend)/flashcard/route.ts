import {
  BODY_TOO_LARGE, currentUser, fail, getDb, rateLimited, readJson,
  reply, sameOriginJson,
} from '@/lib/workable'
import { chapterDeck, cardWithChapter, flashcardAllowed } from '@/lib/flashcard'

// Student Smart Flash Card endpoint. GET returns the
// entitled deck for one chapter (?book=&chapter=): free-chapter cards
// for everyone including
// guests, paid-chapter cards only for Lifetime Access members/admins.
// Visible paid chapters the user cannot open contribute only a locked
// count — card text is never sent. POST {action:'state'} saves a
// logged-in student's জানি/আবার দেখতে হবে mark for one entitled card.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const user = await currentUser()
  const deck = await chapterDeck(user, params.get('book'), params.get('chapter'))
  if (!deck) return fail('অধ্যায়টি পাওয়া যায়নি।', 404)
  return reply({
    ...deck,
    count: deck.cards.length,
    loggedIn: Boolean(user),
    lifetime: Boolean(user?.lifetime) || user?.role === 'admin',
  })
}

export async function POST(request: Request) {
  if (!sameOriginJson(request)) return fail('অনুরোধটি সঠিক নয়।', 403)
  const parsed = await readJson(request)
  if (parsed === BODY_TOO_LARGE) return fail('অনুরোধটি অনেক বড়।', 413)
  const data = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, any>
  if (data.action !== 'state' || (data.state !== 'known' && data.state !== 'again'))
    return fail('অনুরোধটি সঠিক নয়।')
  const user = await currentUser()
  if (!user) return fail('কার্ডের হিসাব সেভ করতে লগইন করো।', 401)
  if (await rateLimited(`flashcard-state:${user.id}`, 600))
    return fail('অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করো।', 429)
  const found = await cardWithChapter(data.cardId)
  if (!found) return fail('কার্ডটি পাওয়া যায়নি।', 404)
  if (!flashcardAllowed(user, found.chapter))
    return fail('এই কার্ডের জন্য Lifetime Access লাগবে।', 403)
  ;(await (await getDb()).execute(`INSERT INTO flashcard_state(user_id,card_id,state,updated_at)
       VALUES (?,?,?,?)
       ON CONFLICT(user_id,card_id) DO UPDATE SET
         state=excluded.state, updated_at=excluded.updated_at`, [user.id, found.cardId, data.state, new Date().toISOString()]))
  return reply({ saved: true, state: data.state })
}
