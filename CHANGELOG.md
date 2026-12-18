# Changelog

## v4.1 — real AI on free models, real Plan Together links (19 Dec 2026)
- **Live AI on free providers:**
  - `server/lib/core.mjs` tries Groq (free plan) → Gemini (AI Studio free tier) → OpenRouter free → Anthropic, skipping any provider without a key.
  - The offline planner answers if all of them fail, and the reply says so.
  - Same code runs locally (`server/index.mjs`) and on Vercel (`api/health`, `api/concierge`, `api/mcp/dineout`). Keys stay server-side; per-IP rate limit.
  - The model gets opening hours and Preferred-by-Women evidence. It must not call places safe or invent ratings.
  - The app validates every id and field the model returns.
- **Real Plan Together** (`supabase/migrations/0003_plan_together.sql`, `src/sync/planSync.ts`, `src/join/JoinApp.tsx`):
  - The organiser taps **Create invite link** and gets a real `…/#/join/CODE` link to copy or send on WhatsApp.
  - Friends open it on their own phone with no account. They pick their name (one phone per guest) or add themselves if they're not on the list.
  - Friends can vote, set diet and arrival, propose a dish for themselves, see everyone's dishes and their own share, and keep a private budget on their phone.
  - The organiser's phone merges these live, about every 2.5 s. The organiser alone approves dishes, books and sets the split.
  - Server-side rules:
    - organiser key vs member keys, stored only as hashes;
    - narrow member operations with input validation;
    - version checks so nobody overwrites changes unseen;
    - rate limits;
    - 14-day expiry.
  - Budgets never leave a phone. Simulated friends and the “Viewing as” switch hide automatically when a plan is live.
- **Partner consoles for every listed restaurant** (all 20, not just the first four). The console jumps to the restaurant just booked.
- **Tests:**
  - 44 database tests (Plan Together access rules added)
  - 22 live end-to-end checks (`tests/acceptance_live.py`, mock free-AI endpoint + organiser and two friends in separate browsers)
  - 65 v4 checks

## v4 — merged product: Dineout 360 + Swiggy Campus (19 Dec 2026)

One React/TypeScript source project. The teammate’s v2.2 was a hand-edited copy of the v2.1 build, so its
campus module (≈12,500 lines) was recovered from the bundle, mapped back to the source modules it called,
and moved into `src/campus/`. Nothing was concatenated; overlapping features now share one implementation.

### Inherited from v2.2 (teammate) — kept and wired in
- Swiggy Campus home with Food / Instamart / Dineout / Scenes navigation (opens first).
- Affordable food discovery: meals under ₹60/₹99, campus kitchens, home-style and breakfast, cuisine/diet filters, sorting, offers.
- Dabba & tiffin subscriptions (plans, weekly/monthly, veg/non-veg, comparisons, subscription tracking).
- Student Food Budget dashboard (weekly/monthly budget, expenses, charts, alerts).
- Late-night dining with demo clock, open-now/after-midnight/till-3 AM filters and its own concierge.
- Advanced Dineout discovery (cuisine, price, rating, distance, deals, hours, accessibility, diet, ambience, facilities, mood) — filters run on the data.
- Instamart hostel essentials (mock bag/checkout), Scenes events, campus kitchen console, delivery orders queue.
- “Would you like to pre-order?” prompt, dish-photo fallbacks, error boundary per screen, “leave now / later” picker.
- Preferred by Women filter (upgraded — see below).

### Inherited from v3 (ours) — kept
- AI concierge (offline + optional live LLM), booking (Dineout MCP shape), ride comparison, preorder, ETA-synchronised kitchen, 12-minute delay before/after, multi-restaurant partner consoles, `/partner`, deck, research inputs.
- Research system is **back on** at `/test` and `/research-admin` (root stays the demo). Build with `VITE_ENABLE_RESEARCH=false` for a demo-only bundle.

### Replaced or fixed during the merge
- **Booking:** “Who’s joining you?” after choosing a restaurant. Guest count, optional names (placeholders allowed), editable any time. Default **I’ll plan for everyone** — only the organiser needs the app. **Plan Together** is optional; switching to it after booking keeps the reservation, guests, dishes and split. One guest list with stable ids for both modes.
- **Split Smart** replaces v2.2’s `cpSettle` and v2’s `split()`:
  - one engine in `src/engine/money.ts`, integer paise;
  - per-dish allocation: just me, one person, any combination, everyone, assign later; by quantity; optional custom %;
  - unassigned dishes are kept visibly unassigned (v2.2 silently spread them over everyone);
  - offer, GST and service charge are spread by item value, with deterministic rounding that reconciles exactly;
  - equal, itemised (Dutch) and custom (treats, birthdays) methods;
  - eating ≠ paying: several payers, partial repayments, fewest-transfers settlement, actual vs estimated bill;
  - a cab is split only among its riders (v2.2 split rides across everyone), with one leg per vehicle;
  - copy / WhatsApp reminders; no money moves.
  - Changing allocations never touches the kitchen ticket.
