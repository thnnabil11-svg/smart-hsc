import { currentUser, fail, getDb, isMaterialUrl } from '@/lib/workable'
import { verifyMaterialToken } from '@/lib/security'

// Material opener: the raw chapter URL is never in catalog HTML/payloads.
// Free published chapters: /material?book=..&chapter=.. (anyone).
// Paid chapters: /material?token=.. — a 5-minute signed token bound to
// the entitled account, issued by POST /membership status. Entitlement
// is re-checked here at open time, then we redirect to the external URL.
// Honest limit: after the redirect the final URL can be copied/shared.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const token = params.get('token')
  const user = await currentUser()
  let book = params.get('book') || ''
  let chapter = params.get('chapter') || ''
  if (token) {
    const data = await verifyMaterialToken(token)
    if (!data) return fail('লিংকটির মেয়াদ শেষ। অধ্যায় থেকে আবার খোলো।', 410)
    if (!user || user.id !== data.u)
      return fail('এই লিংকটি অন্য অ্যাকাউন্টের জন্য। নিজের অ্যাকাউন্টে লগইন করে আবার খোলো।', 403)
    book = data.b
    chapter = data.c
  }
  if (!book || !chapter || book.length > 100 || chapter.length > 100)
    return fail('অধ্যায়টি পাওয়া যায়নি।', 404)
  const row = (await (await getDb()).execute(`SELECT c.material_url, c.is_free, c.status, b.sample
       FROM chapters c JOIN books b ON b.id=c.book_id
       WHERE c.book_id=? AND c.id=?`, [book, chapter])).rows[0] as
    | { material_url: string | null; is_free: number; status: string; sample: number }
    | undefined
  if (!row || row.status !== 'published' || !row.material_url || !isMaterialUrl(row.material_url))
    return fail('অধ্যায়টি এখন খোলা যাচ্ছে না।', 404)
  const entitled =
    row.is_free === 1 || user?.lifetime === 1 || user?.role === 'admin'
  if (!entitled)
    return fail('এই অধ্যায়টি পড়তে Lifetime Access লাগবে।', 403)
  return new Response(null, {
    status: 302,
    headers: {
      Location: row.material_url,
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
    },
  })
}
