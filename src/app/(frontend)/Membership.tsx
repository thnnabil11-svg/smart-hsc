'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, BadgeCheck, Check, Clock3, Copy, Crown, ExternalLink, LockKeyhole, RefreshCw, ShieldCheck } from 'lucide-react'
import type { Membership, Method } from './membership-types'
import { Desk } from './Artwork'
import SupportContact from './SupportContact'

export const methods: Record<Method, string> = { payment: 'Payment', send: 'Send Money' }
const bn = (n: number | string) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[+d])
export const field = 'mt-1.5 w-full rounded-xl border border-line bg-surface px-4 py-3 text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15'
export async function requestPayment<T>(input: object): Promise<T> {
  const response = await fetch('/membership', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  }).catch(() => null)
  const data = await response?.json().catch(() => null)
  if (!response?.ok || !data) throw new Error(data?.error || 'সংযোগে সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করো। টাকা পাঠিয়ে থাকলে আর পাঠিও না।')
  return data
}

function useMembership(email: string, book?: string, chapter?: string) {
  const [info, setInfo] = useState<Membership>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(Boolean(email))
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!email) return
    let current = true
    setBusy(true)
    setError('')
    setInfo(undefined)
    requestPayment<Membership>({ action: 'status', book, chapter })
      .then(data => { if (current) setInfo(data) })
      .catch(e => { if (current) setError(e.message) })
      .finally(() => { if (current) setBusy(false) })
    return () => { current = false }
  }, [email, book, chapter, version])
  async function submit(form: FormData) {
    if (busy || !info?.number) return
    setBusy(true)
    setError('')
    try {
      setInfo(await requestPayment<Membership>({
        ...Object.fromEntries(form), action: 'submit', amount: info.price ?? 90, number: info.number, method: info.method,
      }))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function cancel() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      setInfo(await requestPayment<Membership>({ action: 'cancel' }))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return { info, busy, error, submit, cancel, refresh: () => setVersion(v => v + 1) }
}

function Refresh({ click }: { click: () => void }) {
  return <button onClick={click} className="mt-4 flex items-center gap-2 font-semibold text-brand hover:underline">
    <RefreshCw size={16} /> Refresh
  </button>
}

export function Material({ email, book, chapter, isFree, hasMaterial, hasPdf }: {
  email: string; book: string; chapter: string; isFree?: boolean
  hasMaterial?: boolean; hasPdf?: boolean
}) {
  const { info, error, busy, refresh } = useMembership(email, book, chapter)
  // Free published chapter: uploaded PDF opens in the in-app viewer
  // (mobile PDF.js + download); legacy link via /material redirect.
  if (isFree && !hasMaterial) return <p>অধ্যায়টি এখন খোলা যাচ্ছে না।</p>
  if (isFree) return (
    <a className="primary"
      href={hasPdf
        ? `/pdf-viewer?book=${encodeURIComponent(book)}&chapter=${encodeURIComponent(chapter)}`
        : `/material?book=${encodeURIComponent(book)}&chapter=${encodeURIComponent(chapter)}`}
      target="_blank" rel="noopener noreferrer">
      {hasPdf ? 'PDF পড়ো' : 'ফ্রিতে পড়ো'} <ExternalLink size={18} />
    </a>
  )
  if (busy) return <p role="status">অ্যাক্সেস চেক করা হচ্ছে…</p>
  if (error) return <div role="alert">{error}<Refresh click={refresh} /></div>
  if (info?.status === 'approved') return info.openPath ? (
    <>
      <p className="mb-4 text-muted">
        {hasPdf
          ? 'PDFটি নতুন ট্যাবে খুলবে — ওখান থেকে ডাউনলোডও করতে পারবে। পড়া শেষে এখানে ফিরে এসে Progress আপডেট করো।'
          : 'অধ্যায়টি নতুন ট্যাবে খুলবে। পড়া শেষে এখানে ফিরে এসে Progress আপডেট করো।'}
      </p>
      <a className="primary" href={info.openPath} target="_blank" rel="noopener noreferrer">
        {hasPdf ? 'PDF পড়ো' : 'অধ্যায়টি পড়ো'} <ExternalLink size={17} />
      </a>
    </>
  ) : <p>অধ্যায়টি এখন খোলা যাচ্ছে না।</p>
  return (
    <div className="rounded-xl bg-brand/5 p-5">
      <p className="flex items-center gap-2 font-semibold"><LockKeyhole size={18} className="text-brand" />
        {info?.status === 'pending' ? 'পেমেন্ট যাচাই চলছে' : 'এই অধ্যায়টি পড়তে Lifetime Access লাগবে।'}
      </p>
      <a className="mt-3 inline-flex items-center gap-2 font-semibold text-brand" href="#membership">
        {info?.status === 'pending' ? 'Payment Status' : `Lifetime Access · ৳${bn(info?.price ?? 90)}`} <ArrowRight size={17} />
      </a>
      {info?.supportContact && (
        <div className="mt-4">
          <SupportContact contact={info.supportContact}>
            <p>পেমেন্ট বা অ্যাক্সেস নিয়ে সমস্যা হলে সাপোর্টে যোগাযোগ করো। আবার টাকা পাঠিও না।</p>
          </SupportContact>
        </div>
      )}
    </div>
  )
}

function PaymentForm({ info, busy, submit }: {
  info: Membership; busy: boolean; submit: (form: FormData) => void
}) {
  const [copy, setCopy] = useState('কপি করো')
  return (
    <>
      <h2 className="heading">bKash পেমেন্ট</h2>
      <div className="mt-4 rounded-xl bg-[#fff1f6] p-5 text-[#90134a] dark:bg-[#451c31] dark:text-pink-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="select-all font-sans text-2xl tracking-wide">{info.number}</strong>
          <button className="flex items-center gap-1.5 rounded-lg bg-white/60 px-3 py-2 font-semibold dark:bg-white/10"
            onClick={async () => {
              try { await navigator.clipboard.writeText(info.number); setCopy('কপি হয়েছে') }
              catch { setCopy('নম্বরটি বেছে কপি করো') }
            }}><Copy size={15} />{copy}</button>
        </div>
        <p className="mt-3">bKash অ্যাপে <b>“{methods[info.method]}”</b> বেছে নাও। তারপর এই নম্বরে ঠিক <b>৳{bn(info.price ?? 90)}</b> পাঠাও।</p>
      </div>
      <form className="mt-6 grid gap-4" onSubmit={e => { e.preventDefault(); submit(new FormData(e.currentTarget)) }}>
        <h3 className="text-xl font-bold">লেনদেনের তথ্য দাও</h3>
        <label className="font-medium">তোমার নাম
          <input className={field} name="name" required minLength={2} maxLength={80} autoComplete="name" placeholder="পুরো নাম" />
        </label>
        <label className="font-medium">যে bKash নম্বর থেকে টাকা পাঠিয়েছ
          <input className={field} name="sender" required maxLength={11} inputMode="numeric" placeholder="01XXXXXXXXX" />
        </label>
        <label className="font-medium">Transaction ID (TrxID)
          <input className={field} name="trx" required maxLength={10} autoComplete="off" placeholder="bKash SMS থেকে ১০ অক্ষরের TrxID" />
        </label>
        <div className="flex justify-between border-t border-line pt-4 font-semibold">Lifetime Access <b>৳{bn(info.price ?? 90)}</b></div>
        <button className="primary" disabled={busy}>{busy ? 'জমা হচ্ছে…' : 'যাচাইয়ের জন্য জমা দাও'} <ArrowRight size={18} /></button>
        <p className="text-sm text-muted">কাউকে PIN বা OTP দেবে না। একবার টাকা পাঠালে আর পাঠিও না।</p>
      </form>
    </>
  )
}

export default function MembershipView({ email, login, supportContact }: {
  email: string; login: () => void; supportContact?: string
}) {
  const { info, error, refresh, busy, submit, cancel } = useMembership(email)
  const support = info?.supportContact ?? supportContact
  const active = info?.status === 'approved'
  const pending = info?.status === 'pending'
  return (
    <section className="mx-auto grid max-w-5xl items-start gap-6 md:grid-cols-[.9fr_1.1fr] lg:gap-12">
      <div>
        <div className="relative isolate overflow-hidden rounded-3xl bg-[#094d43] p-6 text-white sm:p-8">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_bottom_right,#147961,transparent_80%)]"><Desk /></div>
          <span className="inline-flex items-center gap-2 rounded-full bg-[#ffe2a7] px-3 py-1.5 font-semibold text-[#4b3619]">
            <Crown size={18} /> {active ? 'Active' : 'One-time payment'}
          </span>
          <h1 className="mt-6 text-3xl font-bold sm:text-4xl">Lifetime Access</h1>
          <p className="mt-4 text-5xl font-bold text-[#ffe2a7]">৳{bn(info?.price ?? 90)}</p>
          <p className="mt-2 mb-5 max-w-[55%] text-emerald-50">একবারই দিতে হবে</p>
        </div>
        <ul className="mt-6 grid gap-3 px-1 font-medium sm:text-lg">
          {['HSC ২০২৭ ও ২০২৮ ব্যাচের জন্য', 'মানবিক বিভাগের সব প্রকাশিত অধ্যায় পড়তে পারবে', 'একই অ্যাকাউন্টে যেকোনো ডিভাইস থেকে পড়তে পারবে'].map(line =>
            <li key={line} className="flex items-start gap-3"><Check size={19} className="mt-0.5 shrink-0 text-brand" />{line}</li>)}
        </ul>
        <p className="mt-6 flex gap-3 border-t border-line pt-5 text-muted">
          <ShieldCheck size={22} className="shrink-0 text-brand" />
          অ্যাডমিন bKash-এ পেমেন্ট মিলিয়ে অনুমোদন দিলেই অ্যাক্সেস পাবে।
        </p>
      </div>
      <div className="panel p-6 sm:p-8" aria-live="polite">
        {email && <p className="mb-5 break-all border-b border-line pb-4 text-muted">{email}</p>}
        {!email ? (
          <>
            <h2 className="heading">সব অধ্যায় পড়তে চাও?</h2>
            <p className="my-4 text-muted">যে অ্যাকাউন্টে Lifetime Access নিতে চাও, সেটি দিয়ে লগইন করো। নতুন হলে এখানেই অ্যাকাউন্ট খুলতে পারবে।</p>
            <button className="primary" onClick={login}>লগইন করো <ArrowRight size={18} /></button>
          </>
        ) : busy && !info ? <p>অ্যাক্সেস চেক করা হচ্ছে…</p> : active || pending ? (
          <>
            {active ? <BadgeCheck size={42} className="mb-4 text-brand" /> : <Clock3 size={42} className="mb-4 text-amber-600" />}
            <h2 className="heading">{active ? 'এখন সব অধ্যায় পড়তে পারবে' : 'পেমেন্ট যাচাই চলছে'}</h2>
            <p className="mt-3 text-muted">৳{bn(info?.price ?? 90)} · TrxID: {info?.trx}</p>
            {active ? <a href="#books" className="primary mt-6">পড়াশোনা শুরু করো <ArrowRight size={18} /></a> :
              <><p className="mt-4">তোমার তথ্য পেয়েছি। অ্যাডমিন অনুমোদন দিলে এখানেই আপডেট দেখতে পাবে। আবার টাকা পাঠিও না। আবেদনটি ৪৮ ঘণ্টা পর্যন্ত যাচাইয়ের অপেক্ষায় থাকবে; ভুল তথ্য দিয়ে থাকলে বাতিল করে আবার জমা দিতে পারো।</p>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <button className="font-semibold text-red-700 hover:underline" disabled={busy}
                  onClick={() => { if (confirm('পেমেন্ট আবেদনটি বাতিল করবে? টাকা পাঠিয়ে থাকলে আবার পাঠিও না — একই TrxID দিয়ে আবার জমা দিতে পারবে।')) void cancel() }}>
                  আবেদন বাতিল করো
                </button>
                <Refresh click={refresh} />
              </div></>}
          </>
        ) : info && (
          <>
            {info.status === 'rejected' && <p className="mb-5 rounded-xl bg-amber-500/10 p-4">
              পেমেন্ট অনুমোদন করা হয়নি (TrxID: {info.trx})। আবার টাকা পাঠিও না। আগের লেনদেনের নম্বর ও TrxID মিলিয়ে আবার জমা দাও।
            </p>}
            {(info.status === 'expired' || info.status === 'cancelled') && <p className="mb-5 rounded-xl bg-amber-500/10 p-4">
              আগের আবেদনটি {info.status === 'expired' ? '৪৮ ঘণ্টা পেরিয়ে যাওয়ায় মেয়াদ শেষ হয়েছে' : 'বাতিল করা হয়েছে'} (TrxID: {info.trx})। টাকা পাঠিয়ে থাকলে আবার পাঠিও না — একই TrxID দিয়ে আবার জমা দাও।
            </p>}
            {info.number ? <PaymentForm {...{ info, busy, submit }} /> :
              <><h2 className="heading">পেমেন্ট আপাতত বন্ধ</h2><p className="mt-2">পেমেন্ট চালু হলে এখানে bKash নম্বর দেখতে পাবে। এখন টাকা পাঠিও না।</p><Refresh click={refresh} /></>}
          </>
        )}
        {error && <div className="mt-4" role="alert"><p className="text-red-700">{error}</p><Refresh click={refresh} /></div>}
        {support && (
          <div className="mt-6 border-t border-line pt-5">
            <SupportContact contact={support}>
              <p>
                পেমেন্ট, TrxID বা Lifetime Access নিয়ে সমস্যা হলে সাপোর্টে যোগাযোগ করো।
                টাকা পাঠিয়ে থাকলে আবার পাঠিও না; তোমার অ্যাকাউন্টের ইমেইল ও TrxID জানাও।
                কাউকে PIN বা OTP দেবে না।
              </p>
            </SupportContact>
          </div>
        )}
      </div>
    </section>
  )
}
