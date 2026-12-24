# Smart HSC (local workable version)

Next.js + React + Tailwind CSS app with an async SQL backend
(`src/lib/db.ts`): Turso/libSQL over HTTPS when
`TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` are set (Vercel production),
local `node:sqlite` file otherwise. All DB calls are async; atomic
multi-writes use `batch()`, never BEGIN/COMMIT execute() calls. Bangla-first UI in Hind Siliguri
(letter-spacing -0.02em). Student accounts, per-account progress,
chapter-wise Smart Flash Card deck (highlighted button on each chapter page, not book page; unlimited admin cards, samples only নমুনা), manual bKash Lifetime Access with admin
payment review, role-protected admin panel (books/chapters/flashcards/
users/payments/settings/audit log).

History: originally a Figma Make export (Payload CMS + Supabase
function). That surface was removed entirely on 2026-12-16 in a
security pass — do not re-add Payload/Supabase or custom-script
injection. The only backend is `src/lib/workable.ts` + route
handlers under `src/app/(frontend)/`.

Rules:
- Design is liked and settled: hero-first home with all batch books
  and the big যেখানে থেমেছিলে card, image-free typographic covers,
  just colour with 16 colour variations and no geometric patterns
  (patterns removed 2026-12-22 at Tanvir's request), Progress/Membership nav. Small changes
  one at a time; do not re-apply the rejected "Top 5 UX" redesign.
- Never invent official textbook names, chapter lists, board
  questions, or PDF links. Sample content stays clearly marked
  নমুনা; Tanvir adds real books/cards himself via admin.
- Paid material URLs and paid flashcard text must never be
  sent to non-members; draft chapters of real books stay admin-only
  (নমুনা sample books are the documented demo exception).
- Local DB lives outside the project (`../data/smart-hsc.db` or
  `SMART_HSC_DB_PATH`); production DB is Turso via env vars. Never
  commit/zip the DB file or real secrets (`.env*` gitignored except
  `.env.example`).
  First-admin setup (`/setup`) disables itself once an admin
  exists; `SETUP_TOKEN` gates it when set.
- Verify with `tsc --noEmit`, a throwaway-DB e2e run, and
  `next build` before calling work done. Docs: `../WORKABLE.md`,
  `../LOCAL-HOSTING.md`.

- MCQ practice was removed 2026-12-22 at Tanvir's request ("just flash card is enough"); mcq_questions/mcq_results tables and rows stay dormant for reversibility — do not serve them via UI/API or re-add MCQ without his explicit request.
- Chapter PDFs live in private Cloudflare R2 (2026-12-24): admin presigned direct upload, student PDF.js viewer + download via 10-minute presigned URLs after entitlement check; legacy external material_url still works. R2 keys/secrets only in env (R2_*), never in repo/catalog. Setup/CORS in ../WORKABLE.md "Cloudflare R2 PDF".
