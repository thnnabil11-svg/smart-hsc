'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Check, ChevronRight, Crown, Layers, Repeat, RotateCcw, Shuffle, X,
} from 'lucide-react'
import {
  bn, chapterLabel, paletteFor,
  type Textbook, type TextbookChapter,
} from './study'

// Smart Flash Card (2026-12-22, Tanvir's correction): chapter-wise —
// a highlighted button on each chapter page (not the book page), deck
// is that chapter's cards only, no card-count limit (admin adds as
// many as he wants; seeded cards are only নমুনা samples). Clicking
// opens a one-card-at-a-time deck — tap flips the card,
// slide right = জানি, slide left = আবার দেখতে হবে (buttons and arrow
// keys work too), next card clearly peeking out below as a stack.
// Card surface is clean (no pattern), colour matches the book cover. Paid-chapter cards are
// withheld server-side without Lifetime Access; free-chapter cards are
// open to guests. Logged-in students save জানি/আবার per card.
type Card = {
  id: string; front: string; back: string; explanation: string | null
  sample: boolean; chapterId: string; chapterName: string | null
  chapterTitle: string; chapterPosition: number
  state: 'known' | 'again' | null
}
type Deck = {
  bookTitle: string; chapterTitle: string; chapterName: string | null
  chapterPosition: number; cards: Card[]; lockedCount: number
  sampleCount: number; loggedIn: boolean; lifetime: boolean
}
type Mark = 'known' | 'again'

const shuffledCopy = (cards: Card[]) => {
  const next = [...cards]
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}
const chapterTag = (card: Card) =>
  card.chapterName?.trim() || `অধ্যায় ${bn(card.chapterPosition + 1)}`

