# Smart HSC

Bangla-first learning platform for HSC 2027/2028 Humanities students:
book library by category, chapter milestone journey, manual progress
(25/50/75/100%), student accounts, and a one-time bKash Lifetime Access
flow with manual admin payment review.

## Workable version + Vercel deploy (2026-12-22)

Genuinely workable, not just a demo: signup/login/logout with
server-side sessions, per-user batch and progress, an admin panel
(books/chapters, users, payment review, bKash settings), and the
manual bKash subscription flow.

Database (`src/lib/db.ts`, one async SQL layer):
- **Production (Vercel):** set `TURSO_DATABASE_URL` +
  `TURSO_AUTH_TOKEN` (Turso/libSQL) — all data lives in Turso over
  HTTPS and survives deploys. `DATABASE_URL`/`DATABASE_AUTH_TOKEN`
  work as aliases.
- **Local dev:** no Turso env = Node's built-in `node:sqlite` file
  (`../data/smart-hsc.db`, override `SMART_HSC_DB_PATH`).

Deploy: private GitHub repo `smart-hsc` → Vercel (framework preset
Next.js, root directory = this folder). Set env vars from
`.env.example` in Vercel, including a long random `SETUP_TOKEN`
before first deploy, `SMART_HSC_TRUST_PROXY=1`,
`SMART_HSC_FORCE_HTTPS=1`, `NEXT_PUBLIC_SITE_URL`/`APP_BASE_URL` =
the deployed origin. Immediately after first deploy, create the
admin account via setup (token required), then set the real bKash
number in Payment Review. Schema + নমুনা seed are created
automatically on first request.

- Database: `../data/smart-hsc.db` by default (outside this folder and
  outside any zip; override with `SMART_HSC_DB_PATH`). It is seeded
  with 6 clearly marked নমুনা sample books — not official textbooks,
  no PDF/material links — and contains no admin or test accounts.
- First run: open Admin Panel and create the first admin account with
  your own email/password. Setup disables itself once an admin exists.
  There is no default admin password.
- Payments stay closed until the admin sets a real bKash recipient
  number/method/price (default ৳90) in Payment Review settings.
  Approval is manual after matching bKash History; there is no
  automatic payment verification.
- Support contact + password help: the admin sets one public contact
  (email, phone, or WhatsApp link) in Admin Panel → ব্যবহারকারী ও
  নিরাপত্তা (also editable in Payment Review settings); it shows as a
  clickable WhatsApp link (WhatsApp only, no call option) in login, forgot-password,
  footer, privacy, and payment help. Email password-reset only goes
  live when SMTP env *and* `APP_BASE_URL` are configured — until then
  the site honestly says no email was sent and routes students to
  the support contact and the admin's manual temporary-password
  reset. Tanvir's authorized WhatsApp support number (01925450289,
  https://wa.me/8801925450289) is seeded/set; the admin can change
  or clear it in the panel.
- Paid chapter material/PDF URLs are never sent to users without
  Lifetime Access; free published chapter URLs are public.
- Smart Flash Card: a highlighted "Smart Flash Card" button on each
  chapter page opens a one-card-at-a-time sliding deck (tap to flip, slide
  right = জানি, slide left = আবার দেখতে হবে). Free-chapter cards are open to all; paid-chapter cards
  are Lifetime/admin only, enforced server-side. Logged-in students
  save জানি/আবার per card. The admin manages cards per book chapter
  in Admin Panel → ফ্ল্যাশকার্ড tab (single form or bulk paste:
  সামনে:/পেছনে:/ব্যাখ্যা: blocks). 9 generic নমুনা demo cards are
  seeded once on নমুনা বই ১ for testing.
- MCQ practice was removed 2026-12-22 at Tanvir's request ("just flash
  card is enough"); its tables/rows remain dormant, no UI/API serves them.

Requires Node.js (see `engines` in `package.json`) and pnpm.

```bash
pnpm install
pnpm dev   # http://127.0.0.1:3000 (localhost only)
pnpm build && pnpm start   # production; put HTTPS in front for launch
```

Localhost is not a public/student-accessible link. Public launch needs
hosted deployment with HTTPS and a hosted database/auth decision
(Firebase or another provider) — see WORKABLE.md.

## Notes

- Book covers are typographic and generated from book data (colour,
  monogram, badges, progress) — no cover image and no geometric
  patterns (removed 2026-12-22); the admin picks one of 16 colour
  variations or অটো (by subject, default). The only artwork in `public/`
  is Tanvir's real campus hero (supplied in `code.zip` on 2026-12-16).
- Security (2026-12-16): the original Figma Make export's Payload CMS
  admin/API and Supabase function were removed entirely — no Payload,
  Supabase, or hard-coded keys remain in this tree. Security headers/
  CSP, layered login rate limiting, draft-chapter hiding, payment
  expiry/cancel, scrypt N=131072, admin audit log + student password
  reset, and an optional `SETUP_TOKEN` gate on first-admin setup are
  in place. **Create the admin account before exposing the site
  anywhere.** See `.env.example` and WORKABLE.md for the full list
  admin TOTP 2FA (opt-in), email verification/password reset via
  SMTP env + `APP_BASE_URL` (enforcement off by default until both
  are configured; SMTP-off forgot-password is honest and routes to
  the admin-set support contact / manual reset, generic
  anti-enumeration replies either way), student data export +
  account deletion, Bangla privacy page (`/privacy`), and signed
  short-lived material links (raw URLs never in catalog HTML; the
  final external URL is still copyable after redirect). Remaining
  launch items need Tanvir: SMTP account, domain/HTTPS host, old
  Supabase project shutdown. (Support contact is set: WhatsApp
  01925450289.)
- Keep this repository private: it contains payment-review logic.
  Never commit the database file or real secrets.
- Chapter PDFs (2026-12-24): admin uploads PDFs to a private
  Cloudflare R2 bucket (presigned direct browser->R2 upload, 50 MB,
  PDF verified server-side); entitled students read in a mobile
  PDF.js viewer (`/pdf-viewer`, lazy-loaded) with a ডাউনলোড button,
  via 10-minute presigned URLs streamed from R2 (range requests, no
  Vercel proxying). Legacy external material links keep working.
  Needs `R2_ACCOUNT_ID`/`R2_ACCESS_KEY_ID`/`R2_SECRET_ACCESS_KEY`/
  `R2_BUCKET` env + bucket CORS — exact setup in WORKABLE.md
  "Cloudflare R2 PDF". Without env, upload UI says storage is not
  configured and links keep working.
