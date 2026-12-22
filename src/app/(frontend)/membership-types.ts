// Shared membership/payment types (local SQLite backend). Previously
// imported from the removed Supabase function code.
export type Method = 'payment' | 'send'
export type Settings = { number: string; method: Method; supportContact?: string }
export type Form = { name: string; sender: string; trx: string; amount: number } & Settings
export type Status = 'pending' | 'approved' | 'rejected' | 'expired' | 'cancelled'
export type Payment = Form & {
  id: string
  student: string
  email: string
  submitted: string
  status: Status
  reviewer?: string
  reviewed?: string
}
export type Membership = Settings & { status: Status | 'none'; trx?: string; openPath?: string; price?: number }
export type Review = Settings & { payments: Payment[]; more: boolean; price?: number }
