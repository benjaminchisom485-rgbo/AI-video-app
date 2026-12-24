# Project memory

## Product intent & audience

- Next.js web app where users create an account, land on a dashboard, and create videos: **2 free video renders per account**, then a paywall leading to a pass purchase.
- **Real AI video generation** via Hugging Face (`damo-vilab/text-to-video-ms-1.7b`) through the `HF_TOKEN` environment secret; requests run server-side via the `pages/api/generate.js` route. Key is never exposed to the browser or chat. A duplicate local API file the user added was removed in favor of the unified renderer.
- Backend: app-owned Postgres (schema-file defined); DB connection provisioned in hosted environment, no local `.env`.

## Brand personality & voice

- Friendly, benefit-led copy ("2 free videos on us"); dark theme with green accent carries an energetic, creator-focused feel.

## Visual design & UX direction

- Dashboard: two-column layout with grid-based cards; existing styling patterns reused for new components.
- Video studio: scene text input, suggested-prompt chips, render button with progress state (retries automatically while the model warms up; first render after idle can take a couple of minutes), playable/downloadable results, "free tier" card showing videos remaining; paywall card replaces render button at quota exhaustion. Error states now name the cause (e.g. missing/rejected token) instead of vague failures; **failed renders refund the free slot**.
- Passes grid: "Pay" opens an **in-app checkout modal** (dark cards, `#00ff88` accent buttons) with OPay account details + copy button, amount, generated payment reference, sender-name input, and pre-filled WhatsApp confirmation message. Plans priced in ₦ (Daily/Weekly/Monthly/Yearly; Yearly includes "VIP"); selected plan highlighted; auto-fit responsive grid. **The "prefer to pay directly from your bank app" notice box was removed** along with its leftover copy — checkout is purely the in-app bank-transfer modal.
- Payments appear in dashboard payment history with "Awaiting bank transfer" → "Paid" status labels.

## Decisions, constraints & rationale

- **Hugging Face chosen as AI video provider**: token stored as `HF_TOKEN` project secret; generation runs through the server route so the key stays hidden; free-tier quota (2 videos) enforced server-side. Endpoint tries both current HF addresses and waits/retries on model-loading (the root cause of the original "could not render this scene" failures).
- **Bank transfer is a first-class in-app checkout flow**, not a separate page — user explicitly rejected a standalone bolt-on page. Standalone `/pay-bank` route and old external-checkout/poller code removed.
- Owner transfers to an OPay account (details live only in the checkout UI); activation confirmed manually via WhatsApp — no auto-detection of transfers.
- **Monnify removed** — explicitly rejected; do not reintroduce.
- **No external payment APIs** ("i dont want anything that need api") — supersedes earlier Stripe plan; applies to payments only, while the user supplies their own AI video key. Stripe + Radar on hold, not definitively rejected.
- A `videos` table exists in the schema; purchased pass unlocks unlimited renders.
- Authentication exists and leads sign-up directly to the dashboard.

## Open questions & assumptions

- Pass activation after bank transfer is manual via WhatsApp; proposed owner page to activate a pass by pasting its payment reference — not yet confirmed.
- Duration tracking and VIP perks for the Yearly plan are unspecified.
- Whether the old in-app simulation is kept as fallback or fully replaced by the AI API is undecided.
- Whether "no external APIs" extends beyond payments now that AI video integration has landed.
- Stripe+Radar vs. bank-transfer flow remains an open final decision; bank transfer appears preferred but isn't confirmed as permanent.
- User must add `HF_TOKEN` to project environment variables; renders fail with a clear error until it is set.