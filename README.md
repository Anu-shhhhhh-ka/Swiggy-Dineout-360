> **v4.1:** Swiggy AI is a real model when deployed with a free Groq or Gemini key, and Plan Together sends real invite links that friends open on their own phones. See **DEPLOY.md → Quick path**.
>
> **v4:** one app that merges Dineout 360 with the teammate’s Swiggy Campus build. Open `/` for the demo (campus home → Dineout → “Who’s joining you?” → booking → rides → preorder → kitchen sync → **Split Smart**), plus private budgets and **Preferred by Women**. The research system is on at `/test` (student test) and `/research-admin` (private dashboard). Start with **CHANGELOG.md** (what came from whom), **docs/INTEGRATION_STATUS.md** and **docs/TEST_REPORT.md**.
>
> Tests: `npm run test:unit` · `npm run test:db` · `python3 tests/acceptance_v4.py` (built app on :4173) · `python3 tests/acceptance.py` (research, see header).

> **v2.1 (current default):** opening the app goes straight to the demo (v2 experience) with **multi-restaurant partner consoles**. The embedded student test and research dashboard below are kept in the code but **switched off** — build with `VITE_ENABLE_RESEARCH=true` to turn them on at `/test` and `/research-admin`. Recommended research workflow for the submission: Google Form → Google Sheet → type key results into the **Research inputs** tab → slides 1–4 update.

# Swiggy Dineout 360 — campus product experiment (v3)

A student concept for Swiggy Food for Thought 2.0, built as a **testable product experiment**:

**students use the prototype → consented interactions are measured → students give feedback → researchers analyse the real results.**

It is not affiliated with Swiggy. Restaurants, menus, offers, fares, bookings and kitchens are **simulated (demo data)**. Research metrics come **only** from real, consented visitor activity (**research data**). The two never mix.

## Three experiences (+ team tools)

| Path | What | Access |
|---|---|---|
| `/` | Public student test: welcome + consent, an optional need question, a challenge or free exploration, in-app feedback | Anyone with the link. Tracking only after consent. |
| `/partner` | Restaurant partner consoles. Demo accounts for Trattoria Lakeside, Pasta Republic, Tandoor Trail and Green Basil Kitchen; each sees only its own bookings, tickets, rules and alerts. | Demo codes, shown on the page (not security; demo data only) |
| `/research-admin` | Private research dashboard: overview, funnel, say vs do, need and feedback, sessions, findings, exports | Supabase email OTP + database-enforced admin allowlist |
| `/studio` | Team tools: split-view demo stories for the video, five-slide deck, research inputs, guide | Not linked from the student app; never tracked |

The single-file HTML also routes by hash: `#/demo`, `#/deck`, `#/partner`, `#/research-admin`.

## Quick start

```bash
npm install
npm run dev:backend      # local Supabase stand-in (real migration in embedded Postgres) on :54321
VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_ANON_KEY=local-anon-key npm run dev
# Admin: http://localhost:5173/research-admin   admin@iitb.ac.in / code 123456 (local only)
npm run test:db          # 28 database access-control tests
npm run test:e2e         # 22 end-to-end acceptance checks (needs the backend + a build on :4180; see tests/acceptance.py)
```

Hosting the real thing: **DEPLOY.md** (Supabase + Vercel, about 30 minutes). Event schema and metric definitions: **docs/EVENTS.md**. Results: **docs/TEST_REPORT.md**.

## Integration status (honest)

| Component | Status |
|---|---|
| Research database (Supabase Postgres + RLS) | **Implemented and tested** against the real migration locally. **Not connected to a hosted project**: no credentials were supplied. Follow DEPLOY.md. |
| Admin auth (Supabase email OTP + allowlist) | Implemented. Tested end to end against a local stand-in for Supabase Auth, not real email delivery. |
| Event ingestion (validated, rate-limited RPC) | Implemented and tested. |
| Hosting (Vercel/Netlify) | Config included (`vercel.json`, `public/_redirects`). Not deployed. |
| Restaurant bookings, fares, kitchens, payments | **Simulated** demo data, labelled in the app |
| Live AI / Dineout MCP (`server/index.mjs`) | Optional v2 server. Not part of the student test; untested against live endpoints. |
| PostHog / advanced analytics | Not added. One Supabase-backed system is deliberately used for the submission. |

