# Project memory

## Product intent & audience

- App includes a payment/checkout flow (framework: Next.js).
- User wants payments with stronger verification that a payment was genuinely made by a real person — AI-assisted fraud detection is a priority.

## Brand personality & voice

- No explicit brand direction yet.

## Visual design & UX direction

- No explicit design preferences expressed yet; preserve existing checkout and payment-status UX while swapping the gateway.

## Decisions, constraints & rationale

- **Monnify removed** — user explicitly rejected it as the payment gateway; do not reintroduce it.
- **Stripe selected** as replacement: chosen for its built-in AI/ML fraud detection (Stripe Radar) that scores every transaction in real time to verify genuine payments, matching the user's requirement.
- Stripe integration is blocked pending the user's Stripe secret key; payment code untouched until the key is provided (referenced via secure setup flow at `https://bolt.new/setup/stripe`).
- Scope of swap once unblocked: checkout flow, payment status page, and payment confirmations.

## Open questions & assumptions

- Assumed Stripe Radar's ML-based verification satisfies the "AI ensures a real person paid" requirement — user has not confirmed.
- Awaiting Stripe secret key / account setup before implementation begins.
- Unknown whether the app supports other payment methods or currencies that could constrain gateway choice.