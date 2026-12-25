'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, BookOpen, Check, ChevronRight, ExternalLink, FileUp, LibraryBig, Link2, LockKeyhole, Plus, Search, Trash2, Wallet, X } from 'lucide-react'
const isMaterialURL = (value: unknown): value is string =>
  typeof value === 'string' && URL.canParse(value) &&
  new URL(value).protocol === 'https:' && !new URL(value).username && !new URL(value).port
import { bn, chapterLabel, Cover, coverPalettes, normalizeCoverStyle, type Textbook } from './study'
import { field } from './Membership'
import AdminFlashcard from './AdminFlashcard'

type Entry = Textbook & { updatedAt?: string }
type Lesson = NonNullable<Entry['chapters']>[number]
const whole = 'সম্পূর্ণ বই'
const blank: Entry = {
  id: '', title: '', subject: '', category: 'মানবিক', theme: 'auto',
  batches: ['2027', '2028'], sample: false, chapters: [],
}

const formatSize = (bytes?: number | null) =>
  !bytes ? '' : bytes < 1024 * 1024
    ? `${bn(Math.max(1, Math.round(bytes / 1024)))} KB`
    : `${bn((bytes / 1024 / 1024).toFixed(1))} MB`

// Chapter PDF upload to Cloudflare R2: presigned direct browser->R2
// PUT with progress, then server verifies (%PDF + size) and saves.
// Needs the chapter saved first (it uploads against book/chapter ids).
function PdfUpload({ bookId, lesson, configured, update }: {
  bookId: string; lesson: Lesson; configured: boolean | null
  update: (patch: Partial<Lesson>) => void
}) {
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  async function upload(file: File) {
    setError('')
    if (!/\.pdf$/i.test(file.name)) return setError('শুধু PDF ফাইল আপলোড করা যাবে।')
    if (file.size > 50 * 1024 * 1024) return setError('PDF ফাইলটি সর্বোচ্চ ৫০ MB হতে পারবে।')
    setProgress(0)
    try {
      const presign = await fetch('/pdf-upload', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'presign', bookId, chapterId: lesson.id,
          filename: file.name, size: file.size,
        }),
      })
      const presigned = await presign.json().catch(() => null)
      if (!presign.ok) throw new Error(presigned?.error || 'আপলোড শুরু করা যায়নি।')
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('PUT', presigned.uploadUrl)
        xhr.setRequestHeader('Content-Type', 'application/pdf')
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) setProgress(Math.round(e.loaded / e.total * 100))
        }
        xhr.onload = () => xhr.status >= 200 && xhr.status < 300
          ? resolve() : reject(new Error('আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।'))
        xhr.onerror = () => reject(new Error('আপলোড ব্যর্থ হয়েছে। সংযোগ যাচাই করে আবার চেষ্টা করুন।'))
        xhr.send(file)
      })
      const complete = await fetch('/pdf-upload', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'complete', bookId, chapterId: lesson.id,
          key: presigned.key, filename: file.name, size: file.size,
        }),
      })
      const done = await complete.json().catch(() => null)
      if (!complete.ok) throw new Error(done?.error || 'PDF সেভ করা যায়নি।')
      update({
        hasPdf: true, pdfName: done.pdfName, pdfSize: done.pdfSize,
        pdfUploadedAt: done.pdfUploadedAt, hasMaterial: true,
      })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setProgress(null)
    }
  }
  async function remove() {
    if (!confirm(`“${lesson.pdfName || 'PDF'}” মুছে ফেলবেন? শিক্ষার্থীরা আর এই PDF খুলতে পারবে না।`)) return
    setError('')
    const response = await fetch('/pdf-upload', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'remove', bookId, chapterId: lesson.id }),
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) return setError(data?.error || 'PDF মোছা যায়নি।')
    update({ hasPdf: false, pdfName: null, pdfSize: null, pdfUploadedAt: null })
  }
  if (configured === false)
    return (
      <p className="rounded-xl bg-amber-500/10 p-3 text-sm font-medium">
        PDF স্টোরেজ (Cloudflare R2) এখনো সেটআপ করা হয়নি — সেটআপ শেষ হলে এখান থেকে
        সরাসরি PDF আপলোড করা যাবে। ততদিন নিচের লিংক ব্যবহার করুন।
      </p>
    )
  if (!bookId || !lesson.id)
    return (
      <p className="rounded-xl bg-paper p-3 text-sm text-muted">
        PDF আপলোড করতে আগে বইটি সেভ করুন (PDF/লিংক ছাড়া অধ্যায় খসড়া হিসেবে সেভ হবে), তারপর বইটি আবার খুলে এই অধ্যায়ে PDF আপলোড করে Published করে সেভ করুন।
      </p>
    )
  return (
    <div className="grid gap-2">
      {lesson.hasPdf && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl bg-brand/5 p-3 font-medium text-brand">
          <FileUp size={17} />
          <span className="min-w-0 flex-1 break-all">
            {lesson.pdfName} {lesson.pdfSize ? `· ${formatSize(lesson.pdfSize)}` : ''}
          </span>
          <button type="button" className="flex items-center gap-1 font-semibold text-red-700"
            disabled={progress !== null} onClick={() => void remove()}>
            <Trash2 size={16} /> মুছুন
          </button>
        </p>
      )}
      <label
        className={`grid cursor-pointer place-items-center gap-1 rounded-xl border border-dashed p-4 text-center font-semibold text-brand ${dragging ? 'border-brand bg-brand/10' : 'border-brand/40 bg-brand/5'}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault(); setDragging(false)
          const file = e.dataTransfer.files[0]
          if (file && progress === null) void upload(file)
        }}>
        <FileUp size={20} />
        {progress !== null
          ? `আপলোড হচ্ছে… ${bn(progress)}%`
          : lesson.hasPdf ? 'নতুন PDF দিয়ে বদলান (টেনে ছাড়ুন বা বেছে নিন)' : 'PDF আপলোড করুন (টেনে ছাড়ুন বা বেছে নিন)'}
        <span className="text-sm font-normal text-muted">সর্বোচ্চ ৫০ MB · শিক্ষার্থী অ্যাপের ভেতরেই পড়তে ও ডাউনলোড করতে পারবে</span>
        <input type="file" accept="application/pdf,.pdf" className="sr-only"
          disabled={progress !== null || configured === null}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void upload(file)
          }} />
      </label>
      {progress !== null && (
        <div className="h-2 overflow-hidden rounded-full bg-brand/10" role="progressbar"
          aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </div>
  )
}

function Editor({ original, close, saved, deleted }: {
  original: Entry; close: () => void; saved: (book: Entry) => void; deleted: (id: string) => void
}) {
  const [book, setBook] = useState(original)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pdfConfigured, setPdfConfigured] = useState<boolean | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  useEffect(() => {
    fetch('/pdf-upload', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'status' }),
    }).then((r) => r.json())
      .then((data) => setPdfConfigured(data.configured === true))
      .catch(() => setPdfConfigured(false))
  }, [])
  const lessons = book.chapters ?? []
  const previewBook = { ...book, title: book.title || 'বইয়ের নাম', subject: book.subject || 'বিষয়' }
  const selectedColour = normalizeCoverStyle(book.theme)
  const change = (patch: Partial<Entry>) => setBook({ ...book, ...patch })
  const update = (index: number, patch: Partial<Lesson>) =>
    change({ chapters: lessons.map((c, i) => i === index ? { ...c, ...patch } : c) })
  function add(title: string) {
    change({ chapters: [...lessons, { title, status: 'draft', materialUrl: '' }] })
    requestAnimationFrame(() => document.getElementById(`${title ? 'link' : 'name'}-${lessons.length}`)?.focus())
  }
  async function save() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/manage-books', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
          ...book,
          // Published without PDF/link saves as draft so a new chapter
          // can be saved first, then get its PDF uploaded.
          chapters: lessons.map((c) =>
            c.status === 'published' && !c.materialUrl && !c.hasPdf
              ? { ...c, status: 'draft' } : c),
        }),
      })
      const result = await response.json()
      if (!response.ok) return setError(result.error)
      saved(result.book)
    } catch { setError('সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।') }
    finally { setBusy(false) }
  }
  return (
    <form onSubmit={e => { e.preventDefault(); void save() }}>
      <button type="button" className="mb-5 flex items-center gap-2 font-semibold text-brand" disabled={busy}
        onClick={() => { if (original === book || confirm('সংরক্ষণ না করে ফিরে যাবেন?')) close() }}>
        <ArrowLeft size={18} /> সব বই
      </button>
      <fieldset disabled={busy} className="grid min-w-0 items-start gap-6 lg:grid-cols-[340px_1fr]">
        <section className="panel grid gap-4 p-6">
          <div className="flex items-center gap-5">
            <div className="w-24 shrink-0 sm:w-28">
              <Cover b={previewBook} />
            </div>
            <div>
              <h1 className="heading">{book.id ? 'বই সম্পাদনা' : 'নতুন বই'}</h1>
              <p className="mt-2 text-sm text-muted">
                প্রচ্ছদের ছবি লাগবে না — বইয়ের নাম, বিষয়, বিভাগ ও ব্যাচ থেকে প্রচ্ছদ নিজে তৈরি হবে।
                বাঁয়ের প্রিভিউতে যেমন দেখছেন, শিক্ষার্থীরাও তেমনই দেখবে।
              </p>
            </div>
          </div>
          <label>বইয়ের নাম<input required className={field} value={book.title} placeholder="বাংলা ১ম পত্র" onChange={e => change({ title: e.target.value })} /></label>
          <label>বিষয়<input required className={field} value={book.subject} placeholder="বাংলা" onChange={e => change({ subject: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label>বিভাগ<select className={field} value={book.category} onChange={e => change({ category: e.target.value as Entry['category'] })}>
              {['আবশ্যিক', 'মানবিক', 'অন্যান্য'].map(c => <option key={c}>{c}</option>)}
            </select></label>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-medium">প্রচ্ছদের রং</span>
              <span className="text-sm text-muted">
                {selectedColour === 'auto'
                  ? 'অটো — বিষয় অনুযায়ী রং'
                  : `${bn(selectedColour.slice(1))}. ${coverPalettes.find(c => c.value === selectedColour)?.label}`}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted">১৬টি রং থেকে বেছে নিন — কোনো নকশা নেই, শুধু রং। উপরের প্রিভিউতে সঙ্গে সঙ্গে দেখা যাবে।</p>
            <button type="button" aria-pressed={selectedColour === 'auto'}
              onClick={() => change({ theme: 'auto' })}
              className="mt-3 w-full rounded-xl border border-line px-3 py-2 text-sm font-semibold aria-pressed:border-brand aria-pressed:bg-brand/10 aria-pressed:text-brand">
              অটো — বিষয় অনুযায়ী রং
            </button>
            <div className="mt-2 grid grid-cols-4 gap-2" role="group" aria-label="প্রচ্ছদের রং বেছে নিন">
              {coverPalettes.map((palette, index) => (
                <button key={palette.value} type="button"
                  aria-label={`রং ${bn(index + 1)}: ${palette.label}`}
                  aria-pressed={selectedColour === palette.value}
                  onClick={() => change({ theme: palette.value })}
                  className="relative rounded-xl border border-line p-1.5 aria-pressed:border-brand aria-pressed:bg-brand/10 aria-pressed:ring-2 aria-pressed:ring-brand/40">
                  <span className="block aspect-[.7] w-full rounded-md" style={{ backgroundColor: palette.bg, boxShadow: `inset 0 0 0 2px ${palette.accent}` }} />
                  {selectedColour === palette.value && (
                    <span className="absolute top-0.5 right-0.5 grid size-5 place-items-center rounded-full bg-brand text-on-brand">
                      <Check size={13} />
                    </span>
                  )}
                  <span className="mt-1 block text-center text-[11px] leading-tight font-semibold">
                    {bn(index + 1)}. {palette.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-4">ব্যাচ
            {(['2027', '2028'] as const).map(b => <label key={b} className="flex items-center gap-2">
              <input type="checkbox" className="size-4 accent-brand" checked={book.batches.includes(b)}
                onChange={e => change({ batches: e.target.checked ? [...book.batches, b] : book.batches.filter(x => x !== b) })} />{bn(b)}
            </label>)}
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-brand" checked={!!book.sample}
            onChange={e => change({ sample: e.target.checked })} />নমুনা বই হিসেবে দেখান</label>
        </section>
        <section className="panel min-w-0 p-5 sm:p-7">
          <h2 className="heading"><BookOpen className="text-brand" /> অধ্যায় ও পাঠের লিংক</h2>
          <p className="mt-2 text-muted">নাম না দিলে অধ্যায়ের নম্বর দেখাবে। ফ্রি না করলে প্রকাশের পরও শুধু যাদের Lifetime Access আছে তারাই পড়তে পারবে।</p>
          <div className="my-5 flex flex-wrap gap-3">
            {[whole, ''].map(title => <button key={title} type="button" className="flex items-center gap-2 rounded-xl border border-brand/30 bg-brand/5 px-4 py-2.5 font-semibold text-brand hover:bg-brand/10"
              onClick={() => {
                const existing = lessons.findIndex(c => c.title === whole)
                if (title && existing >= 0) document.getElementById(`link-${existing}`)?.focus()
                else add(title)
              }}><Plus size={17} />{title || 'নতুন অধ্যায়'}</button>)}
          </div>
          {!lessons.length && <p className="rounded-xl border border-dashed border-line p-7 text-center text-muted">একটি লিংক থাকলে “সম্পূর্ণ বই” বেছে নিন।</p>}
          {lessons.map((lesson, i) => (
            <div key={lesson.id || i} className="grid gap-3 border-t border-line py-5">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 font-semibold wrap-anywhere text-brand">{chapterLabel(lesson, i)}</p>
                <div className="flex items-center gap-2">
                  <select aria-label={`পাঠ ${bn(i + 1)} প্রকাশ`} className="rounded-lg bg-brand/10 px-3 py-1.5 font-medium text-brand"
                    value={lesson.status || 'draft'} onChange={e => update(i, { status: e.target.value as Lesson['status'] })}>
                    <option value="draft">Draft</option><option value="published">Published</option>
                  </select>
                  {<button type="button" aria-label="পাঠ বাদ দিন"
                    onClick={() => change({ chapters: lessons.filter((_, j) => i !== j) })}><X size={18} /></button>}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-[2fr_3fr]">
                <label className="min-w-0 font-medium">অধ্যায়ের নাম
                  <input id={`name-${i}`} className={field} value={lesson.chapterName ?? ''} maxLength={100}
                    placeholder={`অধ্যায় ${bn(i + 1)}`} onChange={e => update(i, { chapterName: e.target.value })} />
                </label>
                <label className="min-w-0 font-medium">অধ্যায়ের শিরোনাম <span className="text-red-700">*</span>
                  <input required className={field} value={lesson.title} placeholder="যেমন: নাগরিক জীবন" onChange={e => update(i, { title: e.target.value })} />
                </label>
              </div>
              <PdfUpload bookId={book.id} lesson={lesson} configured={pdfConfigured}
                update={(patch) => update(i, patch)} />
              <div className="flex items-center gap-3">
                <input id={`link-${i}`} type="url" aria-label={`পাঠ ${bn(i + 1)} PDF/পাঠের লিংক`}
                  className={`${field} mt-0! min-w-0`} value={lesson.materialUrl || ''}
                  placeholder={lesson.hasPdf ? 'অথবা HTTPS লিংক (PDF থাকলে লাগবে না)' : 'অথবা HTTPS PDF/পাঠের লিংক পেস্ট করুন'}
                  onChange={e => update(i, { materialUrl: e.target.value.trim() })} />
                {isMaterialURL(lesson.materialUrl) && <a href={lesson.materialUrl} target="_blank" rel="noopener noreferrer" aria-label="লিংক পরীক্ষা করুন" className="text-brand"><ExternalLink size={20} /></a>}
              </div>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-paper px-4 py-3 has-checked:bg-brand/10">
                <span className="flex-1">
                  <strong className="block text-brand">সবার জন্য ফ্রি</strong>
                  <span className="text-sm text-muted">চালু করলে প্রকাশের পর লগইন ছাড়াই সবাই পড়তে পারবে।</span>
                </span>
                <input type="checkbox" role="switch" aria-label={`${chapterLabel(lesson, i)} সবার জন্য ফ্রি`}
                  checked={lesson.isFree === true} onChange={e => update(i, { isFree: e.target.checked })}
                  className="h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-muted/50 p-1 transition-colors before:block before:size-4 before:rounded-full before:bg-white before:transition-transform checked:bg-brand checked:before:translate-x-5 checked:before:bg-on-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand" />
              </label>
            </div>
          ))}
          <div className="sticky bottom-17 mt-3 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-surface py-4 min-[960px]:bottom-0">
            {error && <p role="alert" className="mr-auto text-red-700">{error}</p>}
            {book.id && <button type="button" disabled={busy}
              className={`mr-auto font-semibold ${confirmDelete ? 'rounded-xl bg-red-700 px-4 py-2.5 text-white' : 'text-red-700'}`}
              onClick={async () => {
                // Two-step inline confirm (no native dialog): first
                // click arms it, second click deletes the book.
                if (!confirmDelete) { setConfirmDelete(true); return }
                setBusy(true)
                try {
                  const response = await fetch('/manage-books', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'delete', id: book.id }),
                  })
                  const result = await response.json()
                  if (!response.ok) return setError(result.error)
                  deleted(book.id)
                } catch { setError('সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।') }
                finally { setBusy(false) }
              }}>{confirmDelete ? `“${book.title}” নিশ্চিত মুছুন — অধ্যায় ও পড়ার হিসাবও মুছে যাবে` : 'বই মুছে ফেলুন'}</button>}
            <button className="primary"><Check size={18} />{busy ? 'Saving…' : 'Save Changes'}</button>
          </div>
        </section>
      </fieldset>
    </form>
  )
}

type PanelUser = {
  id: string; email: string; role: string; batch: string; lifetime: boolean
  createdAt: string; payments: number; progressRows: number
}

function AdminAccess({ retry }: { retry: () => void }) {
  const [needsSetup, setNeedsSetup] = useState<boolean>()
  const [tokenRequired, setTokenRequired] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [totpNeeded, setTotpNeeded] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    fetch('/setup', { cache: 'no-store' }).then(r => r.json())
      .then(data => { setNeedsSetup(data.needsSetup === true); setTokenRequired(data.tokenRequired === true) })
      .catch(() => setNeedsSetup(false))
  }, [])
  async function submit(form: FormData) {
    setBusy(true); setError('')
    try {
      const response = await fetch(needsSetup ? '/setup' : '/student', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...Object.fromEntries(form), action: 'admin-login' }),
      })
      const data = await response.json()
      if (!response.ok) return setError(data.error || 'আবার চেষ্টা করুন।')
      if (data.totpRequired) {
        setTotpNeeded(true)
        setNotice('অ্যাডমিন 2FA চালু আছে। Authenticator অ্যাপের ৬ সংখ্যার কোড (বা রিকভারি কোড) দিয়ে আবার লগইন করুন।')
        return
      }
      retry()
      window.location.reload()
    } catch { setError('সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।') }
    finally { setBusy(false) }
  }
  return (
    <form className="mx-auto mt-5 grid max-w-sm gap-4 text-left"
      onSubmit={e => { e.preventDefault(); void submit(new FormData(e.currentTarget)) }}>
      <h2 className="heading">{needsSetup ? 'অ্যাডমিন সেটআপ' : 'অ্যাডমিন লগইন'}</h2>
      <p className="text-muted">
        {needsSetup
          ? 'প্রথম অ্যাডমিন অ্যাকাউন্ট তৈরি করুন। এই সেটআপ একবারই কাজ করবে; নিজের ইমেইল ও শক্ত পাসওয়ার্ড দিন।'
          : 'অ্যাডমিন ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।'}
      </p>
      <input required type="email" name="email" placeholder="অ্যাডমিন ইমেইল" className={field} />
      <input required type="password" name="password" minLength={needsSetup ? 12 : 8} maxLength={128}
        placeholder={needsSetup ? 'শক্ত পাসওয়ার্ড (অন্তত ১২ অক্ষর)' : 'পাসওয়ার্ড'} className={field} />
      {needsSetup && tokenRequired && (
        <input required type="password" name="setupToken" autoComplete="off"
          placeholder="সেটআপ টোকেন (SETUP_TOKEN)" className={field} />
      )}
      {!needsSetup && totpNeeded && (
        <input required name="totp" inputMode="numeric" autoComplete="one-time-code"
          maxLength={20} placeholder="2FA কোড (৬ সংখ্যা) বা রিকভারি কোড" className={field} />
      )}
      {notice && <p role="status" className="rounded-xl bg-brand/5 p-3 font-medium text-brand">{notice}</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button className="primary" disabled={busy || needsSetup === undefined}>
        {needsSetup ? 'অ্যাডমিন অ্যাকাউন্ট তৈরি করুন' : 'অ্যাডমিন লগইন করো'}
      </button>
    </form>
  )
}

type AuditEntry = { admin: string; action: string; target?: string; detail?: string; at: string }

function UsersPanel() {
  const [users, setUsers] = useState<PanelUser[]>()
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [totpEnabled, setTotpEnabled] = useState(false)
  const [totpSecret, setTotpSecret] = useState('')
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [supportContact, setSupportContact] = useState('')
  const [emailResetAvailable, setEmailResetAvailable] = useState(false)
  async function load() {
    try {
      const response = await fetch('/admin-panel', { cache: 'no-store' })
      const data = await response.json()
      if (response.ok) {
        setUsers(data.users); setAuditLog(data.audit ?? [])
        setTotpEnabled(Boolean(data.totpEnabled))
        setSupportContact(typeof data.supportContact === 'string' ? data.supportContact : '')
        setEmailResetAvailable(data.emailResetAvailable === true)
      }
      else setError(data.error)
    } catch { setError('ব্যবহারকারীর তালিকা পাওয়া যায়নি।') }
  }
  async function saveSupportContact(form: FormData) {
    setNotice('')
    const response = await fetch('/admin-panel', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'support-contact', supportContact: form.get('supportContact') }),
    })
    const data = await response.json().catch(() => null)
    if (response.ok) {
      setSupportContact(data.supportContact ?? '')
      setNotice(data.supportContact
        ? 'সাপোর্ট যোগাযোগ সেভ হয়েছে। এখন লগইন, পাসওয়ার্ড ভুলে গেলে, ফুটার, গোপনীয়তা ও পেমেন্ট সহায়তায় দেখাবে।'
        : 'সাপোর্ট যোগাযোগ মুছে ফেলা হয়েছে। শিক্ষার্থীরা এখন কোনো যোগাযোগ দেখতে পাবে না।')
    } else setNotice(data?.error || 'সাপোর্ট যোগাযোগ সেভ করা যায়নি।')
  }
  async function resetPassword(user: PanelUser) {
    if (!confirm(`${user.email} — নতুন অস্থায়ী পাসওয়ার্ড তৈরি করবেন? তার সব লগইন সেশন বন্ধ হয়ে যাবে।`)) return
    setNotice('')
    const response = await fetch('/admin-panel', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reset-password', userId: user.id }),
    })
    const data = await response.json().catch(() => null)
    if (response.ok && data?.temporaryPassword)
      setNotice(`${user.email} এর অস্থায়ী পাসওয়ার্ড: ${data.temporaryPassword} — এখনই তাকে জানিয়ে দিন, এটি আর দেখানো হবে না।`)
    else setNotice(data?.error || 'পাসওয়ার্ড রিসেট করা যায়নি।')
  }
  async function totp(action: string, fields: Record<string, string>) {
    setNotice('')
    const response = await fetch('/admin-panel', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...fields }),
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) { setNotice(data?.error || '2FA-এর কাজটি করা যায়নি।'); return }
    if (data.secret) setTotpSecret(data.secret)
    if (data.recoveryCodes) {
      setRecoveryCodes(data.recoveryCodes)
      setTotpSecret('')
      setTotpEnabled(true)
    }
    if (action === 'totp-disable') { setTotpEnabled(false); setRecoveryCodes([]) }
    void load()
  }
  useEffect(() => { void load() }, [])
  if (error) return <p className="mt-8 text-red-700">{error}</p>
  if (!users) return <p className="mt-8 text-muted">ব্যবহারকারীর তালিকা লোড হচ্ছে…</p>
  return (
    <section className="mt-10">
      {notice && <p role="status" className="panel mb-6 break-all p-4 font-semibold text-brand">{notice}</p>}
      <h2 className="heading mb-4">সাপোর্ট যোগাযোগ ও পাসওয়ার্ড সহায়তা</h2>
      <div className="panel mb-10 grid gap-4 p-5 sm:p-6">
        <p className="text-muted">
          {emailResetAvailable
            ? 'ইমেইল দিয়ে পাসওয়ার্ড বদলানো চালু আছে — শিক্ষার্থী “পাসওয়ার্ড ভুলে গেছ?” থেকে ইমেইল লিংক পাবে।'
            : 'ইমেইল দিয়ে পাসওয়ার্ড বদলানো এখনো চালু হয়নি (SMTP ও সাইটের ঠিকানা বসানো নেই)। শিক্ষার্থীকে সাইটে সেটাই সত্যি করে বলা হয়, কোনো ভুয়া “ইমেইল পাঠানো হয়েছে” দেখানো হয় না। ততদিন পাসওয়ার্ড ভুললে শিক্ষার্থী সাপোর্টে যোগাযোগ করবে, আর আপনি নিচের তালিকা থেকে তার অস্থায়ী পাসওয়ার্ড রিসেট করে দিতে পারবেন।'}
        </p>
        {!supportContact && (
          <p role="alert" className="rounded-xl bg-amber-500/10 p-4 font-medium">
            সাপোর্ট যোগাযোগ এখনো বসানো হয়নি — পাসওয়ার্ড বা পেমেন্ট নিয়ে সমস্যায়
            শিক্ষার্থীর যোগাযোগের কোনো উপায় নেই। লাইভ করার আগে আসল যোগাযোগ বসান।
          </p>
        )}
        <form key={supportContact} className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => { e.preventDefault(); void saveSupportContact(new FormData(e.currentTarget)) }}>
          <label className="min-w-64 flex-1">সাপোর্ট যোগাযোগ
            <input name="supportContact" maxLength={254} className={field}
              defaultValue={supportContact}
              placeholder="ইমেইল, মোবাইল নম্বর বা WhatsApp লিংক" />
          </label>
          <button className="primary">সেভ করুন</button>
        </form>
        <p className="text-sm text-muted">
          একটি যোগাযোগ দিন: ইমেইল, মোবাইল নম্বর (01… বা +8801…; শুধু WhatsApp
          দেখাবে, কল নয়), অথবা WhatsApp লিংক (https://wa.me/…)। এটি লগইন,
          পাসওয়ার্ড ভুলে গেলে, ফুটার, গোপনীয়তা নীতি ও পেমেন্ট সহায়তায়
          ক্লিকযোগ্য লিংক হিসেবে দেখাবে। খালি রেখে সেভ করলে মুছে যাবে।
        </p>
      </div>
      <h2 className="heading mb-4">অ্যাডমিন নিরাপত্তা (2FA)</h2>
      <div className="panel mb-10 grid gap-4 p-5 sm:p-6">
        <p className="text-muted">
          {totpEnabled
            ? '2FA চালু আছে — লগইনের সময় পাসওয়ার্ডের সঙ্গে Authenticator অ্যাপের কোড লাগবে।'
            : '2FA বন্ধ আছে। চালু করলে লগইনের সময় পাসওয়ার্ডের সঙ্গে Authenticator অ্যাপের ৬ সংখ্যার কোডও লাগবে।'}
        </p>
        {recoveryCodes.length > 0 && (
          <div role="status" className="rounded-xl bg-brand/5 p-4">
            <p className="font-semibold text-brand">
              রিকভারি কোডগুলো এখনই নিরাপদ জায়গায় লিখে রাখুন — এগুলো আর দেখানো হবে না।
              ফোন হারালে প্রতিটি কোড একবার করে লগইনে ব্যবহার করা যাবে।
            </p>
            <ul className="mt-3 grid grid-cols-2 gap-2 font-mono font-semibold sm:grid-cols-4">
              {recoveryCodes.map(code => <li key={code}>{code}</li>)}
            </ul>
          </div>
        )}
        {!totpEnabled && !totpSecret && (
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
            e.preventDefault()
            void totp('totp-enroll', Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
          }}>
            <label className="min-w-56 flex-1">আপনার পাসওয়ার্ড
              <input required type="password" name="password" maxLength={128} className={field} />
            </label>
            <button className="primary">2FA চালু করুন</button>
          </form>
        )}
        {!totpEnabled && totpSecret && (
          <div className="grid gap-3">
            <p>
              Authenticator অ্যাপে (Google Authenticator ইত্যাদি) এই সিক্রেটটি যোগ করুন, তারপর
              অ্যাপে দেখানো ৬ সংখ্যার কোড দিয়ে নিশ্চিত করুন:
            </p>
            <p className="break-all rounded-xl bg-paper p-4 font-mono text-lg font-bold tracking-wider">{totpSecret}</p>
            <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
              e.preventDefault()
              void totp('totp-confirm', Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
            }}>
              <label className="min-w-48 flex-1">৬ সংখ্যার কোড
                <input required name="code" inputMode="numeric" autoComplete="one-time-code"
                  maxLength={6} className={field} placeholder="123456" />
              </label>
              <button className="primary">নিশ্চিত করুন</button>
            </form>
          </div>
        )}
        {totpEnabled && (
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
            e.preventDefault()
            if (!confirm('2FA বন্ধ করবেন? এরপর শুধু পাসওয়ার্ডেই অ্যাডমিন লগইন হবে।')) return
            void totp('totp-disable', Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
          }}>
            <label className="min-w-48 flex-1">পাসওয়ার্ড
              <input required type="password" name="password" maxLength={128} className={field} />
            </label>
            <label className="min-w-48 flex-1">2FA / রিকভারি কোড
              <input required name="code" autoComplete="one-time-code" maxLength={20} className={field} />
            </label>
            <button className="font-semibold text-red-700">2FA বন্ধ করুন</button>
          </form>
        )}
      </div>
      <h2 className="heading mb-4">ব্যবহারকারী · {bn(users.length)}</h2>
      {notice && <p role="status" className="panel mb-4 break-all p-4 font-semibold text-brand">{notice}</p>}
      <div className="panel divide-y divide-line overflow-hidden">
        {users.map(user => (
          <div key={user.id} className="flex flex-wrap items-center gap-3 p-5">
            <div className="min-w-0 flex-1">
              <strong className="break-all">{user.email}</strong>
              <p className="text-muted">
                {user.role === 'admin' ? 'Admin' : 'Student'} · HSC {bn(user.batch)} ·
                {' '}পেমেন্ট আবেদন {bn(user.payments)} · পড়ার হিসাব {bn(user.progressRows)}
              </p>
            </div>
            <span className={`rounded-full px-3 py-1 font-semibold ${user.lifetime ? 'bg-brand/10 text-brand' : 'bg-paper text-muted'}`}>
              {user.lifetime ? 'Lifetime Access' : 'Free'}
            </span>
            <button className="font-semibold text-brand"
              onClick={async () => {
                if (!confirm(`${user.email} — Lifetime Access ${user.lifetime ? 'বন্ধ' : 'চালু'} করবেন?`)) return
                await fetch('/admin-panel', {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ action: 'lifetime', userId: user.id, lifetime: !user.lifetime }),
                })
                void load()
              }}>
              {user.lifetime ? 'বন্ধ করুন' : 'চালু করুন'}
            </button>
            {user.role === 'student' && (
              <button className="font-semibold text-brand" onClick={() => void resetPassword(user)}>
                পাসওয়ার্ড রিসেট
              </button>
            )}
          </div>
        ))}
        {!users.length && <p className="p-10 text-center text-muted">কোনো ব্যবহারকারী নেই।</p>}
      </div>
      {!!auditLog.length && (
        <>
          <h2 className="heading mb-4 mt-10">অ্যাডমিন কার্যক্রম</h2>
          <div className="panel divide-y divide-line overflow-hidden">
            {auditLog.map((entry, i) => (
              <div key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-4 text-sm">
                <strong>{entry.action}</strong>
                {entry.target && <span className="break-all text-muted">{entry.target}</span>}
                {entry.detail && <span className="break-all text-muted">{entry.detail}</span>}
                <span className="ml-auto text-muted">
                  {entry.admin} · {new Date(entry.at).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka' })}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

export default function AdminLibrary() {
  const router = useRouter()
  const [books, setBooks] = useState<Entry[]>()
  const [editing, setEditing] = useState<Entry>()
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // Separate admin tabs: books, Smart Flash Card, users/security.
  const [tab, setTab] = useState<'books' | 'flashcard' | 'users'>('books')
  async function load() {
    setError('')
    try {
      const response = await fetch('/manage-books', { cache: 'no-store' })
      const data = await response.json()
      if (response.ok) setBooks(data.books)
      else setError(data.error)
    } catch { setError('সংযোগে সমস্যা হয়েছে।') }
  }
  useEffect(() => { void load() }, [])
  if (!books) return (
    <section className="panel mx-auto my-8 max-w-lg p-8 text-center">
      <LockKeyhole size={30} className="mx-auto mb-4 text-brand" />
      <h1 className="heading justify-center">Admin Panel</h1>
      <p className="my-4 text-muted">{error || 'অনুমতি যাচাই হচ্ছে…'}</p>
      {error && <AdminAccess retry={load} />}
    </section>
  )
  function open(book?: Entry) {
    setEditing(book)
    setNotice('')
    window.scrollTo(0, 0)
  }
  if (editing) return <Editor original={editing} close={() => open()} deleted={id => {
    setBooks(books.filter(b => b.id !== id))
    open()
    setNotice('বইটি মুছে ফেলা হয়েছে।')
  }} saved={book => {
    setBooks([book, ...books.filter(b => b.id !== book.id)])
    open()
    setQuery('')
    setNotice(`“${book.title}” সেভ হয়েছে।`)
    router.refresh()
  }} />
  const chapters = books.flatMap(b => b.chapters ?? [])
  const list = books.filter(b => `${b.title} ${b.subject}`.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <section className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="heading">Admin Panel</h1>
        <div className="flex flex-wrap items-center gap-5 font-semibold text-brand">
          <a className="flex items-center gap-2" href="#payments"><Wallet size={18} /> Payment Review</a>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#094d43] py-6 text-white sm:py-8">
        {([['মোট বই', books.length, LibraryBig], ['মোট অধ্যায়', chapters.length, BookOpen],
          ['প্রকাশিত পাঠ', chapters.filter(c => c.status === 'published' && (c.materialUrl || c.hasPdf)).length, Link2]] as const).map(([label, count, Icon]) =>
          <div key={label} className="flex flex-col items-center justify-center gap-3 border-white/20 not-first:border-l sm:flex-row sm:gap-5">
            <Icon className="text-[#ffda95]" size={28} /><div className="text-center sm:text-left">
              <b className="block text-3xl">{bn(count)}</b>{label}
            </div>
          </div>)}
      </div>
      {notice && <p role="status" className="mt-5 font-semibold text-brand">{notice}</p>}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-line" role="tablist" aria-label="অ্যাডমিন বিভাগ">
        {([['books', 'বই'], ['flashcard', 'ফ্ল্যাশকার্ড'], ['users', 'ব্যবহারকারী ও নিরাপত্তা']] as const).map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key}
            className="border-b-[3px] border-transparent px-4 py-3 font-semibold text-muted hover:text-brand aria-selected:border-brand aria-selected:text-brand"
            onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'books' && (<>
      <div className="my-6 flex flex-wrap items-center justify-between gap-4">
        <label className="flex min-w-0 items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-muted focus-within:border-brand">
          <Search size={18} /><input type="search" className="min-w-0 outline-none" placeholder="বই বা বিষয় খুঁজুন" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
        <button className="primary" onClick={() => open(blank)}><Plus size={19} />নতুন বই</button>
      </div>
      <div className="panel divide-y divide-line overflow-hidden">
        {list.map(book => <button key={book.id} onClick={() => open(book)} className="flex w-full items-center gap-4 p-5 text-left hover:bg-brand/5 sm:gap-6">
          <div className="w-11 shrink-0"><Cover b={book} /></div>
          <div className="flex-1"><strong className="text-lg">{book.title}</strong>
            <p className="text-muted">{book.batches.map(bn).join(' · ')} · {bn(book.chapters?.length ?? 0)} অধ্যায়</p>
          </div>
          <span className="hidden items-center gap-2 font-semibold text-brand sm:flex"><Link2 size={18} />Edit Book</span>
          <ChevronRight size={18} className="text-brand" />
        </button>)}
        {!list.length && <p className="p-10 text-center text-muted">কোনো বই পাওয়া যায়নি।</p>}
      </div>
      </>)}
      {tab === 'flashcard' && <AdminFlashcard books={books} />}
      {tab === 'users' && <UsersPanel />}
    </section>
  )
}
