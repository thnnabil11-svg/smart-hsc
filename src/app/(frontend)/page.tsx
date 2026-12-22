import Dashboard from './Dashboard'
import { catalog } from '@/lib/workable'
import type { Textbook } from './study'

export const dynamic = 'force-dynamic'

// Catalog comes from the database (Turso in production, local SQLite in dev) (seeded with clearly marked
// নমুনা sample books). Paid chapter material URLs are never included
// here; lifetime members fetch them via POST /membership status.
export default async function HomePage() {
  return <Dashboard catalog={await catalog() as unknown as Textbook[]} />
}
