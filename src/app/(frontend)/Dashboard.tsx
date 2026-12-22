'use client'
import { useEffect, useState, useRef } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Landmark,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  GraduationCap,
  House,
  LibraryBig,
  Moon,
  Sun,
  Search,
  X,
} from 'lucide-react'
import { Emblem, Reader, Riverside, StatIcon } from './Artwork'
import Study, { type Textbook, bn, average, Bar, Cover, Sample, chapterLabel } from './study'
import MembershipView from './Membership'
import PaymentReview from './PaymentReview'
import AdminLibrary from './AdminLibrary'
import SupportContact, { SupportLink } from './SupportContact'
const nav = [
  ['home', 'হোম', House],
  ['books', 'লাইব্রেরি', LibraryBig],
  ['progress', 'Progress', ChartNoAxesColumn],
  ['membership', 'Membership', Crown],
] as const
type Batch = '2027' | '2028'
type Journal = Record<string, number>
function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}')
  } catch {
    return {}
  }
}
function go(to: string) {
  location.hash = to
  window.scrollTo(0, 0)
}

function ThemeToggle() {
  function toggle() {
    const root = document.documentElement
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light'
    try {
      localStorage.setItem('smart-hsc-theme', root.dataset.theme)
    } catch {
      // The theme still works for this visit when storage is blocked.
    }
  }
  return (
    <button onClick={toggle} className="grid size-10 shrink-0 place-items-center rounded-full border border-line text-brand hover:border-brand dark:text-amber-200">
      <Sun size={20} aria-hidden className="hidden dark:block" />
      <Moon size={20} aria-hidden className="dark:hidden" />
      <span className="sr-only"><span className="hidden dark:inline">লাইট মোড চালু করো</span><span className="dark:hidden">ডার্ক মোড চালু করো</span></span>
    </button>
  )
}

