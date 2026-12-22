'use client'

import { useEffect, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, RefreshCw, ShieldCheck, X } from 'lucide-react'
import type { Payment, Review } from './membership-types'
import { field, methods, requestPayment } from './Membership'
import { bn } from './study'

const labels = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected', expired: 'Expired', cancelled: 'Cancelled' }
const time = (value: string) => new Date(value).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka' })

function Submission({ item, busy, save }: { item: Payment; busy: boolean; save: (input: object) => void }) {
  const [verified, setVerified] = useState(false)
  const review = (decision: 'approved' | 'rejected') => {
    if (window.confirm(`TrxID: ${item.trx} — এই পেমেন্ট ${decision === 'approved' ? 'অনুমোদন' : 'বাতিল'} করবেন? পরে এই সিদ্ধান্ত বদলানো যাবে না।`))
      save({ action: 'review', decision, verified, id: item.id })
  }
  return (
    <article className="panel p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 break-all"><h3 className="text-xl font-bold">{item.name}</h3><p className="text-muted">{item.email}</p></div>
        <span className={`rounded-full px-3 py-1 font-semibold ${item.status === 'pending' ? 'bg-amber-400/20' : item.status === 'approved' ? 'bg-brand/10 text-brand' : 'bg-red-500/10 text-red-700'}`}>
          {labels[item.status]}
        </span>
      </header>
      <dl className="my-4 grid grid-cols-2 gap-4 rounded-xl bg-paper p-4 sm:grid-cols-4">
        {[
          ['প্রেরক', item.sender], ['প্রাপক', item.number], ['TrxID', item.trx], [methods[item.method], `৳${bn(item.amount)}`],
        ].map(([label, value]) => <div key={label}>
          <dt className="text-sm text-muted">{label}</dt><dd className="break-all font-semibold">{value}</dd>
        </div>)}
      </dl>
      <p className="text-sm text-muted">জমা: {time(item.submitted)}</p>
      {item.status === 'pending' ? (
        <>
          <label className="my-4 flex items-start gap-2">
            <input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} className="mt-1 size-4 shrink-0 accent-brand" />
            bKash History-তে প্রেরক ও প্রাপকের নম্বর, পেমেন্টের ধরন, টাকার পরিমাণ এবং TrxID মিলিয়ে দেখেছি। পুরো টাকা পেয়েছি।
          </label>
          <div className="flex flex-wrap gap-4">
            <button className="primary" disabled={busy || !verified} onClick={() => review('approved')}><Check size={18} /> Approve</button>
            <button className="flex items-center gap-2 rounded-xl border border-line px-4 text-red-700" disabled={busy} onClick={() => review('rejected')}><X size={18} /> Reject</button>
          </div>
        </>
      ) : <p className="mt-2 break-all text-muted">সিদ্ধান্ত: {item.reviewer} · {item.reviewed && time(item.reviewed)}</p>}
    </article>
  )
}

export default function PaymentReview() {
  const [data, setData] = useState<Review>()
  const [page, setPage] = useState(0)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  async function load(next: number, input?: object) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (input) {
        await requestPayment(input)
        setMessage('পরিবর্তন সেভ হয়েছে।')
      }
      setData(await requestPayment<Review>({ action: 'list', page: next }))
      setPage(next)
    } catch (e) {
      setError((e as Error).message)
      setData(undefined)
    } finally { setBusy(false) }
  }
  useEffect(() => { void load(0) }, [])
  return (
    <section className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="heading"><ShieldCheck className="text-brand" />Payment Review</h1>
        <button className="flex items-center gap-2 font-semibold text-brand" disabled={busy} onClick={() => load(page)}>
          <RefreshCw size={16} /> Refresh
        </button>
      </div>
      {message && <p className="mb-4 text-brand" role="status">{message}</p>}
      {error && <div className="panel p-6" role="alert">
        <p>{error}</p>
        <a className="mt-4 inline-block font-semibold text-brand underline" href="#admin">Admin Panel</a>
      </div>}
      {busy && <p role="status">পেমেন্টের তথ্য লোড হচ্ছে…</p>}
      {data && <div className="grid items-start gap-6 lg:grid-cols-[18rem_1fr]">
        <form className="panel grid gap-5 p-5" key={data.number + data.method + (data.supportContact ?? '')}
          onSubmit={e => {
            e.preventDefault()
            const config = { ...Object.fromEntries(new FormData(e.currentTarget)), price: Number(new FormData(e.currentTarget).get('price')) }
            if (window.confirm('সবার জন্য এই bKash সেটিংস সেভ করবেন?')) void load(page, { action: 'configure', ...config })
          }}>
          <h2 className="text-xl font-bold">bKash Settings</h2>
          <label>প্রাপকের bKash নম্বর
            <input className={field} name="number" maxLength={11} inputMode="numeric" defaultValue={data.number} placeholder="01XXXXXXXXX" />
          </label>
          <label>Payment Method
            <select name="method" className={field} defaultValue={data.method}>
              {Object.entries(methods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>Lifetime Access-এর দাম (টাকা)
            <input className={field} name="price" type="number" min={1} max={100000} required defaultValue={data.price ?? 90} />
          </label>
          <label>সাপোর্ট যোগাযোগ
            <input className={field} name="supportContact" maxLength={254}
              defaultValue={data.supportContact ?? ''}
              placeholder="ইমেইল, মোবাইল নম্বর বা WhatsApp লিংক" />
          </label>
          <p className="text-sm text-muted">
            সাপোর্ট যোগাযোগ শিক্ষার্থীদের লগইন, পাসওয়ার্ড ভুলে গেলে, ফুটার, গোপনীয়তা
            ও পেমেন্ট সহায়তায় দেখাবে। ইমেইল, 01…/+8801… নম্বর অথবা
            https://wa.me/… লিংক দিন; খালি রাখলে মুছে যাবে।
          </p>
          <p className="text-sm text-muted">এই নম্বরের জন্য bKash যে পদ্ধতি অনুমোদন করেছে, সেটি বেছে নিন। নতুন পেমেন্ট বন্ধ করতে নম্বর খালি রেখে সেভ করুন।</p>
          <button className="primary" disabled={busy}>Save Changes</button>
        </form>
        <div className="grid min-w-0 gap-4">
          <h2 className="text-xl font-bold">সব আবেদন · পৃষ্ঠা {bn(page + 1)}</h2>
          {!data.payments.length && <p className="panel p-7 text-muted">কোনো আবেদন পাওয়া যায়নি।</p>}
          {data.payments.map(item => <Submission item={item} key={item.id} busy={busy} save={input => load(page, input)} />)}
          {(page > 0 || data.more) && <div className="flex justify-between font-semibold text-brand">
            <button className="flex" disabled={busy || !page} onClick={() => load(page - 1)}><ChevronLeft />আগের পৃষ্ঠা</button>
            <button className="flex" disabled={busy || !data.more} onClick={() => load(page + 1)}>পরের পৃষ্ঠা<ChevronRight /></button>
          </div>}
        </div>
      </div>}
    </section>
  )
}