export default function Flashcard({
  book, chapter, chapterIndex, email,
}: {
  book: Textbook; chapter: TextbookChapter; chapterIndex: number; email: string
}) {
  const [deck, setDeck] = useState<Deck>()
  const [open, setOpen] = useState(false)
  const [shuffle, setShuffle] = useState(false)
  const [queue, setQueue] = useState<Card[]>([])
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [results, setResults] = useState<Record<string, Mark>>({})
  const [dragX, setDragX] = useState(0)
  const [leaving, setLeaving] = useState<Mark | null>(null)
  const [error, setError] = useState('')
  const [saveError, setSaveError] = useState('')
  const dragStart = useRef<{ x: number; at: number } | null>(null)
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const palette = paletteFor(book)

  const load = useCallback(async () => {
    try {
      const response = await fetch(
        `/flashcard?book=${encodeURIComponent(book.id)}&chapter=${encodeURIComponent(chapter.id ?? '')}`,
        { cache: 'no-store' },
      )
      const data = await response.json()
      if (response.ok) setDeck(data)
      else setError(data.error || 'ফ্ল্যাশকার্ড লোড করা যায়নি।')
    } catch { setError('সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করো।') }
  }, [book.id, chapter.id])
  useEffect(() => { void load() }, [load])

  const chapterCards = useCallback(() => deck?.cards ?? [], [deck])
  const start = useCallback((cards: Card[]) => {
    if (leaveTimer.current) clearTimeout(leaveTimer.current)
    setQueue(cards)
    setIndex(0)
    setFlipped(false)
    setResults({})
    setDragX(0)
    setLeaving(null)
    setSaveError('')
  }, [])

  function openDeck() {
    setShuffle(false)
    start(deck?.cards ?? [])
    setOpen(true)
  }
  function closeDeck() {
    if (leaveTimer.current) clearTimeout(leaveTimer.current)
    setOpen(false)
    void load()
  }

  const card = queue[index]
  const done = open && queue.length > 0 && index >= queue.length
  const knownCount = Object.values(results).filter((mark) => mark === 'known').length
  const againCards = queue.filter((entry) => results[entry.id] === 'again')

  const mark = useCallback((value: Mark) => {
    const current = queue[index]
    if (!current || leaving) return
    setResults((all) => ({ ...all, [current.id]: value }))
    setLeaving(value)
    setDragX(0)
    if (email) {
      void fetch('/flashcard', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'state', cardId: current.id, state: value }),
      }).then(async (response) => {
        if (!response.ok) {
          const data = await response.json().catch(() => null)
          setSaveError(data?.error || 'কার্ডের হিসাব সেভ করা যায়নি।')
        }
      }).catch(() => setSaveError('কার্ডের হিসাব সেভ করা যায়নি।'))
    }
    leaveTimer.current = setTimeout(() => {
      setIndex((at) => at + 1)
      setFlipped(false)
      setLeaving(null)
    }, 300)
  }, [queue, index, leaving, email])

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') closeDeck()
      else if (!card || leaving) return
      else if (event.key === 'ArrowRight') mark('known')
      else if (event.key === 'ArrowLeft') mark('again')
      else if (event.key === ' ' || event.key === 'Enter') {
        const target = event.target as HTMLElement | null
        if (target && ['BUTTON', 'INPUT', 'TEXTAREA', 'SELECT', 'A'].includes(target.tagName))
          return
        event.preventDefault()
        setFlipped((value) => !value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, card, leaving, mark])

  const total = deck?.cards.length ?? 0
  const locked = deck?.lockedCount ?? 0
  const catalogTotal = chapter.flashcardCount ?? 0

  return (
    <div className="mt-7">
      <button
        onClick={openDeck}
        disabled={!deck || (total === 0 && locked === 0)}
        className="group relative flex w-full flex-col gap-4 overflow-hidden rounded-2xl border-2 px-5 py-5 text-left shadow-lg transition hover:brightness-110 focus-visible:outline-3 focus-visible:outline-offset-2 disabled:opacity-80 sm:flex-row sm:items-center sm:px-6"
        style={{
          backgroundColor: palette.bg, color: palette.ink,
          borderColor: palette.accent,
          boxShadow: `0 10px 28px -10px ${palette.bg}, 0 0 0 3px ${palette.accent}40`,
          outlineColor: palette.accent,
        }}
        aria-label="Smart Flash Card — স্মার্ট ফ্ল্যাশকার্ড খোলো"
      >
        <span className="relative flex min-w-0 flex-1 items-start gap-4">
          <span
            className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl shadow-md"
            style={{ backgroundColor: palette.accent, color: palette.bg }}
          >
            <Layers size={28} aria-hidden />
          </span>
          <span className="relative min-w-0 flex-1">
          <strong className="block text-xl leading-snug font-bold sm:text-2xl">
            <span className="whitespace-nowrap">Smart Flash Card</span>{' '}
            <span className="text-lg font-bold whitespace-nowrap opacity-90 sm:text-xl">স্মার্ট ফ্ল্যাশকার্ড</span>
          </strong>
          {deck && total > 0 && (
            <span
              className="mt-2 inline-flex rounded-full px-3 py-0.5 text-base font-bold whitespace-nowrap"
              style={{ backgroundColor: palette.accent, color: palette.bg }}
            >
              {bn(total)}টি কার্ড{deck.sampleCount > 0 && ` · নমুনা ${bn(deck.sampleCount)}টি`}
            </span>
          )}
          {deck && total === 0 && locked > 0 && (
            <span
              className="mt-2 inline-flex rounded-full px-3 py-0.5 text-base font-bold whitespace-nowrap"
              style={{ backgroundColor: palette.accent, color: palette.bg }}
            >
              {bn(locked)}টি কার্ড
            </span>
          )}
          <span className="mt-1.5 block w-full text-[15px] leading-relaxed font-medium opacity-85">
            {!deck
              ? catalogTotal
                ? 'কার্ড লোড হচ্ছে…'
                : 'কার্ড আছে কিনা দেখা হচ্ছে…'
              : total > 0
                ? 'এই অধ্যায়ের কার্ড একটা একটা উল্টে পড়ো, স্লাইড করে জানি / আবার দেখতে হবে বলো।'
                : locked > 0
                  ? `${bn(locked)}টি কার্ড Lifetime Access-এ পাওয়া যাবে।`
                  : 'এখনও কোনো ফ্ল্যাশকার্ড যোগ করা হয়নি।'}
          </span>
          </span>
        </span>
        {deck && (total > 0 || locked > 0) && (
          <span
            className="relative flex shrink-0 items-center gap-1 self-start rounded-full px-4 py-2 font-bold whitespace-nowrap shadow-sm sm:self-center"
            style={{ backgroundColor: palette.ink, color: palette.bg }}
          >
            শুরু করো
            <ChevronRight size={19} className="transition-transform group-hover:translate-x-1" />
          </span>
        )}
      </button>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}

      {open && deck && (
        <div
          role="dialog" aria-modal="true" aria-label={`${book.title} — স্মার্ট ফ্ল্যাশকার্ড`}
          className="fixed inset-0 z-50 overflow-y-auto bg-[#0c2925]/60 backdrop-blur-sm"
        >
          <div className="mx-auto flex min-h-full w-full max-w-xl flex-col px-4 py-5 sm:py-8">
            <div className="flex items-center justify-between gap-3 text-white">
              <div className="min-w-0">
                <h2 className="truncate text-xl font-bold sm:text-2xl">
                  স্মার্ট ফ্ল্যাশকার্ড
                </h2>
                <p className="truncate text-sm text-white/75">
                  {book.title} · {chapterLabel(chapter, chapterIndex)}{book.sample && ' · নমুনা বই'}
                </p>
              </div>
              <button
                onClick={closeDeck} aria-label="ফ্ল্যাশকার্ড বন্ধ করো"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <X size={22} />
              </button>
            </div>

            {total === 0 ? (
              <div className="panel mt-8 p-7 text-center">
                <Crown className="mx-auto text-brand" size={30} />
                <p className="mt-3 text-lg font-semibold">
                  এই অধ্যায়ের {bn(locked)}টি কার্ড Lifetime Access-এ পাওয়া যাবে।
                </p>
                <p className="mt-1 text-muted">
                  ফ্রি অধ্যায়ের কার্ড যোগ হলে লগইন ছাড়াই এখানে পড়তে পারবে।
                </p>
                <button
                  className="primary mt-5"
                  onClick={() => { closeDeck(); location.hash = 'membership' }}
                >
                  <Crown size={18} /> Lifetime Access নাও
                </button>
              </div>
            ) : done ? (
              <div className="panel mt-8 p-7 text-center sm:p-9">
                <p className="text-lg font-semibold text-brand">এই রাউন্ড শেষ!</p>
                <p className="mt-2 text-4xl font-bold">
                  জানি {bn(knownCount)}টি · আবার {bn(againCards.length)}টি
                </p>
                <p className="mt-2 text-muted">
                  {againCards.length
                    ? '“আবার দেখতে হবে” কার্ডগুলো আরেক রাউন্ড ঘুরিয়ে নাও।'
                    : 'সব কার্ড জানা হয়ে গেছে। দারুণ!'}
                  {!email && ' লগইন না করায় এই হিসাব সেভ হয়নি।'}
                </p>
                {saveError && <p role="alert" className="mt-3 text-red-700">{saveError}</p>}
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  {againCards.length > 0 && (
                    <button className="primary" onClick={() => start(againCards)}>
                      <RotateCcw size={18} /> আবারের কার্ডগুলো ঘোরাও
                    </button>
                  )}
                  <button
                    className="rounded-xl border border-brand px-5 py-2.5 font-semibold text-brand"
                    onClick={() => start(shuffle ? shuffledCopy(chapterCards()) : chapterCards())}
                  >
                    প্রথম থেকে আবার
                  </button>
                  <button className="font-semibold text-muted" onClick={closeDeck}>
                    বন্ধ করো
                  </button>
                </div>
              </div>
            ) : card ? (
              <>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-white bg-white px-3.5 py-1.5 text-sm font-semibold text-[#123f36]">
                    {chapterLabel(chapter, chapterIndex)}
                  </span>
                  <span className="flex-1" />
                  <button
                    aria-pressed={shuffle}
                    className="flex items-center gap-1.5 rounded-full border border-white/35 px-3.5 py-1.5 text-sm font-semibold text-white aria-pressed:border-white aria-pressed:bg-white aria-pressed:text-[#123f36]"
                    onClick={() => {
                      const next = !shuffle
                      setShuffle(next)
                      start(next ? shuffledCopy(chapterCards()) : chapterCards())
                    }}
                  >
                    <Shuffle size={15} /> এলোমেলো
                  </button>
                </div>

                <div className="mt-5 flex items-center gap-3 text-white">
                  <span className="font-bold whitespace-nowrap">
                    {bn(index + 1)} / {bn(queue.length)}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/25">
                    <div
                      className="h-full rounded-full bg-white transition-all duration-500"
                      style={{ width: `${(index / queue.length) * 100}%` }}
                    />
                  </div>
                  <span className="text-sm text-white/75">
                    জানি {bn(knownCount)} · আবার {bn(againCards.length)}
                  </span>
                </div>

                <div
                  className="relative mx-auto mt-6 h-[min(540px,60vh)] min-h-[380px] w-full max-w-[430px]"
                  style={{ perspective: '1200px' }}
                >
                  {queue[index + 2] && (
                    <div aria-hidden className="absolute inset-0 translate-y-9 scale-[.93] rounded-[28px] border-2 opacity-50 shadow-xl transition-all duration-300"
                      style={{ backgroundColor: palette.bg, borderColor: palette.accent }} />
                  )}
                  {queue[index + 1] && (
                    <div aria-hidden className={`absolute inset-0 rounded-[28px] border-2 shadow-xl transition-all duration-300 ${leaving || Math.abs(dragX) > 24 ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-5 scale-[.965] opacity-90'}`}
                      style={{ backgroundColor: palette.bg, borderColor: palette.accent }} />
                  )}
                  <div
                    role="button" tabIndex={0}
                    aria-label={flipped ? 'কার্ডের সামনে দেখো' : 'কার্ড উল্টে উত্তর দেখো'}
                    className="absolute inset-0 cursor-grab touch-pan-y select-none active:cursor-grabbing"
                    style={{
                      transform: leaving
                        ? `translateX(${leaving === 'known' ? '125%' : '-125%'}) rotate(${leaving === 'known' ? 10 : -10}deg)`
                        : `translateX(${dragX}px) rotate(${dragX / 18}deg)`,
                      opacity: leaving ? 0 : 1,
                      transition: dragStart.current
                        ? 'none'
                        : 'transform .3s ease, opacity .3s ease',
                    }}
                    onPointerDown={(event) => {
                      dragStart.current = { x: event.clientX, at: Date.now() }
                      event.currentTarget.setPointerCapture(event.pointerId)
                    }}
                    onPointerMove={(event) => {
                      if (!dragStart.current || leaving) return
                      const dx = event.clientX - dragStart.current.x
                      setDragX(Math.max(-170, Math.min(170, dx)))
                    }}
                    onPointerUp={(event) => {
                      const startAt = dragStart.current
                      dragStart.current = null
                      if (!startAt || leaving) return
                      const dx = event.clientX - startAt.x
                      if (dx > 90) mark('known')
                      else if (dx < -90) mark('again')
                      else {
                        setDragX(0)
                        if (Math.abs(dx) < 8 && Date.now() - startAt.at < 450)
                          setFlipped((value) => !value)
                      }
                    }}
                    onPointerCancel={() => { dragStart.current = null; setDragX(0) }}
                    onKeyDown={(event) => {
                      if (event.key === ' ' || event.key === 'Enter') {
                        event.preventDefault()
                        setFlipped((value) => !value)
                      }
                    }}
                  >
                    <div
                      className="relative h-full transition-transform duration-500 [transform-style:preserve-3d]"
                      style={{ transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)' }}
                    >
                      <div
                        className="absolute inset-0 overflow-hidden rounded-[28px] shadow-2xl [backface-visibility:hidden]"
                        style={{ backgroundColor: palette.bg, color: palette.ink }}
                      >
                        <span
                          aria-hidden
                          className="absolute top-5 left-5 rounded-full border px-3 py-1 text-sm font-semibold"
                          style={{
                            borderColor: palette.accent, color: palette.accent,
                            opacity: dragX > 24 ? 1 : 0.35,
                          }}
                        >
                          জানি
                        </span>
                        <span
                          aria-hidden
                          className="absolute top-5 right-5 rounded-full border border-current px-3 py-1 text-sm font-semibold"
                          style={{ opacity: dragX < -24 ? 1 : 0.35 }}
                        >
                          আবার দেখতে হবে
                        </span>
                        <div className="relative flex h-full flex-col p-7 sm:p-9">
                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold opacity-85">
                            <span className="rounded-full border border-current/50 px-3 py-1">
                              {chapterTag(card)}
                            </span>
                            {card.sample && (
                              <span className="rounded-full border border-current/50 px-3 py-1">নমুনা</span>
                            )}
                            {card.state && !results[card.id] && (
                              <span className="rounded-full border border-current/50 px-3 py-1">
                                আগে: {card.state === 'known' ? 'জানি' : 'আবার দেখতে হবে'}
                              </span>
                            )}
                          </div>
                          <p className="flex flex-1 items-center justify-center text-center text-[clamp(26px,6.5vw,40px)] leading-snug font-bold whitespace-pre-line">
                            {card.front}
                          </p>
                          <p className="text-center text-sm font-medium opacity-75">
                            উত্তর দেখতে কার্ডে ট্যাপ করো
                          </p>
                        </div>
                      </div>
                      <div
                        className="absolute inset-0 overflow-hidden rounded-[28px] shadow-2xl [backface-visibility:hidden] [transform:rotateY(180deg)]"
                        style={{ backgroundColor: palette.ink, color: palette.bg }}
                      >
                        <div className="relative flex h-full flex-col p-7 sm:p-9">
                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold opacity-80">
                            <span className="rounded-full border border-current/50 px-3 py-1">
                              {chapterTag(card)} · উত্তর
                            </span>
                            {card.sample && (
                              <span className="rounded-full border border-current/50 px-3 py-1">নমুনা</span>
                            )}
                          </div>
                          <div className="flex flex-1 flex-col items-center justify-center text-center">
                            <p className="text-[clamp(26px,6.5vw,40px)] leading-snug font-bold whitespace-pre-line">
                              {card.back}
                            </p>
                            {card.explanation && (
                              <p className="mt-5 max-w-sm border-t border-current/25 pt-4 text-base leading-relaxed whitespace-pre-line opacity-85">
                                {card.explanation}
                              </p>
                            )}
                          </div>
                          <p className="text-center text-sm font-medium opacity-70">
                            ডানে স্লাইড = জানি · বামে স্লাইড = আবার দেখতে হবে
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mx-auto mt-14 grid w-full max-w-[430px] grid-cols-[1fr_auto_1fr] items-stretch gap-3">
                  <button
                    disabled={Boolean(leaving)}
                    className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/40 bg-white/10 px-3 font-bold text-white hover:bg-white/20"
                    onClick={() => mark('again')}
                  >
                    <RotateCcw size={18} /> আবার দেখতে হবে
                  </button>
                  <button
                    disabled={Boolean(leaving)}
                    aria-label={flipped ? 'প্রশ্ন দেখো' : 'উত্তর দেখো'}
                    className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/40 px-4 font-semibold text-white hover:bg-white/10"
                    onClick={() => setFlipped((value) => !value)}
                  >
                    <Repeat size={18} />
                    <span className="hidden sm:inline">{flipped ? 'প্রশ্ন' : 'উত্তর'}</span>
                  </button>
                  <button
                    disabled={Boolean(leaving)}
                    className="primary min-h-12! px-3!"
                    onClick={() => mark('known')}
                  >
                    <Check size={19} /> জানি
                  </button>
                </div>
                <p className="mt-4 text-center text-sm text-white/70">
                  কার্ডে ট্যাপ = উল্টানো · ডানে স্লাইড = জানি · বামে স্লাইড = আবার
                  {!email && ' · লগইন না করলে হিসাব সেভ হবে না'}
                </p>
                {saveError && (
                  <p role="alert" className="mt-2 text-center font-medium text-red-200">
                    {saveError}
                  </p>
                )}
                {locked > 0 && (
                  <div className="mx-auto mt-5 flex w-full max-w-[430px] flex-wrap items-center justify-center gap-3 rounded-2xl bg-white/10 px-4 py-3 text-center text-white">
                    <span className="flex items-center gap-2 font-medium">
                      <Crown size={18} /> আরও {bn(locked)}টি কার্ড Lifetime Access-এ
                    </span>
                    <button
                      className="font-bold underline underline-offset-4"
                      onClick={() => { closeDeck(); location.hash = 'membership' }}
                    >
                      Lifetime Access নাও
                    </button>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}
