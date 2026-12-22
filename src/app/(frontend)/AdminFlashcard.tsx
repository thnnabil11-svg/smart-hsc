'use client'

import { useEffect, useState } from 'react'
import { Check, Layers, Pencil, Plus, Trash2, X } from 'lucide-react'
import { bn, chapterLabel, type Textbook } from './study'
import { field } from './Membership'

// Admin Smart Flash Card management (2026-12-22): Tanvir writes his own
// cards per book chapter here — add/edit/delete one by one, or bulk-paste
// many at once. Seeded নমুনা samples are
// labelled and can be deleted/replaced.
type AdminCard = {
  id: string; front: string; back: string
  explanation: string | null; sample: boolean
}
type Draft = { id?: string; front: string; back: string; explanation: string }
const blankDraft = (): Draft => ({ front: '', back: '', explanation: '' })
const bulkExample = `সামনে: কার্ডের সামনের লেখা (প্রশ্ন বা শব্দ)
পেছনে: উত্তর
ব্যাখ্যা: (চাইলে লিখুন, না থাকলে এই লাইন বাদ দিন)

সামনে: পরের কার্ডের লেখা
পেছনে: উত্তর`

export default function AdminFlashcard({ books }: { books: Textbook[] }) {
  const [bookId, setBookId] = useState('')
  const [chapterId, setChapterId] = useState('')
  const [cards, setCards] = useState<AdminCard[]>()
  const [draft, setDraft] = useState<Draft>()
  const [bulk, setBulk] = useState('')
  const [showBulk, setShowBulk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const book = books.find((entry) => entry.id === bookId)
  const chapters = book?.chapters ?? []

  async function load(nextBook = bookId, nextChapter = chapterId) {
    if (!nextBook || !nextChapter) { setCards(undefined); return }
    setError('')
    try {
      const response = await fetch(
        `/manage-flashcard?book=${encodeURIComponent(nextBook)}&chapter=${encodeURIComponent(nextChapter)}`,
        { cache: 'no-store' },
      )
      const data = await response.json()
      if (response.ok) setCards(data.cards)
      else setError(data.error)
    } catch { setError('সংযোগে সমস্যা হয়েছে।') }
  }
  useEffect(() => { void load() }, [bookId, chapterId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function post(body: object) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/manage-flashcard', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ book: bookId, chapter: chapterId, ...body }),
      })
      const data = await response.json()
      if (!response.ok) { setError(data.error || 'সেভ করা যায়নি।'); return null }
      return data
    } catch {
      setError('সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।')
      return null
    } finally { setBusy(false) }
  }

  async function saveDraft() {
    if (!draft) return
    const data = await post({ action: 'save', ...draft })
    if (data) {
      setCards(data.cards)
      setDraft(undefined)
      setNotice('কার্ডটি সেভ হয়েছে।')
    }
  }

  return (
    <section className="mt-10">
      <h2 className="heading mb-2"><Layers className="text-brand" /> স্মার্ট ফ্ল্যাশকার্ড</h2>
      <p className="mb-4 text-muted">
        বই ও অধ্যায় বেছে নিয়ে নিজের কার্ড যোগ করুন — কার্ডের কোনো
        সংখ্যার সীমা নেই, যত খুশি যোগ করুন। শিক্ষার্থী অধ্যায় খুলে
        হাইলাইট করা “Smart Flash Card” বাটনে সেই অধ্যায়ের কার্ডগুলো
        একটা একটা স্লাইড করে পড়বে।
        ফ্রি অধ্যায়ের কার্ড সবাই দেখতে পারবে; বাকি অধ্যায়ের কার্ড শুধু
        Lifetime Access-ওয়ালা শিক্ষার্থীরা পাবে। নমুনা লেখা কার্ডগুলো
        পরীক্ষার জন্য দেওয়া — মুছে নিজের কার্ড বসিয়ে নিন।
      </p>
      <div className="panel p-5 sm:p-7">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="font-medium">বই
            <select className={field} value={bookId}
              onChange={(e) => { setBookId(e.target.value); setChapterId(''); setDraft(undefined) }}>
              <option value="">বই বেছে নিন</option>
              {books.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.title}{entry.sample ? ' (নমুনা)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="font-medium">অধ্যায়
            <select className={field} value={chapterId} disabled={!book}
              onChange={(e) => { setChapterId(e.target.value); setDraft(undefined) }}>
              <option value="">অধ্যায় বেছে নিন</option>
              {chapters.map((chapter, i) => (
                <option key={chapter.id ?? i} value={chapter.id ?? ''}>
                  {chapterLabel(chapter, i)}: {chapter.title}
                  {chapter.isFree ? ' · ফ্রি' : ' · Lifetime'}
                  {chapter.flashcardCount ? ` · কার্ড ${bn(chapter.flashcardCount)}টি` : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
        {book && !chapters.length && (
          <p className="mt-4 text-muted">এই বইয়ে এখনও কোনো অধ্যায় নেই। আগে বই সম্পাদনা করে অধ্যায় যোগ করুন।</p>
        )}
        {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
        {notice && <p role="status" className="mt-4 font-semibold text-brand">{notice}</p>}

        {chapterId && cards && (
          <>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <strong>{bn(cards.length)}টি কার্ড</strong>
              {cards.some((card) => card.sample) && (
                <span className="text-muted">
                  (নমুনা {bn(cards.filter((card) => card.sample).length)}টি)
                </span>
              )}
              <span className="flex-1" />
              <button className="flex items-center gap-2 rounded-xl border border-brand/30 bg-brand/5 px-4 py-2.5 font-semibold text-brand hover:bg-brand/10"
                onClick={() => { setDraft(blankDraft()); setShowBulk(false) }}>
                <Plus size={17} /> নতুন কার্ড
              </button>
              <button className="flex items-center gap-2 rounded-xl border border-brand/30 px-4 py-2.5 font-semibold text-brand hover:bg-brand/5"
                onClick={() => { setShowBulk(!showBulk); setDraft(undefined) }}>
                একসাথে অনেক কার্ড পেস্ট করুন
              </button>
            </div>

            {showBulk && (
              <div className="mt-4 rounded-xl border border-line p-4">
                <p className="font-medium">নিচের ফরম্যাটে কার্ড পেস্ট করুন। প্রতিটি কার্ডের মাঝে একটি খালি লাইন রাখুন।</p>
                <pre className="mt-3 overflow-x-auto rounded-xl bg-paper p-4 text-sm whitespace-pre-wrap">{bulkExample}</pre>
                <textarea className={`${field} min-h-56`} value={bulk}
                  placeholder="এখানে কার্ডগুলো পেস্ট করুন…"
                  onChange={(e) => setBulk(e.target.value)} />
                <button className="primary mt-3" disabled={busy || !bulk.trim()}
                  onClick={async () => {
                    const data = await post({ action: 'bulk', text: bulk })
                    if (data) {
                      setCards(data.cards)
                      setBulk('')
                      setShowBulk(false)
                      setNotice(`${bn(data.added)}টি কার্ড যোগ হয়েছে।`)
                    }
                  }}>
                  <Check size={18} /> {busy ? 'যোগ হচ্ছে…' : 'কার্ডগুলো যোগ করুন'}
                </button>
              </div>
            )}

            {draft && (
              <form className="mt-4 grid gap-3 rounded-xl border border-line p-4"
                onSubmit={(e) => { e.preventDefault(); void saveDraft() }}>
                <strong>{draft.id ? 'কার্ড সম্পাদনা' : 'নতুন কার্ড'}</strong>
                <label className="font-medium">সামনে (প্রশ্ন বা শব্দ) <span className="text-red-700">*</span>
                  <textarea required className={field} value={draft.front}
                    placeholder="যেমন: বাংলাদেশের রাজধানী কোনটি?"
                    onChange={(e) => setDraft({ ...draft, front: e.target.value })} />
                </label>
                <label className="font-medium">পেছনে (উত্তর) <span className="text-red-700">*</span>
                  <textarea required className={field} value={draft.back}
                    placeholder="যেমন: ঢাকা"
                    onChange={(e) => setDraft({ ...draft, back: e.target.value })} />
                </label>
                <label className="font-medium">ব্যাখ্যা (চাইলে)
                  <textarea className={field} value={draft.explanation}
                    onChange={(e) => setDraft({ ...draft, explanation: e.target.value })} />
                </label>
                <div className="flex flex-wrap gap-3">
                  <button className="primary" disabled={busy}>
                    <Check size={18} /> {busy ? 'সেভ হচ্ছে…' : 'কার্ড সেভ করুন'}
                  </button>
                  <button type="button" className="flex items-center gap-1 font-semibold text-muted"
                    onClick={() => setDraft(undefined)}>
                    <X size={17} /> বাদ দিন
                  </button>
                </div>
              </form>
            )}

            <div className="mt-4 divide-y divide-line">
              {cards.map((card, i) => (
                <div key={card.id} className="py-4">
                  <p className="font-bold whitespace-pre-line">
                    {bn(i + 1)}. {card.front}
                    {card.sample && (
                      <span className="ml-2 rounded-full bg-brand/10 px-2.5 py-0.5 text-sm font-semibold text-brand">নমুনা</span>
                    )}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-brand">
                    উত্তর: {card.back}
                  </p>
                  {card.explanation && (
                    <p className="mt-1 whitespace-pre-line text-muted">{card.explanation}</p>
                  )}
                  <div className="mt-2 flex gap-4 font-semibold">
                    <button className="flex items-center gap-1 text-brand"
                      onClick={() => setDraft({
                        id: card.id, front: card.front, back: card.back,
                        explanation: card.explanation ?? '',
                      })}>
                      <Pencil size={16} /> সম্পাদনা
                    </button>
                    <button className="flex items-center gap-1 text-red-700" disabled={busy}
                      onClick={async () => {
                        if (!confirm('এই কার্ডটি মুছে ফেলবেন?')) return
                        const data = await post({ action: 'delete', id: card.id })
                        if (data) {
                          setCards(cards.filter((entry) => entry.id !== card.id))
                          setNotice('কার্ডটি মুছে ফেলা হয়েছে।')
                        }
                      }}>
                      <Trash2 size={16} /> মুছুন
                    </button>
                  </div>
                </div>
              ))}
              {!cards.length && (
                <p className="py-6 text-center text-muted">
                  এই অধ্যায়ে এখনও কোনো ফ্ল্যাশকার্ড নেই। “নতুন কার্ড” দিয়ে যোগ করুন।
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