- **Private budgets** replace the group Budget Guard: optional, stored only on the owner’s device (`src/privacy/vault.ts`). They are not in the shared plan, analytics or LLM context, and there is no group-level over-budget signal. A “Viewing as” switch simulates each friend’s phone. Group consensus now uses votes and diet only.
- The Student Food Budget (teammate) is separate from outing budgets. A Split Smart share is added to it only when the user taps to add it.
- Plan Together proposals: friends can propose dishes; only the organiser confirms booking and preorder.
- Partner console: a separate **Delivery orders** tab, so delivery, dine-in preorders and tiffin never share a queue.
- Scenes → Dineout: “Plan dinner after this event” opens Swiggy AI with the group size and end time.
- Women/comfort labels no longer look like verified reviews, and the “Fewer women’s reviews” tag was removed.

### Preferred by Women (additional brief)
- Evidence model `src/engine/womenPref.ts` replaces the hardcoded `women` score.
  - **Proposed badge rule:** at least 12 opted-in reviews in the last 180 days, comfort ≥ 4.2/5 and at least 75% recommending.
  - No badge means not enough or mixed feedback, never “unsafe”.
  - All shown scores are labelled **Demo feedback**.
- Filter available in Late Night (v2.2 control kept), the main Dineout chip row (highlighted late in the evening, never auto-on), the filter drawer and the AI concierge.
- The restaurant page shows the evidence on one tap: ratings by category, eligible count, confidence, lighting and surroundings (demo), simulated hours, anonymous moderated comments with Report, and the rule.
- Late-night travel panel: closing time, distance, ride estimates with hand-off, and share-plan-with-a-trusted-friend (text only).
- Optional post-outing questionnaire, one per visit. The women category is opt-in, and gender is never required or inferred.
- Concierge handles “after midnight”, “after 11 PM”, “late-night”, women-preferred, budget and transport-ease, gives an honest empty state, and repeats that the badge is not a safety guarantee.
- “Late night: Preferred by Women” demo story; survey question added to the Research inputs form.

### Research events (privacy-safe)
- New: `organiser_mode_selected`, `collaborative_mode_selected`, `guest_added`, `dish_allocation_changed`, `split_mode_selected`, `bill_split_viewed`, `private_budget_guard_enabled`, `budget_warning_displayed`, `payment_summary_shared`.
- `supabase/migrations/0002_v4_events.sql`: allows them and adds a CHECK that rejects any props key such as budget/amount/total/paid/name. The client strips the same keys. `split_smart` is a valid “most valued feature”.

### Deck
- Slide 2: four pillars incl. Split Smart; pilot scope = core group dining; ecosystem modules marked “not launch”.
- Slides 3 and 5 updated to match.

### Tests
- 30 unit tests (`npm run test:unit`)
- 32 database tests (`npm run test:db`)
- 63 v4 acceptance checks (`tests/acceptance_v4.py`)
- 24 research end-to-end checks (`tests/acceptance.py`)

See `docs/TEST_REPORT.md`.

## v2.1 — demo first, research separate (18 Dec 2026)
- Opening the app (`/`) now goes straight to the v2 demo: split view, stories, customer app, consoles, deck, guide. There is no consent screen or challenge bar.
- Kept from v3: multi-restaurant consoles.
  - Trattoria Lakeside, Pasta Republic, Tandoor Trail and Green Basil Kitchen each have their own bookings, kitchen tickets, prep rules and alerts.
  - Preorders route to the booked restaurant.
  - The console follows the demo group, with a switcher.
  - `/partner` gives stand-alone partner sign-in.
- The embedded student test (`/test`) and research admin (`/research-admin`) are off by default. Set `VITE_ENABLE_RESEARCH=true` to enable them; nothing else changes.
- Research inputs tab:
  - a suggested two-section Google Form (A: problem validation for anyone; B: concept test for prototype users);
  - new fields for top need, top valued feature, usefulness, n and a source line. These feed slides 1, 2 and 4.
