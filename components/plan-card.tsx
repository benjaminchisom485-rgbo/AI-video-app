import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { formatNaira, type Plan } from '@/lib/plans'

function periodLabel(days: number) {
  if (days === 1) return '/ day'
  if (days === 365) return '/ year'
  return `/ ${days} days`
}

export function PlanCard({
  plan,
  selected = false,
  children,
}: {
  plan: Plan
  selected?: boolean
  children: ReactNode
}) {
  const featured = Boolean(plan.featured)
  const className = [
    'plan-card',
    featured ? 'plan-card--featured' : '',
    selected ? 'plan-card--selected' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <article className={className} aria-labelledby={`plan-${plan.id}-name`}>
      {selected ? (
        <span className="plan-flag">Your pick</span>
      ) : featured ? (
        <span className="plan-flag">Most popular</span>
      ) : null}
      <h3 className="plan-name" id={`plan-${plan.id}-name`}>
        {plan.name}
      </h3>
      <p className="plan-price-row">
        <span className="plan-price">{formatNaira(plan.price)}</span>
        <span className="plan-period">{periodLabel(plan.days)}</span>
      </p>
      <p className="plan-summary">{plan.summary}</p>
      <p className="plan-meta">
        <Check size={15} aria-hidden="true" />
        <span>{plan.note}</span>
      </p>
      <div className="plan-cta">{children}</div>
    </article>
  )
}