## Earlier versions (still included)

### Studio routes (v2)

| Route | What it is |
|---|---|
| `#/demo` | Phone and restaurant console side by side, plus the story bar. Use this for the video. |
| `#/customer` | Customer app only (mobile-first) |
| `#/restaurant` | Restaurant partner console (desktop) |
| `#/deck` | Five-slide business case (← → keys; slide 4 is editable) |
| `#/research` | Campus survey inputs that feed the deck. Nothing is pre-filled. |
| `#/guide` | Walkthrough script, live integration status, evaluation mapping, limitations, photo credits |

## Demo stories

- **Start 2-min walkthrough:** the judge version, focused on the strongest idea. Arrival-timed kitchen → *Simulate 12-minute traffic delay* (before vs after on both apps) → chef starts on the new plan → arrival → bill with Budget Guard.
- **Full 15-step journey:** every feature from discovery to split, including the Budget Guard catching a student who would be over budget.

The sim clock can play at ×1, ×10, ×30 or ×60, or jump +5 min. Every story step runs the same actions a user's taps would. Scenario 3 buttons (dish unavailable, kitchen delay) appear around the delay step. **Reset demo** clears everything.

## Code map

```
src/engine/scheduler.ts   ETA-synchronised scheduling, guarded transitions, plan snapshots
src/engine/budget.ts      Student Budget Guard: all-in per person, suggestions, fit-all
src/engine/concierge.ts   Offline planner turns + grounded context for the LLM
src/engine/assistant.ts   Intent parser and transparent restaurant ranking
src/engine/rides.ts       Simulated fare adapter, sorting, hand-off links
src/engine/pricing.ts     Bill, offer, GST, optional service charge, split
src/adapters/llm.ts       Live-AI client: health check, call, strict validation of model output
src/adapters/dineout.ts   DemoDineout (used by the UI) + LiveDineout (calls the server proxy)
server/index.mjs          Zero-dependency server: /api/health, /api/concierge, /api/mcp/dineout, static files
src/store.ts              Shared state, sim clock, persistence, cross-tab sync, all actions
src/customer/*            Mobile screens; BudgetGuard.tsx; Phone.tsx (persistent itinerary bar)
src/restaurant/*          Console; DelayHero.tsx (before/after hero)
src/deck/*                Five slides + business model
src/data/photos.ts        Unsplash photo map and credits
```

## Safeguards

- **Kitchen:**
  - Nothing cooks until the restaurant accepts and the chef starts.
  - Dishes already cooking are never restarted or paused.
  - There is only ever one ticket per reservation.
  - An item can't be marked ready before it has started cooking.
- **Booking:**
  - Booking and rescheduling always need an on-screen confirmation.
  - The server refuses `book_table` / `create_cart` / `confirm_order` without `confirmed: true`, and never retries them, because `book_table` is not idempotent.
- **AI:** the model can only propose restaurant ids, intent fields and one action. The browser drops unknown ids and computes every price, budget and slot itself.
- **Budget Guard:** reports "within budget" only when every person fits, and labels whether it is using an estimate, the preorder, or the itemised bill.

## Still simulated, or needing a partnership

- Dineout MCP live use needs OAuth 2.1 + PKCE to obtain the token, which is not implemented. The proxy is tested only against a mock server, and mapping real responses onto the UI still has to be done.
- Rescheduling: the documented Dineout tools have no modify call, so in live mode this would be a hand-off.
- Ride fares are formula estimates, and no ride is booked; this needs provider partnerships.
- Preorder and kitchen timing need a partner service with a real backend and a POS/KDS link.
- Group payment settlement is not integrated.
- Photos are hotlinked from images.unsplash.com, with an illustrated fallback when they can't load.
