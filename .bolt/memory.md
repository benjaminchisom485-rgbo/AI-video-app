# Project memory

## Product intent & audience

- App includes a payment/checkout flow (framework: Next.js).
- User wants payments with stronger verification that a payment was genuinely made by a real person — AI-assisted fraud detection is a priority.

## Brand personality & voice

- No explicit brand direction yet.

## Visual design & UX direction

- Preserve existing checkout and payment-status UX while changing the payment approach.

## Decisions, constraints & rationale

- **Monnify removed** — user explicitly rejected it as the payment gateway; do not reintroduce it.
- **User rejected anything requiring an external API/service** ("i dont want anything that need api") — this supersedes the earlier Stripe plan. Stripe is on hold, not definitively rejected, but do not implement it unless the user opts back in.
- Presented two options:
  - **Option A:** Stripe with Radar AI fraud detection (real money; requires one-time external account setup via `https://bolt.new/setup/stripe`).
  - **Option B:** Fully in-app simulated checkout: payment forms, status page, and AI-style risk scoring of transactions — no external services, no keys, but **no real money moves**.
- Awaiting the user's choice between A and B before implementing anything.

## Open questions & assumptions

- User's decision between real payments (Option A) and a self-contained simulation (Option B) is pending.
- Assumed Stripe Radar's ML-based verification satisfies the "AI ensures a real person paid" requirement — user has not confirmed.
- Unclear whether the user understands that any real payment requires an external provider; may need to re-explain if they expect real money without one.
- Unknown whether the app supports other payment methods or currencies that could constrain gateway choice.