- Slide 4's evidence strip now accepts survey-only numbers (usefulness, would use), without needing in-app tracking.

## v3 — live campus product experiment (18 Dec 2026)

### Architecture
- The app now has separate experiences chosen by path: public student test `/`, partner consoles `/partner`, research admin `/research-admin`, and team studio `/studio`. The admin, partner and studio code is lazy-loaded, so the student bundle never contains it.
- **Research data is separate from demo data.** Research rows live in a private `research` schema in Supabase Postgres. Demo restaurants, bookings and kitchens stay in browser state. The dashboard reads only research data and shows a genuine empty state before testing begins.

### Database and security (`supabase/migrations/0001_research.sql`)
- **Tables:** `sessions`, `events`, `feedback`, `presurvey`, `admins`, `rate_limits`.
  - RLS is enabled on all of them.
  - The API roles get no schema usage.
  - Constraints: CHECK constraints on event names and every survey option, a size cap on props, and unique keys for deduplication.
- **Write API for browsers:** `ingest_events`, `submit_feedback`, `submit_presurvey` (SECURITY DEFINER). They validate input and rate-limit per session and per hashed IP.
- **Read API:** `admin_research_data(from, to, include_internal)`. Only `authenticated` callers can execute it, and only users on the `research.admins` allowlist get data. Admin and team traffic is flagged internal and excluded by default.
- **No service-role key** is used anywhere.
- **Tests:** `supabase/tests/access_control.test.mjs` runs 28 tests against the real migration in PGlite.
- `supabase/dev/local-supabase.mjs` is a local stand-in for Supabase (RPC + email OTP) used for development and end-to-end tests.

### Student test (`src/research/StudentApp.tsx`, `track.ts`)
- **Welcome and consent:** "Help shape the future of dining out on campus". States plainly that this is not an official Swiggy service, explains what is and isn't collected, and gives an explicit choice. Declining still allows full exploration.
- **Optional need question** before seeing the product: "What's the biggest inconvenience you face when planning dinner with friends?" Options are shuffled per visitor, plus an optional cohort.
- **Goal card:** Start challenge / Explore freely. Students drive the real prototype controls.
- **Challenge bar:** collapsible progress for 4 steps, with Stop challenge and Give feedback. Steps can be skipped, done in any order, or abandoned.
- **Feedback modal:** the 5 questions from the brief.
  - All optional; nothing preselected; balanced scales.
  - Option order shuffled where it isn't a scale.
  - Saved immediately, with loading, error and thank-you states.
  - Linked to the anonymous session.
- **Tracking:** all 24 required events plus `test_abandoned`. AI text is never sent, only the request category. The queue persists, retries with backoff and flushes on page hide. Sessions end after 30 minutes idle. `?team=1` and dev builds are marked internal.
- **About this research** sheet: anonymous ID for deletion requests, and a "withdraw consent" button.
- **Public-test conveniences:** a simulated restaurant auto-accepts preorders and starts on schedule (toggle in the partner console), and "Demo time" buttons on the live screen (+5, +15, jump to departure or arrival).

### Restaurant partners
- The console takes a restaurant id. **Four demo partner accounts** (`/partner`) each have their own seeded bookings, kitchen tickets, **preparation rules** (buffer, load, station capacity) and **ETA alerts**. Alerts now carry a `restaurantId` and are filtered per console.
- The studio console follows the demo group's restaurant, with a switcher.

### Research admin (`src/admin/AdminApp.tsx`, `src/research/metrics.ts`)
- **Sign-in:** email OTP or magic link (`shouldCreateUser: false`), then a database allowlist check. Denied users see that no data was returned.
- **Overview:** the 8 KPIs from the brief, each with its denominator and small-sample warnings; usability metrics with numerator ÷ denominator and definition; feature abandonment; sessions per day.
- **Funnel:** strict session funnel (Opened → … → Completed) with any-order counts and Wilson 95% intervals.
- **Say vs do:** stated most valuable feature against actual use by the same respondents; feature engagement across all sessions.
- **Need & feedback:** pre-product need distribution, usefulness, future use, valued feature, complaints, usefulness for completed vs incomplete sessions, open text.
- **Sessions:** privacy-preserving summaries.
- **Findings & export:** calculated statements with n, CI and qualifiers; research summary (.md); metrics CSV; feedback CSV; SVG chart downloads; "Send numbers to the pitch deck".
- **Filters:** date, cohort, completed/incomplete, include internal.

