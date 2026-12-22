import { timingSafeEqual } from 'node:crypto'
import {
  authRateLimited, BODY_TOO_LARGE, createSession, createUser, fail, getDb,
  hasAdmin, readJson, reply, sameOriginJson, userByEmail, validEmailPassword,
} from '@/lib/workable'

// Secure first-run setup: works only while no admin exists, then
// disables itself permanently. Tanvir sets his own admin email and
// password here; there is no default/hard-coded admin credential.
// When SETUP_TOKEN is set in the environment, the caller must also
// present it — set it before exposing the site anywhere, and create
// the admin before any public exposure either way (see WORKABLE.md).
const tokenRequired = () => Boolean(process.env.SETUP_TOKEN)

export async function GET() {
  return reply({ needsSetup: !await hasAdmin(), tokenRequired: tokenRequired() })
}

export async function POST(request: Request) {
  if (!sameOriginJson(request)) return fail('অনুরোধটি সঠিক নয়।', 403)
  if (await hasAdmin()) return fail('অ্যাডমিন অ্যাকাউন্ট আগেই তৈরি করা হয়েছে।', 403)
  const parsed = await readJson(request)
  if (parsed === BODY_TOO_LARGE) return fail('অনুরোধটি অনেক বড়।', 413)
  const data = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>
  const { email, password, setupToken } = data
  if (!validEmailPassword(email, password, 12) || typeof email !== 'string' || typeof password !== 'string')
    return fail('সঠিক ইমেইল ও অন্তত ১২ অক্ষরের শক্ত পাসওয়ার্ড দিন।')
  if (await authRateLimited(request, email, 5))
    return fail('অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।', 429)
  if (tokenRequired()) {
    const expected = Buffer.from(process.env.SETUP_TOKEN as string)
    const given = Buffer.from(typeof setupToken === 'string' ? setupToken : '')
    if (given.length !== expected.length || !timingSafeEqual(given, expected))
      return fail('সেটআপ টোকেন সঠিক নয়।', 403)
  }
  if (await userByEmail(email))
    return fail('এই ইমেইলে আগেই অ্যাকাউন্ট আছে। অন্য ইমেইল ব্যবহার করুন।')
  // Re-check right before creating so two racing setup requests
  // cannot both create an admin (the unique email + this check make
  // the loser fail; SETUP_TOKEN gates the endpoint when set).
  if (await hasAdmin())
    return fail('অ্যাডমিন অ্যাকাউন্ট আগেই তৈরি করা হয়েছে।', 403)
  const admin = await createUser(email, password, 'admin')
  await createSession(admin.id, request)
  return reply({ email: admin.email, canReview: true })
}
