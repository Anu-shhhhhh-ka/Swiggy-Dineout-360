# Integration status and limitations — Dineout 360 v4

Everything below is either **live when configured** or **simulated and labelled in the app**. Nothing claims a real booking, ride, payment or review.

| Area | Status | What is real | What is simulated / missing |
|---|---|---|---|
| Swiggy Dineout MCP | Server proxy included (`server/index.mjs`) | JSON-RPC proxy, read-tool allowlist, `confirmed: true` gate for `book_table`, no retries, token server-side | No OAuth flow to obtain a token; never tested against Swiggy’s live endpoint. UI uses demo restaurants (“Demo reservation”). No reschedule tool exists. |
| AI concierge | Live model when deployed with a free key (Groq → Gemini → OpenRouter → Anthropic fallback); offline planner otherwise | Server-side provider chain, grounded context, validated output, per-IP limit | In this sandbox tested against a mock OpenAI-compatible endpoint, not real Groq/Gemini (no network access); free-tier limits apply |
| Ride comparison | Simulated | Uber deep link prefills destination | Fares, pickup times and availability are estimates; no ride is booked |
| Partner consoles | All 20 listed restaurants | Each sees only its own bookings, tickets, rules and alerts | Demo codes, not authentication |
| Kitchen / preorder sync | Prototype partner service in the browser | Scheduler, guarded transitions, per-restaurant routing and rules | Not a Swiggy system; state is per browser (tabs sync, devices don’t) |
| Split Smart | Implemented (engine + UI + tests) | Paise arithmetic, allocations, payers, settlement | No money moves; no UPI confirmation; reminders are text |
| Private budgets | Device-local | Never in shared state, analytics or LLM context | Multi-device would need per-user rows behind RLS |
| Plan Together | Real shared plans when Supabase is configured; single-browser simulation otherwise | Invite links, one phone per guest, member operations, organiser approval, live merge (≈2.5 s polling), hashed keys, expiry | Polling not push; no notifications; organiser’s phone must be online to approve; links are bearer secrets (anyone with the link can join an unclaimed seat) |
| Preferred by Women | Evidence model + rule implemented | Badge rule, empty states, opt-in questionnaire, moderation hook | All scores are **demo feedback**; reviews stay on this device; no verified-visit check |
| Campus modules (teammate) | Simulated | Filters and flows run on data | Outlets, prices, dabba plans, Instamart, Scenes events, checkouts are demo |
| Research analytics | Supabase when `VITE_SUPABASE_URL` + anon key are set | Consent, RLS, admin allowlist, exports; tested with the real migrations in PGlite | Without configuration nothing is sent; no live Supabase project was connected in this build |

## Known limitations
- The campus module was recovered from the teammate’s compiled build. It is plain JavaScript in `src/campus/` (React.createElement style, `// @ts-nocheck`). It works, but rewriting it in TSX would make it easier to maintain.
- Ride legs default to one per vehicle with riders filled in guest order; the organiser corrects riders in Split Smart.
- The equal split shares the restaurant bill equally; rides still follow riders.
- Photos hotlink Unsplash; offline you see illustrated fallbacks.
- Business-model numbers are assumptions until campus research is entered in the Research inputs tab.

## Connect for real
1. Research: create a Supabase project, run `supabase/migrations/0001_research.sql` then `0002_v4_events.sql`, add your email to `research.admins`, and set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` at build time (see DEPLOY.md). Never put the service key in the browser.
2. Live AI: `ANTHROPIC_API_KEY=... npm start`.
3. Dineout MCP: obtain a token through Swiggy’s documented OAuth flow, then `SWIGGY_MCP_TOKEN=... npm start`.