type AvatarChoice = 'boy' | 'girl'
function AvatarPicker({ value, onChange, name }: {
  value: AvatarChoice
  onChange?: (v: AvatarChoice) => void
  name?: string
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">প্রোফাইল ছবি বেছে নাও</legend>
      <div className="grid grid-cols-2 gap-3">
        {([['boy', 'ছেলে'], ['girl', 'মেয়ে']] as const).map(([v, label]) => (
          <label key={v}
            className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3 font-semibold transition-colors ${value === v ? 'border-brand bg-brand/5 text-brand' : 'border-line hover:border-brand'}`}>
            <input type="radio" name={name} value={v} checked={value === v}
              onChange={() => onChange?.(v)} className="sr-only" />
            <span className="size-12 shrink-0 overflow-hidden rounded-full"><Reader variant={v} /></span>
            {label}
            {value === v && <span aria-hidden className="ml-auto grid size-6 place-items-center rounded-full bg-brand text-sm text-white">✓</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Welcome() {
  return (
    <section className="relative bg-skyline">
      <Riverside />
      <div className="wrap relative flex min-h-[440px] flex-col items-start pt-7 min-[700px]:min-h-[clamp(340px,25vw,428px)] min-[700px]:justify-center min-[700px]:pt-0 min-[700px]:pb-10">
        <div className="flex items-center gap-2 text-[17px] font-semibold text-brand">
          <Landmark size={20} strokeWidth={1.8} /> মানবিক বিভাগ
        </div>
        <h1 className="mt-3 mb-4 text-[clamp(36px,5vw,56px)] leading-[1.28] font-bold text-[#123f36] dark:text-ink">
          আজ কী পড়বে?
        </h1>
        <p className="text-[17px] font-medium text-[#425c50] sm:text-[19px] dark:text-muted">
          পছন্দের বই বেছে নাও, পড়ো নিজের গতিতে।
        </p>
        <button onClick={() => go('books')} className="primary group mt-5 min-h-12! gap-5! text-[17px] sm:mt-6 sm:px-6! sm:text-lg">
          বই বেছে নাও
          <ArrowRight size={21} className="transition-transform group-hover:translate-x-1" />
        </button>
      </div>
    </section>
  )
}

function ProgressSummary({ all, count, home }: { all: number[]; count: number; home: boolean }) {
  const pct = average(all)
  const stats = [
    ['মোট বই', count],
    ['মোট অধ্যায়', all.length],
    ['অধ্যায় শেষ', all.filter((v) => v === 100).length],
  ] as const

  return (
    <section aria-label="সামগ্রিক অগ্রগতি" className={`relative grid grid-cols-3 items-center gap-y-4 rounded-2xl border border-[#1736240f] dark:border-line bg-surface py-5 shadow-[0_6px_28px_-8px_#4333141a,0_1px_3px_#43331408] min-[880px]:grid-cols-[1.35fr_1fr_1fr_1fr] min-[880px]:py-6 ${home ? '-mt-7 min-[700px]:-mt-11' : ''}`}>
      <div className="col-span-3 mx-5 flex items-center justify-center gap-5 border-b border-line pb-4 min-[880px]:col-span-1 min-[880px]:mx-0 min-[880px]:gap-4 min-[880px]:border-0 min-[880px]:pb-0 xl:gap-6">
        <div className="relative grid size-[70px] shrink-0 place-items-center xl:size-20">
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 84 84" aria-hidden="true">
            <circle cx="42" cy="42" r="36" fill="none" stroke="#ebf4ef" className="dark:stroke-line" strokeWidth="8" />
            <circle cx="42" cy="42" r="36" pathLength="100" fill="none" stroke="#10866c" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${pct} 100`} className="transition-[stroke-dasharray] duration-500 dark:stroke-brand" />
            <circle cx="78" cy="42" r="4" fill="#10866c" className="dark:fill-brand" />
          </svg>
          <b className="text-[22px] text-brand">{bn(pct)}%</b>
        </div>
        <div>
          <h2 className="text-lg leading-snug font-bold lg:text-xl">My Progress</h2>
          {home ? (
            <button onClick={() => go('progress')} className="mt-1 flex items-center gap-1 font-semibold text-brand hover:underline">
              বিস্তারিত দেখো <ArrowUpRight size={16} />
            </button>
          ) : <span className="text-muted">{bn(pct)}% সম্পন্ন</span>}
        </div>
      </div>
      {stats.map(([label, number], i) => (
        <div key={label} className="flex flex-col items-center justify-center gap-2 border-l border-line text-center nth-2:border-0 sm:flex-row sm:gap-4 sm:text-left min-[880px]:nth-2:border-l xl:gap-5">
          <StatIcon index={i} />
          <div>
            <b className="block text-[26px] leading-tight sm:text-[32px]">{bn(number)}</b>
            <span className="text-[15px] font-medium text-muted sm:text-[17px]">{label}</span>
          </div>
        </div>
      ))}
    </section>
  )
}

function ShelfBook({ book, scores, open, compact }: {
  book: Textbook
  scores: number[]
  open: () => void
  compact: boolean
}) {
  const pct = average(scores)
  return (
    <button onClick={open} className="group flex min-w-0 flex-col text-left">
      <div className="w-full transition-transform duration-300 motion-safe:group-hover:-translate-y-1.5">
        <Cover b={book} progress={pct} />
      </div>
      <strong className="mt-5 flex-1 text-lg leading-snug group-hover:text-brand sm:text-xl">{book.title}</strong>
      <span className="mt-1 flex flex-wrap items-center gap-x-2 text-[15px] text-muted">
        {compact ? `${bn(scores.length)} অধ্যায়` : `${book.category} বিষয়`}
        {book.sample && <Sample />}
      </span>
      {!compact && (
        <div className="mt-3 w-full">
          <div className="mb-2 flex flex-wrap justify-between gap-x-2 text-sm text-muted">
            {bn(scores.filter((n) => n === 100).length)}/{bn(scores.length)} অধ্যায় সম্পন্ন
            <b className="text-brand">{bn(pct)}%</b>
          </div>
          <Bar value={pct} />
        </div>
      )}
      <span className="mt-2 inline-flex items-center gap-2 font-semibold text-brand">
        {scores.some(Boolean) ? 'বইটি খোলো' : 'বইটি শুরু করো'}
        <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
      </span>
    </button>
  )
}

export default function Dashboard({ catalog }: { catalog: Textbook[] }) {
  const [batch, setBatch] = useState<Batch>('2027'),
    [path, setPath] = useState('home'),
    [filter, setFilter] = useState('সব বই'),
    [query, setQuery] = useState(''),
    [slide, setSlide] = useState(0)
  const [email, setEmail] = useState(''),
    [canReview, setCanReview] = useState(false),
    [marks, setMarks] = useState<Journal>({}),
    [recent, setRecent] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(true),
    [price, setPrice] = useState(90),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [authMode, setAuthMode] = useState<'login' | 'signup' | 'forgot' | 'reset'>('login'),
    [resetToken, setResetToken] = useState(''),
    [celebrate, setCelebrate] = useState(false),
    [adminError, setAdminError] = useState(''),
    [adminNotice, setAdminNotice] = useState(''),
    [adminTotpNeeded, setAdminTotpNeeded] = useState(false),
    [adminNeedsSetup, setAdminNeedsSetup] = useState<boolean>(),
    [adminTokenRequired, setAdminTokenRequired] = useState(false),
    // Public help info from the server: admin-set support contact and
    // whether email password-reset is actually live (SMTP + site URL).
    // null = not loaded yet, so the UI never claims either way early.
    [supportContact, setSupportContact] = useState(''),
    [emailResetAvailable, setEmailResetAvailable] = useState<boolean | null>(null),
    [avatar, setAvatar] = useState<AvatarChoice>('boy'),
    [signupAvatar, setSignupAvatar] = useState<AvatarChoice>('boy')
  const dialog = useRef<HTMLDialogElement>(null)
  const adminDialog = useRef<HTMLDialogElement>(null)
  const books = catalog.filter((b) => b.batches.includes(batch)),
    [page, id, cid] = path.split('/'),
    book = books.find((b) => b.id === id),
    index = book?.chapters?.findIndex((c) => c.id === cid) ?? -1
  const historyKey = `recent:${batch}:${email || 'guest'}`
  const score = (b: Textbook) =>
    (b.chapters || []).map((c) => marks[`${batch}:${b.id}:${c.id}`] || 0)
  const all = books.flatMap(score),
    started = books.filter((b) => score(b).some(Boolean)).length
  const ordered = [...books].sort(
    (a, b) =>
      Number(Boolean(recent[b.id])) - Number(Boolean(recent[a.id])) ||
      Object.keys(recent).indexOf(a.id) - Object.keys(recent).indexOf(b.id),
  )
  const resume = ordered.filter((b) => score(b).some((n) => n !== 100)),
    pool = resume.length ? resume : ordered,
    focus = pool[slide % pool.length],
    values = focus ? score(focus) : [],
    last = focus?.chapters?.findIndex((c) => c.id === recent[focus.id]) ?? -1,
    step =
      last >= 0 && values[last] !== 100
        ? last
        : Math.max(
            0,
            values.findIndex((n) => n !== 100),
          )
  const home = !book && !['books', 'progress', 'membership', 'payments', 'admin'].includes(page),
    library = page === 'books' && !book
  const open = (b: Textbook, i = -1) =>
    go(`books/${b.id}` + (i >= 0 && b.chapters?.[i] ? `/${b.chapters[i].id}` : ''))
  async function account(data?: Record<string, unknown>) {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(
        '/student',
        data
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data),
            }
          : { cache: 'no-store' },
      )
      const json = await res.json()
      if (!res.ok) throw Error(json.error || 'আবার চেষ্টা করো।')
      if (json.message) setNotice(json.message)
      setEmail(json.email)
      if (json.avatar === 'boy' || json.avatar === 'girl') setAvatar(json.avatar)
      setCanReview(json.canReview === true)
      if (typeof json.supportContact === 'string') setSupportContact(json.supportContact)
      if (typeof json.emailResetAvailable === 'boolean')
        setEmailResetAvailable(json.emailResetAvailable)
      if (json.price) setPrice(json.price)
      if (json.email && (json.batch === '2027' || json.batch === '2028')) setBatch(json.batch)
      setMarks(json.email ? json.study : read('guest'))
      if (json.email || !json.message) dialog.current?.close()
      return true
    } catch (e) {
      setError(
        e instanceof Error && /[\u0980-\u09ff]/.test(e.message)
          ? e.message
          : 'সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করো।',
      )
      return false
    } finally {
      setBusy(false)
    }
  }
  // Dedicated admin login, completely separate from the student
  // login above: the server only creates a session here for admin
  // accounts, so a failed attempt never disturbs a student session.
  // Footer entry: when no admin exists yet (fresh deploy), the same
  // dialog becomes first-admin setup instead of a login that can
  // never succeed. /setup disables itself once an admin is created.
  async function openAdminDialog() {
    setAdminError('')
    setAdminNotice('')
    setAdminTotpNeeded(false)
    setAdminNeedsSetup(undefined)
    adminDialog.current?.showModal()
    try {
      const res = await fetch('/setup', { cache: 'no-store' })
      const json = await res.json()
      setAdminNeedsSetup(json.needsSetup === true)
      setAdminTokenRequired(json.tokenRequired === true)
    } catch {
      setAdminNeedsSetup(false)
    }
  }
  async function adminSetup(fields: Record<string, FormDataEntryValue>) {
    setBusy(true)
    setAdminError('')
    try {
      const res = await fetch('/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      })
      const json = await res.json()
      if (!res.ok) throw Error(json.error || 'আবার চেষ্টা করো।')
      setAdminNeedsSetup(false)
      adminDialog.current?.close()
      await account()
      go('admin')
    } catch (e) {
      setAdminError(
        e instanceof Error && /[\u0980-\u09ff]/.test(e.message)
          ? e.message
          : 'সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করো।',
      )
    } finally {
      setBusy(false)
    }
  }
  async function adminLogin(fields: Record<string, FormDataEntryValue>) {
    setBusy(true)
    setAdminError('')
    try {
      const res = await fetch('/student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'admin-login', ...fields }),
      })
      const json = await res.json()
      if (!res.ok) throw Error(json.error || 'আবার চেষ্টা করো।')
      if (json.totpRequired) {
        setAdminTotpNeeded(true)
        setAdminNotice('অ্যাডমিন 2FA চালু আছে। Authenticator অ্যাপের ৬ সংখ্যার কোড (বা রিকভারি কোড) দিয়ে আবার লগইন করো।')
        return
      }
      setAdminTotpNeeded(false)
      setAdminNotice('')
      adminDialog.current?.close()
      await account()
      go('admin')
    } catch (e) {
      setAdminError(
        e instanceof Error && /[\u0980-\u09ff]/.test(e.message)
          ? e.message
          : 'সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করো।',
      )
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    function sync() {
      setPath(location.hash.slice(1) || 'home')
      setCelebrate(false)
      setSlide(0)
      setQuery('')
      setFilter('সব বই')
      setError('')
    }
    sync()
    const link = location.hash.match(/^#(verify|reset)\?token=([^&]+)/)
    if (link) {
      history.replaceState(null, '', location.pathname)
      if (link[1] === 'verify') {
        void account({ action: 'verify-email', token: decodeURIComponent(link[2]) })
          .then(() => dialog.current?.showModal())
      } else {
        setResetToken(decodeURIComponent(link[2]))
        setAuthMode('reset')
        dialog.current?.showModal()
      }
    }
    if (localStorage.getItem('batch') === '2028') setBatch('2028')
    void account()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  useEffect(() => {
    if (busy) return
    const data = read(historyKey)
    if (book) {
      const next = {
        [book.id]: cid || data[book.id] || '',
        ...Object.fromEntries(Object.entries(data).filter(([k]) => k !== book.id)),
      }
      localStorage.setItem(historyKey, JSON.stringify(next))
      setRecent(next)
    } else setRecent(data)
  }, [historyKey, book, cid, busy])
  async function save(value: number) {
    if (!book || !cid) return
    setCelebrate(false)
    const key = `${batch}:${book.id}:${cid}`
    if (email) {
      if (!(await account({ action: 'save', book: book.id, chapter: cid, batch, value }))) return
    } else {
      const next = { ...marks, [key]: value }
      try {
        localStorage.setItem('guest', JSON.stringify(next))
        setMarks(next)
      } catch {
        setError('এই ব্রাউজারে সংরক্ষণ করা যায়নি।')
        return
      }
    }
    if (value === 100 && marks[key] !== 100) setCelebrate(true)
  }
  const list = (home ? ordered : books)
    .filter(
      (b) =>
        (filter === 'সব বই' || filter === b.category) &&
        (b.title + b.subject).includes(query.trim()),
    )
  const changeBatch = (v: Batch) => {
    localStorage.setItem('batch', v)
    setBatch(v)
    if (email) void account({ action: 'batch', batch: v })
    setSlide(0)
    setFilter('সব বই')
    setQuery('')
    if (book) go('books')
  }
  return (
    <div className="min-h-screen bg-paper pb-28 text-ink min-[960px]:pb-16">
      <header className="relative z-10 border-b border-ink/5 bg-surface">
        <div className="wrap flex items-center justify-between gap-2">
          <button
            onClick={() => go('home')}
            className="flex h-[66px] items-center gap-1.5 font-sans text-[19px] font-extrabold tracking-[-.045em] whitespace-nowrap sm:h-[78px] sm:gap-2 sm:text-2xl xl:text-[26px] max-[390px]:[&>span]:hidden md:max-[860px]:[&>span]:hidden"
            aria-label="Smart HSC"
          >
            <Emblem />
            <span>
              Smart <span className="text-brand">HSC</span>
            </span>
          </button>
          <nav aria-label="মূল মেনু" className="fixed inset-x-0 bottom-0 flex justify-around border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_#17362408] max-[390px]:[&>button]:text-xs min-[960px]:static min-[960px]:gap-3 min-[960px]:border-0 min-[960px]:pb-0 min-[960px]:shadow-none xl:gap-8">
            {nav.map(([key, label, Icon]) => (
              <button
                onClick={() => go(key)}
                key={key}
                aria-current={page === key ? 'page' : undefined}
                className="relative flex h-[66px] flex-1 flex-col items-center justify-center gap-1.5 px-1 text-[14px] font-semibold whitespace-nowrap text-muted hover:text-brand aria-[current]:text-brand aria-[current]:after:absolute aria-[current]:after:top-0 aria-[current]:after:h-[3px] aria-[current]:after:w-12 aria-[current]:after:rounded-full aria-[current]:after:bg-brand min-[960px]:h-[78px] min-[960px]:flex-none min-[960px]:flex-row min-[960px]:text-base min-[960px]:aria-[current]:after:top-auto min-[960px]:aria-[current]:after:bottom-0 min-[960px]:aria-[current]:after:w-full xl:text-lg"
              >
                <Icon size={20} strokeWidth={page === key ? 2.25 : 1.75} />
                {label}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2 lg:gap-3 xl:gap-5">
            <label className="relative flex h-10 items-center gap-1.5 rounded-xl border border-line px-2 font-semibold text-ink hover:border-brand focus-within:ring-2 focus-within:ring-brand sm:gap-2 sm:px-3">
              <GraduationCap className="hidden text-brand lg:block" size={21} />
              HSC {bn(batch)}
              <ChevronDown size={16} />
              <select
                aria-label="ব্যাচ নির্বাচন"
                className="absolute inset-0 w-full opacity-0"
                value={batch}
                onChange={(e) => changeBatch(e.target.value as Batch)}
              >
                <option value="2027">HSC ২০২৭</option>
                <option value="2028">HSC ২০২৮</option>
              </select>
            </label>
            <ThemeToggle />
            <span className="hidden h-7 w-px bg-line lg:block" />
            <button
              aria-label="আমার অ্যাকাউন্ট"
              onClick={() => {
                setError('')
                dialog.current?.showModal()
              }}
              className="group flex items-center gap-2"
            >
              <span className="grid size-10 place-items-center rounded-full bg-[#ffe4b1] text-lg font-bold text-[#162e2a] ring-brand/30 ring-offset-surface ring-offset-2 group-hover:ring-2 sm:size-11">
                <Reader variant={email ? avatar : 'boy'} />
              </span>
              <ChevronDown size={16} className="hidden lg:block" />
            </button>
          </div>
        </div>
      </header>
      {catalog.some((b) => b.sample) && (
        <p role="note" className="border-b border-line bg-[#fff7e8] px-4 py-2.5 text-center text-[15px] font-medium text-amber-950 dark:bg-amber-400/10 dark:text-amber-100">
          নমুনা বই দেখানো হচ্ছে — আসল বই যোগ হলে এখানে দেখতে পাবে। অ্যাকাউন্টে লগইন করলে পড়ার হিসাব সেভ থাকবে।
        </p>
      )}
      {home && <Welcome />}
      <main className={`wrap ${home ? '' : 'pt-7 sm:pt-10'}`}>
        {(home || page === 'progress') && <ProgressSummary all={all} count={books.length} home={home} />}
        {error && !dialog.current?.open && (
          <p role="alert" className="my-3 text-red-700">
            {error}
          </p>
        )}
        {page === 'admin' ? <AdminLibrary /> : page === 'membership' ? (
          <MembershipView key={email} email={email} supportContact={supportContact} login={() => { setError(''); dialog.current?.showModal() }} />
        ) : page === 'payments' ? <PaymentReview /> : book ? (
          <>
            <button
              className="mb-5 flex items-center gap-2 font-semibold text-brand"
              onClick={() => (index >= 0 ? open(book) : go('books'))}
            >
              <ArrowLeft size={18} />
              {index >= 0 ? 'অধ্যায়ের তালিকা' : 'লাইব্রেরি'}
            </button>
            <Study
              {...{ book, index, busy, celebrate, save, email }}
              marks={score(book)}
              open={(i) => open(book, i)}
            />
          </>
        ) : (
          <div className={home ? 'mt-8 grid gap-12 sm:mt-10' : ''}>
            {home && (
              <section className="min-w-0">
                <div className="mb-5 flex min-h-10 items-center justify-between">
                  <h2 className="heading sm:text-4xl!">{Object.keys(recent).length || started ? 'যেখানে থেমেছিলে' : 'আজকের পড়া'}</h2>
                  <div className="flex gap-2">
                    {pool.length > 1 && [-1, 1].map((d) => (
                      <button
                        aria-label={d === 1 ? 'পরের বই' : 'আগের বই'}
                        key={d}
                        onClick={() => setSlide((slide + d + pool.length) % pool.length)}
                        className="grid size-10 place-items-center rounded-full border border-line bg-surface text-ink hover:border-brand hover:text-brand"
                      >
                        {d === 1 ? <ChevronRight size={19} /> : <ChevronLeft size={19} />}
                      </button>
                    ))}
                  </div>
                </div>
                {focus ? (
                  <div aria-live="polite" className="flex flex-col gap-6 rounded-[28px] bg-[#e9f6ef] p-6 dark:bg-[#16302e] sm:flex-row sm:gap-10 sm:p-10">
                    <button onClick={() => open(focus)} aria-label={`${focus.title} খোলো`} className="w-40 shrink-0 self-start transition-transform duration-300 motion-safe:hover:-translate-y-1 sm:w-52">
                      <Cover b={focus} />
                    </button>
                    <div className="flex min-w-0 flex-1 flex-col items-start">
                      <button onClick={() => open(focus)} className="flex flex-wrap items-center gap-x-2 text-left text-[32px] leading-snug font-bold hover:text-brand sm:text-[40px]">
                        {focus.title}
                        {focus.sample && <span className="text-base font-medium text-muted">· নমুনা</span>}
                      </button>
                      <p className="mt-3 text-lg font-medium wrap-anywhere text-[#3c5b52] dark:text-muted sm:text-xl">
                        {focus.chapters?.[step]
                          ? `${chapterLabel(focus.chapters[step], step)}: ${focus.chapters[step].title}`
                          : 'অধ্যায় এখনও যোগ করা হয়নি'}
                      </p>
                      <p className="mt-1.5 text-[15px] text-muted">
                        {focus.category} · {bn(values.filter((v) => v === 100).length)}/{bn(values.length)} অধ্যায় সম্পন্ন
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {focus.chapters?.some((c) => c.status === 'published' && c.isFree) && (
                          <span className="rounded-full bg-[#d8ecdf] px-3 py-1 text-sm font-medium text-[#2e5b4c] dark:bg-[#22463f] dark:text-[#bfe3d2]">Free অধ্যায় আছে</span>
                        )}
                        {focus.chapters?.some((c) => c.status === 'published' && !c.isFree) && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#d8ecdf] px-3 py-1 text-sm font-medium text-[#2e5b4c] dark:bg-[#22463f] dark:text-[#bfe3d2]">
                            <Crown size={14} /> Lifetime
                          </span>
                        )}
                      </div>
                      <div className="mt-8 w-full">
                        <div className="mb-2 flex items-end justify-between gap-1 text-[15px] font-medium text-[#3c5b52] dark:text-muted">
                          পড়া হয়েছে <b className="text-lg text-brand">{bn(average(values))}%</b>
                        </div>
                        <div className="flex gap-1.5">
                          {values.map((value, i) => (
                            <div key={i} className="h-2 flex-1 overflow-hidden rounded-full bg-[#cfe6da] dark:bg-[#33524e]">
                              <div className="h-full bg-brand" style={{ width: `${value}%` }} />
                            </div>
                          ))}
                        </div>
                      </div>
                      <button className="primary mt-7 px-7! py-3.5! text-lg max-sm:px-4!" onClick={() => open(focus, step)}>
                        {values[step] ? 'পড়া চালিয়ে যাও' : 'পড়া শুরু করো'} <ArrowRight size={18} />
                      </button>
                    </div>
                  </div>
                ) : <p>এখনও কোনো বই যোগ করা হয়নি।</p>}
              </section>
            )}
            {page === 'progress' ? (
              <div className="mt-10 grid gap-x-12 md:grid-cols-2">
                <h2 className="heading col-span-full mb-3">কোন বই কতটুকু পড়েছ</h2>
                {ordered.map((b) => (
                  <button
                    key={b.id}
                    className="flex w-full items-center gap-5 border-b border-line py-5 text-left hover:border-brand hover:text-brand"
                    onClick={() => open(b)}
                  >
                    <div className="w-12">
                      <Cover b={b} />
                    </div>
                    <div className="flex-1">
                      <strong>{b.title}</strong>
                      <span className="float-right font-semibold text-brand">
                        {bn(average(score(b)))}%
                      </span>
                      <div className="mt-2">
                        <Bar value={average(score(b))} />
                      </div>
                    </div>
                    <ChevronRight />
                  </button>
                ))}
                {!started && <p className="col-span-full mt-7 text-center text-muted">অধ্যায় খুলে কতটুকু পড়েছ বেছে নাও। এখানে সব বইয়ের হিসাব দেখতে পাবে।</p>}
              </div>
            ) : (
              <section className="min-w-0">
                <div className="mb-5 flex min-h-10 flex-wrap items-center justify-between gap-3">
                  <h2 className={`heading ${library ? 'sm:text-4xl!' : ''}`}>
                    {home ? 'সব বই' : 'লাইব্রেরি'}
                  </h2>
                  {!home && (
                    <label className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-muted focus-within:border-brand sm:w-80">
                      <Search size={18} />
                      <input
                        className="min-w-0 flex-1 text-ink outline-none"
                        type="search"
                        aria-label="বই খুঁজে নাও"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="বই খুঁজে নাও"
                      />
                    </label>
                  )}
                </div>
                {library && (
                  <div className="mb-8 flex flex-wrap gap-4 border-b border-line sm:gap-8">
                    {['সব বই', ...new Set(books.map((b) => b.category))].map((f) => (
                      <button
                        key={f}
                        aria-pressed={f === filter}
                        className="border-b-[3px] border-transparent py-3 font-semibold text-muted hover:text-brand aria-pressed:border-brand aria-pressed:text-brand sm:text-lg"
                        onClick={() => setFilter(f)}
                      >
                        {f}
                        {f !== 'সব বই' && ' বিষয়'}
                      </button>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 sm:gap-x-9 md:grid-cols-4 lg:grid-cols-5 xl:gap-x-12">
                  {list.map((b) => (
                    <ShelfBook key={b.id} book={b} scores={score(b)} open={() => open(b)} compact={false} />
                  ))}
                </div>
                {!list.length && <p className="py-10 text-center">কোনো বই পাওয়া যায়নি।</p>}
                {books.some((b) => b.sample) && (
                  <p className="mt-6 text-center text-sm text-muted">
                    নমুনা হিসেবে চিহ্নিত বই ও অধ্যায়গুলো বোর্ডের যাচাইকৃত পাঠ্যসূচি নয়।
                  </p>
                )}
              </section>
            )}
          </div>
        )}
      </main>
      <footer className="wrap mt-14 border-t border-line pt-6 text-center text-sm text-muted">
        Smart HSC · মানবিক বিভাগ ·{' '}
        <a className="font-semibold text-brand hover:underline" href="/privacy">
          গোপনীয়তা নীতি
        </a>
        {supportContact && (
          <>
            {' · সাপোর্ট: '}
            <SupportLink contact={supportContact} />
          </>
        )}
        {' · '}
        <button
          className="font-medium text-muted hover:text-brand hover:underline"
          onClick={() => {
            if (canReview) go('admin')
            else void openAdminDialog()
          }}
        >
          {canReview ? 'অ্যাডমিন প্যানেল' : 'অ্যাডমিন লগইন'}
        </button>
      </footer>
      <dialog
        ref={dialog}
        className="panel fixed inset-0 m-auto w-[92%] max-w-sm p-7 text-ink backdrop:bg-[#0c2925]/50 backdrop:backdrop-blur-xs"
      >
        <button
          className="float-right grid size-10 place-items-center rounded-full bg-paper hover:text-brand"
          aria-label="বন্ধ করো"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <Emblem />
        <h2 className="heading mt-5 mb-4">
          {email ? 'আমার অ্যাকাউন্ট'
            : authMode === 'signup' ? 'অ্যাকাউন্ট খোলো'
            : authMode === 'forgot' ? 'পাসওয়ার্ড ভুলে গেছ?'
            : authMode === 'reset' ? 'নতুন পাসওয়ার্ড দাও'
            : 'লগইন করো'}
        </h2>
        {notice && <p role="status" className="mb-4 rounded-xl bg-brand/5 p-3 font-medium text-brand">{notice}</p>}
        {email ? (
          <>
            <div className="mb-4 flex items-center gap-3">
              <span className="size-14 shrink-0 overflow-hidden rounded-full"><Reader variant={avatar} /></span>
              <p className="break-all">{email}</p>
            </div>
            <div className="mb-5">
              <AvatarPicker value={avatar} onChange={(v) => { setAvatar(v); void account({ action: 'avatar', avatar: v }) }} />
            </div>
            <button className="mb-5 flex w-full items-center gap-3 rounded-xl bg-brand/5 p-4 font-semibold text-brand"
              onClick={() => { dialog.current?.close(); go('membership') }}>
              <Crown size={20} /> Lifetime Access · ৳{bn(price)} <ChevronRight className="ml-auto" size={18} />
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() => account({ action: 'logout' })}
            >
              Log out
            </button>
            <div className="mt-6 grid gap-3 border-t border-line pt-5 text-left">
              <button className="font-semibold text-brand" disabled={busy} onClick={async () => {
                const res = await fetch('/student', {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ action: 'export' }),
                })
                if (!res.ok) { setError('তথ্য ডাউনলোড করা যায়নি।'); return }
                const blob = new Blob([JSON.stringify(await res.json(), null, 2)], { type: 'application/json' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url; a.download = 'smart-hsc-my-data.json'; a.click()
                URL.revokeObjectURL(url)
              }}>আমার তথ্য ডাউনলোড করো (JSON)</button>
              <form className="grid gap-2" onSubmit={(e) => {
                e.preventDefault()
                void account({ action: 'change-password', ...Object.fromEntries(new FormData(e.currentTarget)) })
              }}>
                <input required type="password" name="password" maxLength={128}
                  className="rounded-lg border border-line p-3" placeholder="বর্তমান পাসওয়ার্ড" />
                <input required type="password" name="newPassword" minLength={8} maxLength={128}
                  className="rounded-lg border border-line p-3" placeholder="নতুন পাসওয়ার্ড (অন্তত ৮ অক্ষর)" />
                <button className="font-semibold text-brand" disabled={busy}>পাসওয়ার্ড বদলাও</button>
              </form>
              <button className="font-semibold text-brand" disabled={busy}
                onClick={() => account({ action: 'logout-all' })}>
                সব ডিভাইস থেকে লগআউট করো
              </button>
              <a className="font-semibold text-brand" href="/privacy">গোপনীয়তা নীতি</a>
              {supportContact && (
                <p>সাপোর্ট: <SupportLink contact={supportContact} /></p>
              )}
              {!canReview && (
                <form className="grid gap-2 border-t border-line pt-4" onSubmit={(e) => {
                  e.preventDefault()
                  if (!confirm('অ্যাকাউন্ট মুছে ফেললে ইমেইল, পড়ার হিসাব ও ফ্ল্যাশকার্ডের হিসাব মুছে যাবে। পেমেন্টের শুধু পরিমাণ/TrxID নাম-নম্বর ছাড়া হিসাবরক্ষণের জন্য থাকবে। নিশ্চিত?')) return
                  void account({ action: 'delete-account', ...Object.fromEntries(new FormData(e.currentTarget)) })
                }}>
                  <p className="text-sm text-muted">অ্যাকাউন্ট মুছে ফেলতে পাসওয়ার্ড দাও। এটি ফেরানো যাবে না।</p>
                  <input required type="password" name="password" maxLength={128}
                    className="rounded-lg border border-line p-3" placeholder="পাসওয়ার্ড" />
                  <button className="font-semibold text-red-700" disabled={busy}>আমার অ্যাকাউন্ট মুছে ফেলো</button>
                </form>
              )}
            </div>
          </>
        ) : authMode === 'forgot' && emailResetAvailable === false ? (
          // Email reset is not live yet (no SMTP/site URL configured):
          // say so plainly, never offer a fake "send link" button, and
          // route the student to support / admin manual reset.
          <div className="grid gap-4">
            <SupportContact contact={supportContact}>
              <p>
                ইমেইল দিয়ে পাসওয়ার্ড বদলানোর ব্যবস্থা এখনো চালু হয়নি, তাই এখান থেকে
                কোনো ইমেইল বা লিংক যাবে না।
              </p>
              <p className="mt-2">
                পাসওয়ার্ড ভুলে গেলে সাপোর্টে তোমার অ্যাকাউন্টের ইমেইল জানাও।
                অ্যাডমিন যাচাই করে একটি অস্থায়ী পাসওয়ার্ড দিতে পারবেন; সেটি দিয়ে
                লগইন করে নিজের পাসওয়ার্ড বদলে নাও। কাউকে OTP বা বিকাশ PIN দেবে না।
              </p>
            </SupportContact>
            <button className="font-semibold text-brand" type="button"
              onClick={() => { setError(''); setNotice(''); setAuthMode('login') }}>
              লগইনে ফিরে যাও
            </button>
          </div>
        ) : authMode === 'forgot' || authMode === 'reset' ? (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              const fields = Object.fromEntries(new FormData(e.currentTarget))
              void account(authMode === 'forgot'
                ? { action: 'request-reset', ...fields }
                : { action: 'reset-password', token: resetToken, ...fields })
                .then((ok) => { if (ok && authMode === 'reset') setAuthMode('login') })
            }}
          >
            <p className="text-muted">
              {authMode === 'forgot'
                ? 'তোমার অ্যাকাউন্টের ইমেইল দাও। অ্যাকাউন্ট থাকলে সেই ইমেইলে পাসওয়ার্ড বদলানোর লিংক পাঠানো হবে (১ ঘণ্টা পর্যন্ত কাজ করবে)।'
                : 'ইমেইলের লিংক থেকে এসেছ। নতুন পাসওয়ার্ড দাও।'}
            </p>
            {authMode === 'forgot' ? (
              <input required type="email" name="email" placeholder="ইমেইল" autoComplete="email"
                className="rounded-lg border border-line p-3" />
            ) : (
              <input required type="password" name="newPassword" minLength={8} maxLength={128}
                autoComplete="new-password"
                className="rounded-lg border border-line p-3" placeholder="নতুন পাসওয়ার্ড (অন্তত ৮ অক্ষর)" />
            )}
            <button className="primary" disabled={busy}>
              {authMode === 'forgot' ? 'লিংক পাঠাও' : 'পাসওয়ার্ড বদলাও'}
            </button>
            {authMode === 'forgot' && supportContact && (
              <SupportContact contact={supportContact}>
                <p>লিংক না পেলে বা ইমেইলে ঢুকতে না পারলে সাপোর্টে যোগাযোগ করো।</p>
              </SupportContact>
            )}
            <button className="font-semibold text-brand" type="button"
              onClick={() => { setError(''); setNotice(''); setAuthMode('login') }}>
              লগইনে ফিরে যাও
            </button>
          </form>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              void account({
                action: authMode === 'signup' ? 'signup' : 'login',
                ...Object.fromEntries(new FormData(e.currentTarget)), batch,
              })
            }}
          >
            <p className="text-muted">
              একই অ্যাকাউন্টে লগইন করলে যেকোনো ডিভাইস থেকে পড়া চালিয়ে যেতে পারবে। লগইনের আগে যা পড়েছ, তার হিসাব আলাদা থাকবে।
            </p>
            <input
              required
              type="email"
              name="email"
              placeholder="ইমেইল"
              className="rounded-lg border border-line p-3"
            />
            {authMode === 'signup' && (
              <AvatarPicker name="avatar" value={signupAvatar} onChange={setSignupAvatar} />
            )}
            <input
              required
              type="password"
              minLength={8}
              maxLength={128}
              name="password"
              className="rounded-lg border border-line p-3"
              placeholder="পাসওয়ার্ড (অন্তত ৮ অক্ষর)"
            />
            <button className="primary" disabled={busy}>
              {authMode === 'signup' ? 'অ্যাকাউন্ট খোলো' : 'লগইন করো'}
            </button>
            <button
              className="font-semibold text-brand"
              type="button"
              onClick={() => {
                setError('')
                setNotice('')
                setAuthMode(authMode === 'signup' ? 'login' : 'signup')
              }}
            >
              {authMode === 'signup' ? 'আগেই অ্যাকাউন্ট খুলেছ? লগইন করো' : 'নতুন শিক্ষার্থী? অ্যাকাউন্ট খোলো'}
            </button>
            {authMode === 'login' && (
              <>
                <button className="font-semibold text-brand" type="button"
                  onClick={() => { setError(''); setNotice(''); setAuthMode('forgot') }}>
                  পাসওয়ার্ড ভুলে গেছ?
                </button>
                {emailResetAvailable && (
                  <button className="text-sm font-medium text-muted" type="button" disabled={busy}
                    onClick={(e) => {
                      const emailInput = e.currentTarget.closest('form')?.querySelector<HTMLInputElement>('input[name=email]')
                      if (emailInput?.value) void account({ action: 'resend-verification', email: emailInput.value })
                      else setError('আগে উপরে তোমার ইমেইল লেখো।')
                    }}>
                    ইমেইল যাচাইয়ের লিংক আবার পাঠাও
                  </button>
                )}
                {(supportContact || emailResetAvailable === false) && (
                  <SupportContact contact={supportContact}>
                    <p>
                      {emailResetAvailable === false
                        ? 'ইমেইল দিয়ে পাসওয়ার্ড বদলানো এখনো চালু হয়নি। পাসওয়ার্ড ভুলে গেলে সাপোর্টে যোগাযোগ করো।'
                        : 'লগইন বা অ্যাকাউন্ট নিয়ে সমস্যা হলে সাপোর্টে যোগাযোগ করো।'}
                    </p>
                  </SupportContact>
                )}
              </>
            )}
            <a className="text-center text-sm font-medium text-muted hover:text-brand" href="/privacy">
              গোপনীয়তা নীতি
            </a>
          </form>
        )}
        {error && <p className="mt-4 text-red-700">{error}</p>}
      </dialog>
      <dialog
        ref={adminDialog}
        className="panel fixed inset-0 m-auto w-[92%] max-w-sm p-7 text-ink backdrop:bg-[#0c2925]/50 backdrop:backdrop-blur-xs"
      >
        <button
          className="float-right grid size-10 place-items-center rounded-full bg-paper hover:text-brand"
          aria-label="বন্ধ করো"
          onClick={() => adminDialog.current?.close()}
        >
          <X />
        </button>
        <Emblem />
        <h2 className="heading mt-5 mb-4">{adminNeedsSetup ? 'অ্যাডমিন সেটআপ' : 'অ্যাডমিন লগইন'}</h2>
        {adminNotice && <p role="status" className="mb-4 rounded-xl bg-brand/5 p-3 font-medium text-brand">{adminNotice}</p>}
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            const fields = Object.fromEntries(new FormData(e.currentTarget))
            void (adminNeedsSetup ? adminSetup(fields) : adminLogin(fields))
          }}
        >
          <p className="text-muted">
            {adminNeedsSetup
              ? 'প্রথম অ্যাডমিন অ্যাকাউন্ট তৈরি করো। এই সেটআপ একবারই কাজ করবে; নিজের ইমেইল ও শক্ত পাসওয়ার্ড দাও।'
              : 'এটি শুধু অ্যাডমিনের জন্য আলাদা লগইন। শিক্ষার্থীর অ্যাকাউন্ট দিয়ে এখানে লগইন হবে না।'}
          </p>
          <input
            required
            type="email"
            name="email"
            placeholder="অ্যাডমিন ইমেইল"
            className="rounded-lg border border-line p-3"
          />
          <input
            required
            type="password"
            minLength={adminNeedsSetup ? 12 : 8}
            maxLength={128}
            name="password"
            className="rounded-lg border border-line p-3"
            placeholder={adminNeedsSetup ? 'শক্ত পাসওয়ার্ড (অন্তত ১২ অক্ষর)' : 'অ্যাডমিন পাসওয়ার্ড'}
          />
          {adminNeedsSetup && adminTokenRequired && (
            <input
              required
              type="password"
              name="setupToken"
              autoComplete="off"
              className="rounded-lg border border-line p-3"
              placeholder="সেটআপ টোকেন"
            />
          )}
          {!adminNeedsSetup && adminTotpNeeded && (
            <input
              required
              name="totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={20}
              className="rounded-lg border border-line p-3"
              placeholder="2FA কোড (৬ সংখ্যা) বা রিকভারি কোড"
            />
          )}
          <button className="primary" disabled={busy || adminNeedsSetup === undefined}>
            {adminNeedsSetup ? 'অ্যাডমিন অ্যাকাউন্ট তৈরি করো' : 'অ্যাডমিন লগইন করো'}
          </button>
        </form>
        {adminError && <p className="mt-4 text-red-700">{adminError}</p>}
      </dialog>
    </div>
  )
}
