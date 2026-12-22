import type { Metadata } from 'next'
import { supportContact } from '@/lib/workable'
import SupportContact from '../SupportContact'

export const metadata: Metadata = {
  title: 'গোপনীয়তা নীতি | Smart HSC',
  robots: { follow: false, index: false },
}

// Support contact is admin-managed in the DB; always render current.
export const dynamic = 'force-dynamic'

// Bangla privacy notice. Keep this honest and in sync with what the
// code actually stores (see WORKABLE.md). No invented company details.
export default async function PrivacyPage() {
  return (
    <main className="wrap py-10 sm:py-14">
      <div className="panel mx-auto max-w-3xl p-6 sm:p-10">
        <h1 className="heading">গোপনীয়তা নীতি</h1>
        <p className="mt-3 text-muted">
          Smart HSC শিক্ষার্থীদের পড়ার হিসাব রাখতে যতটুকু তথ্য দরকার, শুধু ততটুকুই রাখে।
          এই পেজে সহজ ভাষায় বলা হয়েছে কোন তথ্য রাখা হয়, কেন রাখা হয়, আর তুমি কীভাবে
          তা দেখতে বা মুছে ফেলতে পারো।
        </p>

        <h2 className="mt-8 text-xl font-bold">কোন তথ্য রাখা হয়</h2>
        <ul className="mt-3 list-disc space-y-2 pl-6">
          <li>তোমার ইমেইল ঠিকানা ও ব্যাচ (HSC ২০২৭/২০২৮)।</li>
          <li>পাসওয়ার্ডের হ্যাশ — আসল পাসওয়ার্ড কখনোই সংরক্ষণ করা হয় না, অ্যাডমিনও দেখতে পারে না।</li>
          <li>কোন অধ্যায় কতটুকু পড়েছ (২৫/৫০/৭৫/১০০%) এবং ফ্ল্যাশকার্ডে কোন কার্ড জানো / আবার দেখতে হবে সেই হিসাব।</li>
          <li>
            Lifetime Access কিনলে: তোমার নাম, যে বিকাশ নম্বর থেকে টাকা পাঠিয়েছ, TrxID ও
            পরিমাণ — শুধু পেমেন্ট যাচাইয়ের জন্য। বিকাশ PIN বা OTP কখনো চাওয়া হয় না।
          </li>
        </ul>

        <h2 className="mt-8 text-xl font-bold">কেন রাখা হয়</h2>
        <p className="mt-3">
          লগইন করে যেকোনো ডিভাইস থেকে পড়া চালিয়ে যাওয়া, তোমার অগ্রগতি দেখানো, আর
          পেমেন্ট যাচাই করে Lifetime Access চালু করা — শুধু এই কাজগুলোর জন্য। তোমার তথ্য
          বিজ্ঞাপনের জন্য ব্যবহার বা অন্য কারো কাছে বিক্রি করা হয় না।
        </p>

        <h2 className="mt-8 text-xl font-bold">কে দেখতে পারে</h2>
        <p className="mt-3">
          তুমি নিজে, আর সাইটের অ্যাডমিন (পেমেন্ট যাচাই ও অ্যাকাউন্ট সহায়তার জন্য)।
          অন্য শিক্ষার্থীরা তোমার তথ্য দেখতে পারে না।
        </p>

        <h2 className="mt-8 text-xl font-bold">তোমার তথ্য দেখা ও মোছা</h2>
        <p className="mt-3">
          অ্যাকাউন্টে লগইন করে “আমার অ্যাকাউন্ট” থেকে তোমার সব তথ্য JSON ফাইলে ডাউনলোড
          করতে পারো, আর চাইলে অ্যাকাউন্ট মুছে ফেলতে পারো। অ্যাকাউন্ট মুছলে ইমেইল, পড়ার
          হিসাব ও ফ্ল্যাশকার্ডের হিসাব মুছে যাবে; হিসাবরক্ষণের জন্য পেমেন্টের শুধু পরিমাণ, TrxID ও
          অবস্থা নাম-নম্বর ছাড়া থেকে যাবে।
        </p>

        <h2 className="mt-8 text-xl font-bold">কুকি</h2>
        <p className="mt-3">
          লগইন মনে রাখতে একটি নিরাপদ সেশন কুকি ব্যবহার করা হয়। বিজ্ঞাপন বা ট্র্যাকিংয়ের
          কোনো কুকি নেই। ডার্ক মোড ও ব্যাচ পছন্দ তোমার ব্রাউজারেই থাকে।
        </p>

        <h2 className="mt-8 text-xl font-bold">যোগাযোগ</h2>
        <div className="mt-3">
          <SupportContact contact={await supportContact()}>
            <p>
              তথ্য, অ্যাকাউন্ট, পাসওয়ার্ড বা পেমেন্ট নিয়ে কোনো প্রশ্ন থাকলে
              সাপোর্টে যোগাযোগ করো। পাসওয়ার্ড ভুলে গেলে তোমার অ্যাকাউন্টের
              ইমেইল জানাও; কাউকে OTP বা বিকাশ PIN দেবে না।
            </p>
          </SupportContact>
        </div>

        <p className="mt-8">
          <a className="font-semibold text-brand hover:underline" href="/">
            ← হোমে ফিরে যাও
          </a>
        </p>
      </div>
    </main>
  )
}
