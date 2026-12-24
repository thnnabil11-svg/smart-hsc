import { ArrowRight, BookOpen, Check, ChevronRight, ExternalLink, PartyPopper } from 'lucide-react'
import { Material } from './Membership'
import Flashcard from './Flashcard'
export type TextbookChapter = {
  id?: string | null
  chapterName?: string | null
  title: string
  isFree?: boolean | null
  status?: 'draft' | 'published' | null
  materialUrl?: string | null
  hasMaterial?: boolean
  // Uploaded R2 PDF (admin also gets name/size; key never leaves server).
  hasPdf?: boolean
  pdfName?: string | null
  pdfSize?: number | null
  pdfUploadedAt?: string | null
  // Smart Flash Card count (card text comes from /flashcard after the
  // free/Lifetime access check).
  flashcardCount?: number
  flashcardSampleCount?: number
}
export type Textbook = {
  id: string
  title: string
  sample?: boolean | null
  category: string
  subject: string
  batches: string[]
} & {
  chapters?: TextbookChapter[] | null
  // Cover colour, not an image: 'auto' (colour from subject) or one of
  // 16 colour variations 'c0'..'c15'. Legacy 't0'..'t7' theme-image
  // values are read as the matching colour. No geometric patterns.
  theme: string
}
export const bn = (n: number | string) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[+d])
export const chapterLabel = (chapter: { chapterName?: string | null }, index: number) =>
  chapter.chapterName?.trim() || `অধ্যায় ${bn(index + 1)}`
export const average = (values: number[]) =>
  Math.floor(values.reduce((a, b) => a + b, 0) / (values.length || 1))
// --- Image-free typographic book covers -------------------------------------
// A cover is generated from book data alone (subject, title, category,
// batch, chapters), so a newly added book instantly has a finished cover
// with no image to find or upload. Just colour — no geometric patterns
// (removed 2026-12-22). Colour is consistent per subject ('auto'), and
// the admin may pick one of 16 colour variations ('c0'..'c15').
export const coverPalettes = [
  { value: 'c0', label: 'গভীর সবুজ', bg: '#0d5c4d', ink: '#f4fbf7', accent: '#e9b44c' },
  { value: 'c1', label: 'নদী নীল', bg: '#175d7a', ink: '#f2f9fc', accent: '#f0c46a' },
  { value: 'c2', label: 'ইট লাল', bg: '#9c3d2e', ink: '#fff6ef', accent: '#f3c969' },
  { value: 'c3', label: 'সরিষা', bg: '#d9a441', ink: '#2c2110', accent: '#0d5c4d' },
  { value: 'c4', label: 'বেগুনি', bg: '#4b3a75', ink: '#f6f2ff', accent: '#d9a441' },
  { value: 'c5', label: 'টিল', bg: '#14666b', ink: '#effafa', accent: '#eec27a' },
  { value: 'c6', label: 'মাটি', bg: '#6b4a2f', ink: '#fbf3e7', accent: '#d9a441' },
  { value: 'c7', label: 'মেরুন', bg: '#7a2e4d', ink: '#fff3f7', accent: '#eec27a' },
  { value: 'c8', label: 'গাঢ় নীল', bg: '#1e3a5f', ink: '#f2f7fc', accent: '#e9b44c' },
  { value: 'c9', label: 'জলপাই', bg: '#4f6228', ink: '#f7f9ec', accent: '#f0c46a' },
  { value: 'c10', label: 'তামা', bg: '#7c4a21', ink: '#fdf3e7', accent: '#f3c969' },
  { value: 'c11', label: 'ধূসর নীল', bg: '#3d4e5f', ink: '#f2f6f9', accent: '#eec27a' },
  { value: 'c12', label: 'আলুবোখারা', bg: '#5e2b4e', ink: '#faf2f7', accent: '#e9b44c' },
  { value: 'c13', label: 'হালকা সবুজ', bg: '#a8b56b', ink: '#26300f', accent: '#0d5c4d' },
  { value: 'c14', label: 'আকাশি', bg: '#7fb3c8', ink: '#12303d', accent: '#9c3d2e' },
  { value: 'c15', label: 'কয়লা', bg: '#2f3336', ink: '#f5f2ea', accent: '#d9a441' },
] as const
export const coverStyleOptions = [
  { value: 'auto', label: 'অটো — বিষয় অনুযায়ী রং' },
  ...coverPalettes.map(({ value, label }) => ({ value, label })),
]
const hashOf = (value: string) => {
  let hash = 0
  for (const char of value) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  return hash
}
export const normalizeCoverStyle = (theme?: string | null) =>
  theme === 'auto' || /^c([0-9]|1[0-5])$/.test(theme ?? '')
    ? (theme as string)
    : /^t[0-7]$/.test(theme ?? '')
      ? `c${(theme as string)[1]}`
      : 'auto'
