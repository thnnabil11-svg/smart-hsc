// Public support contact shown to students (login/forgot-password,
// footer, privacy, payment help). The admin sets ONE contact in the
// admin panel: an email address, a phone number, or a WhatsApp link.
// Nothing is invented here — empty means "not set yet" and the UI says
// so honestly instead of showing a fake contact.
//
// Pure helpers only (no DB/server imports) so client components and
// route handlers validate and render the contact identically.

export type SupportContactKind = 'email' | 'phone' | 'whatsapp'
export type ParsedSupportContact = {
  kind: SupportContactKind
  /** Canonical stored value. */
  value: string
  /** What the student sees. */
  display: string
  /** mailto: / https://wa.me/… (phone numbers link to WhatsApp only) */
  href: string
}

const banglaDigits = (text: string) =>
  text.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const BD_MOBILE = /^01[3-9]\d{8}$/
const INTL_PHONE = /^\+[1-9]\d{7,14}$/

// Accepts: email, BD mobile (01…, 8801…, +8801…, Bangla digits,
// spaces/dashes), international +number, or an https wa.me /
// api.whatsapp.com link. Returns the canonical value, '' for an
// explicit clear, or null when invalid.
export function normalizeSupportContact(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const raw = banglaDigits(input.trim())
  if (!raw) return ''
  if (raw.length > 254) return null

  if (EMAIL.test(raw)) return raw.toLowerCase()

  if (/^https:\/\//i.test(raw)) {
    let url: URL
    try { url = new URL(raw) } catch { return null }
    if (url.username || url.password || url.port) return null
    let digits = ''
    if (url.hostname === 'wa.me') digits = url.pathname.replace(/\D/g, '')
    else if (url.hostname === 'api.whatsapp.com' && url.pathname === '/send')
      digits = (url.searchParams.get('phone') ?? '').replace(/\D/g, '')
    else return null
    // wa.me numbers are international format without '+'.
    if (!/^[1-9]\d{7,14}$/.test(digits)) return null
    return `https://wa.me/${digits}`
  }

  const phone = raw.replace(/[\s()-]/g, '')
  if (BD_MOBILE.test(phone)) return `+88${phone}`
  if (/^8801[3-9]\d{8}$/.test(phone)) return `+${phone}`
  if (INTL_PHONE.test(phone)) return phone
  return null
}

export function parseSupportContact(value: string | null | undefined): ParsedSupportContact | null {
  const normalized = normalizeSupportContact(value ?? '')
  if (!normalized) return null
  if (EMAIL.test(normalized)) {
    const subject = encodeURIComponent('Smart HSC সহায়তা')
    return {
      kind: 'email', value: normalized, display: normalized,
      href: `mailto:${normalized}?subject=${subject}`,
    }
  }
  if (normalized.startsWith('https://wa.me/')) {
    const digits = normalized.slice('https://wa.me/'.length)
    return {
      kind: 'whatsapp', value: normalized,
      display: `WhatsApp: +${digits}`, href: normalized,
    }
  }
  // Phone number: WhatsApp only, no call option (Tanvir, 2026-12-22).
  // Show BD numbers in the familiar local form.
  const display = /^\+8801[3-9]\d{8}$/.test(normalized)
    ? normalized.slice(3)
    : normalized
  return {
    kind: 'whatsapp', value: normalized,
    display: `WhatsApp: ${display}`,
    href: `https://wa.me/${normalized.slice(1)}`,
  }
}
