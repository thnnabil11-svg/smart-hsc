import { Mail, MessageCircle } from 'lucide-react'
import { parseSupportContact } from '@/lib/support'

// Clickable public support contact (admin-set email / phone /
// WhatsApp). Renders nothing when no contact is set — callers decide
// how to say that honestly; never invent a contact here.
export function SupportLink({ contact, className = '' }: {
  contact?: string | null
  className?: string
}) {
  const parsed = parseSupportContact(contact)
  if (!parsed) return null
  const Icon = parsed.kind === 'email' ? Mail : MessageCircle
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-3 gap-y-1 ${className}`}>
      <a
        className="inline-flex items-center gap-1.5 font-semibold break-all text-brand hover:underline"
        href={parsed.href}
        {...(parsed.kind === 'whatsapp'
          ? { target: '_blank', rel: 'noopener noreferrer' }
          : {})}
      >
        <Icon size={16} aria-hidden /> {parsed.display}
      </a>
    </span>
  )
}

// Boxed help line for login / forgot-password / payment areas.
export default function SupportContact({ contact, children }: {
  contact?: string | null
  children?: React.ReactNode
}) {
  const parsed = parseSupportContact(contact)
  if (!parsed && !children) return null
  return (
    <div className="rounded-xl bg-brand/5 p-4 text-left">
      {children}
      {parsed ? (
        <p className={children ? 'mt-2' : ''}>
          সাপোর্ট: <SupportLink contact={contact} />
        </p>
      ) : (
        <p className={children ? 'mt-2 text-muted' : 'text-muted'}>
          সাপোর্ট যোগাযোগ এখনো বসানো হয়নি।
        </p>
      )}
    </div>
  )
}