export function paletteFor(b: Textbook) {
  const style = normalizeCoverStyle(b.theme)
  if (style !== 'auto') return coverPalettes[Number(style.slice(1))]
  // Same subject, same colour. Sample subjects also use the category so
  // the নমুনা shelf still shows the range.
  const key = b.subject.includes('নমুনা') ? `${b.subject}:${b.category}` : b.subject.trim()
  return coverPalettes[hashOf(key) % 8] // auto keeps the original 8-colour subject mapping
}
const firstGrapheme = (value: string) => {
  const text = value.trim()
  try {
    return [...new Intl.Segmenter('bn', { granularity: 'grapheme' }).segment(text)][0]?.segment ?? text[0] ?? 'ব'
  } catch {
    return text[0] ?? 'ব'
  }
}
export function Cover({ b, progress }: { b: Textbook; progress?: number }) {
  const palette = paletteFor(b)
  const chapters = b.chapters ?? []
  const published = chapters.filter((c) => c.status === 'published')
  const access = published.some((c) => c.isFree)
    ? published.some((c) => !c.isFree)
      ? 'ফ্রি + Lifetime'
      : 'ফ্রি অধ্যায়'
    : published.length
      ? 'Lifetime Access'
      : b.sample
        ? 'নমুনা'
        : 'শীঘ্রই আসছে'
  return (
    <div
      aria-hidden
      data-cover-colour={palette.value}
      className="cover relative aspect-[.7] w-full overflow-hidden"
      style={{ backgroundColor: palette.bg, color: palette.ink }}
    >
      <span
        className="absolute top-[16%] right-[4%] text-[54cqw] leading-none font-bold select-none"
        style={{ color: palette.accent, opacity: 0.2 }}
      >
        {firstGrapheme(b.subject || b.title)}
      </span>
      <div className="relative flex h-full flex-col py-[9%] pr-[8%] pl-[15%]">
        <div className="cover-detail flex flex-wrap gap-[4cqw] text-[7.5cqw] font-semibold">
          <span className="rounded-full border border-current/50 px-[5cqw] py-[1.5cqw]">{b.category}</span>
          <span className="rounded-full border border-current/50 px-[5cqw] py-[1.5cqw]">
            HSC {b.batches.map(bn).join(' · ')}
          </span>
        </div>
        <div className="mt-[10%] text-[17cqw] leading-tight font-bold wrap-anywhere">{b.subject}</div>
        <div className="cover-detail mt-[3%] text-[10.5cqw] leading-snug font-medium opacity-90 wrap-anywhere">
          {b.title}
        </div>
        <div className="mt-auto">
          <div className="cover-detail mb-[5%] flex flex-wrap items-center gap-[4cqw] text-[8cqw] font-semibold">
            <span
              className="rounded-full px-[5cqw] py-[1.5cqw]"
              style={{ backgroundColor: palette.accent, color: palette.bg }}
            >
              {access}
            </span>
            <span className="opacity-85">{bn(chapters.length)} অধ্যায়</span>
          </div>
          {progress !== undefined && (
            <div className="cover-detail">
              <div className="mb-[2%] flex justify-between text-[8cqw] font-semibold">
                <span className="opacity-85">পড়া হয়েছে</span>
                <span>{bn(progress)}%</span>
              </div>
              <div className="h-[3.5cqw] overflow-hidden rounded-full bg-black/25">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, progress))}%`, backgroundColor: palette.accent }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
export function Bar({ value }: { value: number }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-[#e8f2ec] dark:bg-line">
      <div
        className="h-full rounded-full bg-brand transition-all duration-500"
        style={{ width: value + '%' }}
      />
    </div>
  )
}
export function Sample() {
  return (
    <span className="inline-flex items-center gap-2 text-sm font-medium text-muted before:size-1 before:rounded-full before:bg-current">নমুনা</span>
  )
}
export default function Study({
  book: b,
  marks,
  index,
  open,
  save,
  busy,
  celebrate,
  email,
}: {
  book: Textbook
  marks: number[]
  index: number
  open: (i: number) => void
  save: (n: number) => void
  busy: boolean
  celebrate: boolean
  email: string
}) {
  const chapters = b.chapters || [],
    c = chapters[index],
    current = marks.findIndex((n) => n !== 100),
    total = average(marks)
  return (
    <section className="grid items-start gap-7 lg:grid-cols-[.8fr_1.6fr] lg:gap-[6%]">
      <aside className="flex items-center gap-5 rounded-2xl bg-[#f3f6ef] dark:bg-surface p-5 sm:gap-7 sm:p-8 lg:sticky lg:top-8 lg:flex-col lg:py-10">
        <div className="w-[28%] max-w-28 shrink-0 lg:w-[66%] lg:max-w-44">
          <Cover b={b} progress={total} />
        </div>
        <div className="w-full min-w-0 lg:text-center">
          <div className="flex items-center gap-2 font-medium text-muted lg:justify-center">
            {b.category} বিষয় {b.sample && <Sample />}
          </div>
          <h1 className="mt-2 mb-4 text-2xl font-bold sm:text-3xl lg:mb-7">{b.title}</h1>
          <p className="mb-2 flex flex-wrap justify-between gap-1 font-medium text-brand">
            {bn(marks.filter((n) => n === 100).length)}/{bn(marks.length)} অধ্যায় সম্পন্ন{' '}
            <strong>{bn(total)}%</strong>
          </p>
          <Bar value={total} />
          {b.sample && (
            <p className="mt-4 text-sm text-muted">নমুনা পাঠ্যসূচি — বোর্ডের যাচাইকৃত বই বা অধ্যায় নয়।</p>
          )}
        </div>
      </aside>
      {c ? (
        <div className="panel px-5 py-7 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-brand">
            <span className="flex min-w-0 items-center gap-2 wrap-anywhere"><BookOpen size={20} className="shrink-0" /> {chapterLabel(c, index)}</span>
            {bn(marks[index])}% সম্পন্ন
          </div>
          <h2 className="mt-4 mb-5 text-3xl leading-snug font-bold wrap-anywhere sm:text-4xl">{c.title}</h2>
          {c.status === 'published' && c.id ? (
            <Material key={`${email}:${b.id}:${c.id}`} email={email} book={b.id} chapter={c.id} isFree={Boolean(c.isFree)} hasMaterial={Boolean(c.hasMaterial)} hasPdf={Boolean(c.hasPdf)} />
          ) : (
            <p className="border-l-[3px] border-[#ed9241] bg-[#fff7e8] p-4 text-amber-950 dark:bg-amber-400/10 dark:text-amber-100">
              এই অধ্যায়টি এখনও প্রকাশিত হয়নি।
            </p>
          )}
          {c.id && (
            <Flashcard
              key={`${email}:${b.id}:${c.id}`}
              book={b} chapter={c} chapterIndex={index} email={email}
            />
          )}
          <div className="mt-8 border-t border-line pt-7">
            <h3 className="text-2xl font-bold">কতটুকু পড়েছ?</h3>
            <p className="mt-1 text-muted">যতটুকু পড়েছ, নিচে সেটি বেছে নাও। পরে বদলাতে পারবে।</p>
            <div className="my-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[25, 50, 75, 100].map((n) => (
                <button
                  key={n}
                  disabled={busy}
                  aria-pressed={marks[index] === n}
                  className="flex flex-col items-center gap-3 rounded-xl border border-line py-4 font-semibold text-brand hover:border-brand aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-on-brand"
                  onClick={() => save(n)}
                >
                  <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8 -rotate-90" fill="none" stroke="currentColor" strokeWidth="4">
                    <circle cx="16" cy="16" r="13" opacity=".15" />
                    <circle cx="16" cy="16" r="13" pathLength="100" strokeDasharray={`${n} 100`} />
                    {n === 100 && <path d="m10 16 4 4 8-8" transform="rotate(90 16 16)" strokeWidth="2.5" />}
                  </svg>
                  {bn(n)}%
                </button>
              ))}
            </div>
            <p className="text-sm text-muted">
              {email ? 'পড়ার হিসাব তোমার অ্যাকাউন্টে সেভ হবে।' : 'লগইন না করলে পড়ার হিসাব শুধু এই ব্রাউজারে থাকবে।'}
            </p>
            {celebrate && (
              <div
                role="status"
                className="pop my-4 flex items-center justify-center gap-2 text-xl font-bold text-brand"
              >
                <PartyPopper className="text-amber-500" />
                দারুণ! আরও একটি অধ্যায় শেষ!
              </div>
            )}
            {marks[index] === 100 && (
              <button onClick={() => open(current)} className="primary mt-5">
                {current < 0 ? 'অধ্যায়ের তালিকা' : 'বাকি পড়া চালিয়ে যাও'} <ArrowRight size={18} />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div>
          <h2 className="heading mb-6 justify-between">
            অধ্যায়ের তালিকা
            <span className="text-base font-medium text-muted">{bn(chapters.length)} অধ্যায়</span>
          </h2>
          {!marks.length && 'এখনও কোনো অধ্যায় যোগ করা হয়নি।'}
          {chapters.map((ch, i) => {
            const done = marks[i] === 100,
              active = i === current || (!done && marks[i] > 0)
            return (
              <button
                key={ch.id}
                className="group relative flex w-full items-center gap-4 pb-4 pl-1 text-left sm:gap-7"
                onClick={() => open(i)}
              >
                {i < marks.length - 1 && (
                  <span
                    className={`absolute top-1/2 left-[27px] h-full border-l-2 ${done ? 'border-brand' : 'border-dashed border-[#bbcfc6]'}`}
                  />
                )}
                <span
                  className={`relative grid size-12 shrink-0 place-items-center rounded-full text-xl font-bold ${done ? 'bg-brand text-on-brand' : active ? 'bg-[#ffcf7d] text-[#162e2a] ring-4 ring-[#fff0ce] dark:ring-amber-300/20' : 'border-2 border-line bg-paper text-muted'}`}
                >
                  {done ? <Check /> : active ? <BookOpen /> : bn(i + 1)}
                </span>
                <span
                  className={`flex flex-1 items-center justify-between gap-2 rounded-xl border px-4 py-4 transition-colors group-hover:border-brand sm:px-6 ${active ? 'border-brand bg-[#eef7f1] dark:bg-[#16302e]' : 'border-line bg-surface'}`}
                >
                  <span className="min-w-0 wrap-anywhere">
                    <span className={`text-[15px] font-medium ${active || done ? 'text-brand' : 'text-muted'}`}>
                      {chapterLabel(ch, i)} ·{' '}
                      {done ? 'পড়া শেষ' : marks[i] ? `${bn(marks[i])}% পড়া হয়েছে` : active ? 'এখান থেকে শুরু করো' : 'শুরু করোনি'}
                    </span>
                    <strong className="mt-1 block text-lg sm:text-xl">{ch.title}
                      {ch.isFree && ch.status === 'published' && (
                        <span className="ml-2 inline-block rounded-full bg-brand/10 px-2.5 py-0.5 align-middle text-sm font-semibold text-brand">Free</span>
                      )}
                    </strong>
                  </span>
                  <ChevronRight size={20} className="shrink-0 text-brand transition-transform group-hover:translate-x-1" />
                </span>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
