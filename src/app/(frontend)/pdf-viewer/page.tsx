import Link from 'next/link'
import { currentUser, getDb } from '@/lib/workable'
import { presignPdfRead, r2Config } from '@/lib/r2'
import PdfViewer from './PdfViewer'

// In-app PDF viewer (2026-12-24): server checks the same entitlement
// as chapter material (free published chapter for anyone, paid only
// Lifetime/admin), then mints 10-minute presigned R2 URLs — inline
// for the PDF.js viewer, attachment for ডাউনলোড. Bytes stream
// directly from R2 (range requests), never through this server.
export const dynamic = 'force-dynamic'

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <section className="panel mx-auto my-10 max-w-md p-8 text-center">
      <div className="mb-6">{children}</div>
      <Link href="/" className="primary">হোমে ফিরে যাও</Link>
    </section>
  )
}

export default async function PdfViewerPage({
  searchParams,
}: {
  searchParams: Promise<{ book?: string; chapter?: string }>
}) {
  const { book = '', chapter = '' } = await searchParams
  if (!book || !chapter || book.length > 100 || chapter.length > 100)
    return <Notice>অধ্যায়টি পাওয়া যায়নি।</Notice>
  const row = (await (await getDb()).execute(
    `SELECT c.title, c.chapter_name, c.is_free, c.status, c.pdf_key, c.pdf_name,
            b.title AS book_title
       FROM chapters c JOIN books b ON b.id=c.book_id
      WHERE c.book_id=? AND c.id=?`,
    [book, chapter],
  )).rows[0] as {
    title: string; chapter_name: string | null; is_free: number
    status: string; pdf_key: string | null; pdf_name: string | null
    book_title: string
  } | undefined
  if (!row || row.status !== 'published' || !row.pdf_key)
    return <Notice>অধ্যায়টি এখন খোলা যাচ্ছে না।</Notice>
  const user = await currentUser()
  const entitled = row.is_free === 1 || user?.lifetime === 1 || user?.role === 'admin'
  if (!entitled)
    return (
      <Notice>
        এই অধ্যায়টি পড়তে Lifetime Access লাগবে।
        {!user && ' আগে নিজের অ্যাকাউন্টে লগইন করো।'}
      </Notice>
    )
  const config = r2Config()
  if (!config)
    return <Notice>PDF স্টোরেজ এখনো সেটআপ করা হয়নি। একটু পরে আবার চেষ্টা করো।</Notice>
  const filename = row.pdf_name || `${row.title}.pdf`
  return (
    <PdfViewer
      title={`${row.book_title} — ${row.chapter_name || row.title}`}
      viewUrl={presignPdfRead(config, row.pdf_key, filename, false)}
      downloadUrl={presignPdfRead(config, row.pdf_key, filename, true)}
    />
  )
}