### Deck
- Slide 1: the validated need from the pre-question.
- Slide 2: students' stated priority plus say-vs-do.
- Slide 3: the tested journey funnel.
- Slide 4: behavioural evidence, labelled as prototype behaviour and not commercial adoption.
- All show "Awaiting campus test" until real numbers are sent from the admin dashboard.

### Deployment and docs
- `.env.example`, `vercel.json` (SPA rewrites + security headers), `public/_redirects`, `robots.txt`.
- DEPLOY.md, docs/EVENTS.md, docs/TEST_REPORT.md, and an honest integration-status table in the README.

## v2 — refinement (18 Dec 2026)

Everything below is implemented and exercised by the automated browser runs listed at the end. The v1 flows, scheduler, shared state, restaurant console and deck structure are kept.

### 1. Visual redesign (customer app)
- **Photos:** 21 Unsplash photos (Unsplash License) for restaurant covers, cuisine tiles and 8 dishes (`src/data/photos.ts`). `<Photo>` falls back to an illustrated tile when an image is missing or can't load. The emoji placeholders are gone.
- **Home:** sticky location and search header; AI entry card with an input-style prompt; a "What's on your mind?" cuisine row that filters the list; filter chips (adds Preorder); full-width restaurant cards with an offer overlay, favourite button and tag row (table booking, preorder, pure veg, closing time).
- **Restaurant detail:** hero photo with an overlaid back button, info card, offer strip, a carousel of popular dishes, and sticky "Plan with AI" / "Book a table" buttons.
- **AI concierge:**
  - Assistant messages carry an avatar and a "what I checked" list, which is real computation, not decoration.
  - Every message is labelled offline planner, live AI, or fallback.
  - Context chips sit at the top of the chat.
  - Recommendation cards are photo cards with an all-in estimate, a budget-fit line, slot status and Book/Vote buttons.
  - Suggestion chips wrap instead of being clipped.
- **Menu:** dish photos with fallbacks. Shows each person's food cap when assigning items.
- **Persistent itinerary bar:** once a table is booked, a compact bar above every screen shows restaurant, time, guests, next step and ETA, and opens the live view.
- **Bottom bars:** the bottom navigation, sticky buttons and chat input now stay pinned while a screen scrolls; in v1 they scrolled away. On mobile the top bar is a single 46px row, so the app fills the screen.

### 2. Hero: ETA-synchronised preparation, before vs after
- `act.delay()` saves the kitchen plan at the moment of the delay (`state.delayCompare`).
- New `src/restaurant/DelayHero.tsx`, which shares `snapshot()` with the scheduler:
  - **Console:** before → after for arrival estimate, kitchen start and target readiness, each with its shift. A per-dish timeline shows a dashed "before" bar under an animated "after" bar, plus Now / was / Arrival markers. Below it, the actual notifications that went to the student app and to the restaurant.
  - **Phone:** a compact before → after card on the Live screen.
- A visible **"Simulate 12-minute traffic delay"** button on the console's ETA tab, on the phone, and as a story step. It is disabled with a reason until the restaurant has accepted the preorder.
- Dishes already cooking are labelled "already cooking — not moved". The earlier "Kitchen plans to begin…" message is retired once a delay replaces it.
- The existing safeguards are unchanged: restaurant acceptance, explicit chef start, no restart or pause of fired dishes, one ticket per reservation.

### 3. Student Budget Guard
- `src/engine/budget.ts` and `src/customer/BudgetGuard.tsx`.
- Each participant's budget is now **all-in** (food + their share of round-trip travel). The seed group includes Ananya at ₹450.
- Food basis changes with the stage, and the guard labels which one it is using:
  - before ordering: an estimate (typical spend after offer, incl. GST);
  - after preordering: the items assigned to each person;
  - on the bill: the actual itemised shares.
- Each person shows within or over budget, with the amount. "All within budget" is shown only when every row fits.
- Suggestions are computed rather than canned: a cheaper travel mode that fits everyone, a cheaper restaurant where everyone fits, or a personal food cap when that still leaves a realistic meal. Each suggestion can be applied with one tap.
- The guard recalculates on votes, restaurant change, travel choice (a new travel picker in Plan Together, or the selected ride on Compare travel), and preorder edits.
- It appears in Plan Together, Book, Compare travel, Preorder review, and the Bill (actual vs budget).

