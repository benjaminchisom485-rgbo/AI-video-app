export const PLAN_IDS = ['daily', 'weekly', 'monthly', 'yearly'] as const

export type PlanId = (typeof PLAN_IDS)[number]

export type Plan = {
  id: PlanId
  name: string
  price: number
  days: number
  summary: string
  note: string
  featured?: boolean
}

export const PLANS: readonly Plan[] = [
  {
    id: 'daily',
    name: 'Daily Pass',
    price: 1000,
    days: 1,
    summary: 'One day of unlimited renders.',
    note: 'Perfect for a single shoot day',
  },
  {
    id: 'weekly',
    name: 'Weekly Pass',
    price: 7500,
    days: 7,
    summary: 'Seven days of unlimited renders.',
    note: 'About \u20A61,071 per day',
  },
  {
    id: 'monthly',
    name: 'Monthly Pass',
    price: 15000,
    days: 30,
    summary: 'A full month of unlimited renders.',
    note: 'Best value for creators',
    featured: true,
  },
  {
    id: 'yearly',
    name: 'Yearly Pass',
    price: 60000,
    days: 365,
    summary: 'A whole year of unlimited renders plus VIP priority.',
    note: 'Priority render queue',
  },
]

export function getPlan(id: string): Plan | undefined {
  return PLANS.find((plan) => plan.id === id)
}

export function formatNaira(amount: number) {
  return `\u20A6${new Intl.NumberFormat('en-NG').format(amount)}`
}

export function formatDate(date: Date) {
  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Lagos',
  }).format(date)
}

export function formatDateOnly(date: Date) {
  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'long',
    timeZone: 'Africa/Lagos',
  }).format(date)
}

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'Starting checkout',
  initialized: 'Awaiting payment',
  processing: 'Confirming payment',
  paid: 'Paid',
  failed: 'Failed',
  cancelled: 'Cancelled',
  expired: 'Expired',
  amount_mismatch: 'Amount mismatch',
  init_failed: 'Checkout failed',
}

export function paymentStatusLabel(status: string) {
  return PAYMENT_STATUS_LABELS[status] ?? 'Unknown'
}