### 4. AI conversation
- **Offline planner** (`src/engine/concierge.ts`), extended to handle:
  - "one friend has only ₹450 including travel", treated as an all-in limit (`tightestBudget`) rather than a food budget;
  - "somewhere nice", which ranks by rating;
  - vegetarian-friendly lists;
  - "would it be cheaper to walk?", answered with real distance, time and fare;
  - "which place fits everyone's budget?", answered with the Budget Guard across all restaurants;
  - "move the booking to 8:15", which checks the slot and opens a confirmation sheet. On confirm, the departure time and kitchen plan shift and the restaurant is notified.
- **Live LLM** (`src/adapters/llm.ts` + `server/index.mjs`):
  - The browser calls `/api/concierge`; the API key exists only on the server.
  - The model receives structured, grounded context and must return JSON: reply, intent patch, restaurant ids, and one action.
  - The client validates every field, drops unknown ids, and computes all card numbers itself. If the model claims a place fits, the card still shows the computed result.
  - Booking and rescheduling become buttons that open a confirmation step.
  - If the server is missing or the call fails, the app falls back to the offline planner and says so on the message.

### 5. Business case
- `src/deck/model.ts` was rewritten:
  - separate assumption groups (campus market, adoption, unit economics, costs);
  - costs split into pilot ops, at-scale ops, partner onboarding (amortised) and shared platform cost;
  - incentives paid only on completed bookings;
  - preorder fee on completed preorders only, with a cautious 20% attach rate;
  - cannibalisation and no-shows earn nothing.
- New outputs: contribution per completed incremental reservation (waterfall), campus contribution at pilot and at scale, break-even bookings, uplift needed to break even, and campuses needed to cover the platform cost.
- Scenarios now adjust adoption, attach, no-show and cannibalisation separately, rather than using one multiplier.
- Slide 4 states the result honestly: the base pilot does not pay for itself, and the uplift needed at scale is the pilot's pass/fail line.
- Survey evidence is a separate panel with "Not yet collected" placeholders. Entered survey values replace assumptions only after heavy discounting, and are tagged "survey".
- Slide 2 adds "Why Swiggy, not another app" and the MVP scope (in / hand-off only / later).
- Slide 5 adds go/no-go gates linked to the model's break-even figure and a 12-week pilot cost.
- Console insights now show pilot targets instead of seeded "results".

### 6. Feasibility and integrations
- `server/index.mjs` is a dependency-free Node server:
  - `/api/health`, `/api/concierge`, and `/api/mcp/dineout`;
  - the MCP route forwards JSON-RPC `tools/call` to `https://mcp.swiggy.com/dineout` with the Bearer token kept on the server, using a tool allowlist;
  - `book_table`, `create_cart` and `confirm_order` are refused (409) without `confirmed: true`, and calls are never retried;
  - it also serves the built app (`npm start`).
- `LiveDineout` in `src/adapters/dineout.ts` calls the proxy.
- Guide tab: a live integration-status table and a "Test Dineout MCP" button when the proxy is configured.
- Vite dev server proxies `/api` to `localhost:8787`.

### Demo stories
- **2-minute hero walkthrough**, 6 steps. The setup step runs the real first 9 steps, then: prep window → traffic delay → chef start → arrive → bill with Budget Guard.
- **Full journey**, 15 steps (was 13). Added "Budget Guard catches a problem" and "Ananya takes a food cap". The story now uses Rapido Cab Economy, so everyone stays within budget. The phone screen scrolls to the narrated element without moving the page.

### Tested in this environment
- Headless Chrome ran both stories to completion with no page errors:
  - full 15-step at 1600×1000 and the hero story at 1440×900 and 1600×1000;
  - every step was checked for content overflowing the phone and for horizontal page scroll.
- Manual click-through at 390×844 (search → detail → book → ride → menu → preorder), with a second tab acting as the restaurant: the preorder synced across tabs.
- Five new concierge queries in offline mode.
- Live-AI path end to end against a mock model server: grounded context sent; invalid restaurant id dropped; booking action became a confirmation button.
- MCP proxy against a mock JSON-RPC server:
  - initialize + tools/call with Bearer token;
  - `book_table` without confirmation → 409;
  - unknown tool → 400.
- Deck slides 1–5 at 1440×900; slide 4 fits within the 16:9 frame.
- Not verifiable here: Unsplash images, which this sandbox's network blocks, so screenshots show the fallbacks; a real Anthropic API key; Swiggy's live MCP endpoint and OAuth.
