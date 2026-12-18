# Product event-tracking specification (v3)

Tracking runs **only** in the public student app (`/`), **only** after the visitor taps “I agree — take part”. Studio (`/studio`), partner consoles (`/partner`) and the admin dashboard never send events.

## Schema (one row in `research.events`)

| Field | Type | Notes |
|---|---|---|
| `event_id` | uuid | Generated in the browser. Unique, so a retried send is never stored twice. |
| `session_id` | uuid | New after 30 minutes of inactivity. |
| `visitor_id` | uuid | Random ID kept in localStorage. It identifies a browser, **not a verified person**. |
| `attempt_id` | uuid \| null | One challenge attempt; null while exploring freely. |
| `event_name` | text | Must be one of the names below (enforced by a CHECK constraint). |
| `screen` | text ≤30 | Current prototype screen, e.g. `menu`. |
| `restaurant_id` | text | Demo restaurant id (`r1`–`r6`) where relevant. |
| `scenario` | `challenge` \| `explore` | Demo scenario. |
| `props` | jsonb ≤1.2 KB | ≤12 flat keys; string values ≤120 characters. Only the fields listed below are ever sent. |
| `client_ts` / `received_at` | timestamptz | Server rejects client timestamps more than 24 hours off. |
| `is_internal` | bool | `?team=1`, dev builds, or a signed-in research admin → excluded from metrics. |

Session-level fields: anonymous visitor, optional cohort (UG 1–2 / UG 3+ / Master’s / PhD / other), device class (mobile / tablet / desktop), app version, internal flag.

**Never collected:** names, phone numbers, emails (except a research admin's own sign-in), precise location, IP addresses, AI chat text, or anything typed into the app. Free text exists only in the optional survey fields the student chooses to fill in.

## Events

| Event | Fired when | Metadata |
|---|---|---|
| `prototype_opened` | Consent given, and on each later session for a consented visitor | — |
| `research_consent_granted` | Taps “I agree — take part” (or consents in the feedback form) | — |
| `test_started` | Taps “Start challenge” | — |
| `test_abandoned` *(extra)* | Taps “Stop challenge” before finishing | `steps_done` |
| `ai_assistant_opened` | AI screen opens | — |
| `ai_query_submitted` | Sends a message to the AI | `kind` (parsed intent category), `source` (offline/llm), `length_bucket` — **no text** |
| `restaurant_recommended` | AI reply contains restaurant cards | `restaurant_id` (first card), `count` |
| `restaurant_selected` | Opens a restaurant, taps Book on an AI card, or locks the group choice | `via` (browse/ai_card/ai_action/group) |
| `group_created` | Opens Plan Together (once per session) | — |
| `group_vote_submitted` | A vote is cast | `simulated` (friends simulated in the demo) |
| `budget_guard_viewed` | Budget Guard is shown (once per surface and restaurant) | `surface`, `all_fit` |
| `budget_warning_shown` | Budget Guard shows someone over budget | `over_count`, `members` |
| `reservation_started` | Booking screen opens | — |
| `demo_reservation_confirmed` | Taps “Confirm demo reservation” and it succeeds — **the only event that counts as a booking** | `guests`, `time` |
| `ride_comparison_viewed` | Compare travel screen opens | — |
| `ride_option_selected` | Taps “Use …” on a ride | `provider`, `mode` |
| `menu_opened` | Menu screen opens | `at_table` |
| `menu_item_added` | Adds an item | `qty`, `customised`, `assigned` |
| `preorder_submitted` | Sends the preorder | `item_count` |
| `restaurant_preorder_accepted` | The (simulated) restaurant accepts | — |
| `eta_delay_simulated` | Taps “Simulate 12-minute traffic delay” | `minutes`, `ticket_status` |
| `kitchen_schedule_updated` | Scheduler re-times the kitchen after a delay | `shift_min`, `fired_before` |
| `journey_completed` | All four challenge steps are done: restaurant selected, demo reservation confirmed, ride selected, preorder submitted | `seconds` |
| `feedback_submitted` | Feedback saved | `answered` (number of answered questions) |
| `app_error` | Uncaught error, or a failed save | `error` (name + message, sanitised, ≤110 chars) |

## Deduplication

- **Server:** `event_id` is unique. A partial unique index keeps one copy per session and attempt of the milestones `prototype_opened`, `research_consent_granted`, `test_started`, `journey_completed`, `test_abandoned` and `feedback_submitted`.
- **Client:** keyed events such as `budget_guard_viewed` are sent once per key per session.

## Ingestion security

Events reach the database only through `public.ingest_events()` (SECURITY DEFINER):

- **Batches:** an array of 1–50 events, all from the same session and visitor.
- **Event names:** must be on the allowlist.
- **Properties:** flat key/value pairs only, with limited size.
- **Timestamps:** must be within ±24 hours of server time.
- **Rate limits:**
  - 120 events per session per minute;
  - 1,500 events per session per hour;
  - 6,000 per hour per hashed client IP, where the platform forwards one. The IP itself is never stored.
- **Feedback:** 10 submissions per session per hour.
- **Pre-survey:** 5 submissions per session per hour.

## Metric definitions

Computed in `src/research/metrics.ts`. The dashboard shows each metric's numerator, denominator and definition.

| Metric | Definition |
|---|---|
| Consented sessions | Sessions with at least one event (events exist only after consent). |
| Unique testers (approx.) | Distinct `visitor_id` with `test_started`. |
| Started / completed tests | Distinct `attempt_id` with `test_started` / with both `test_started` and `journey_completed`. |
| Completion rate | Completed attempts ÷ started attempts. |
| Median time to complete | median(`journey_completed` − `test_started`) per completed attempt. |
| Median time on experience | median(last event − first event) per session. |
| AI interactions | Count of `ai_query_submitted`. AI usage = sessions with it ÷ sessions. |
| Restaurant-selection conversion | Sessions with `restaurant_selected` ÷ sessions that used discovery (AI query, recommendation or selection). |
| Demo-booking conversion | Sessions with `demo_reservation_confirmed` ÷ sessions with `reservation_started`. |
| Booking step, of starters | Challenge sessions with `demo_reservation_confirmed` ÷ challenge sessions. |
| Ride-comparison usage | Booked sessions with `ride_comparison_viewed` ÷ booked sessions. |
| Preorder adoption | Booked sessions with `preorder_submitted` ÷ booked sessions. |
| Feature use ("do") | Sessions with the proving action ÷ sessions. Proving actions: AI = query; group = vote; budget = guard viewed; rides = option selected; preorder = submitted; ETA kitchen = delay simulated. |
| Stated favourite ("say") | Respondents naming the feature ÷ respondents answering Q3. Compared with "do" for the same respondents. |
| Feature abandonment | 1 − (sessions with start and finish events) ÷ (sessions with the start event), for AI, Plan Together, booking, rides and preorder. |
| Errors per session | `app_error` ÷ sessions. |
| Funnel | Strict, per session: a session counts at a stage only if it reached every earlier stage. "Any order" counts are shown alongside. |
| Likely to use | (Definitely + Probably) ÷ respondents answering Q2. |

Proportions in findings carry Wilson 95% intervals and a sample-size qualifier:

- n < 10: anecdotal
- n < 30: directional
- n < 100: moderate

## v4 events (Split Smart, organiser mode, private budgets)

Props never contain money, budgets, names or payment details. The database rejects keys such as `budget`, `limit`, `amount`, `total`, `paid`, `estimate`, `gap`, `name`, `phone`, `email`, `upi` (migration 0002), and the client strips them before sending.

| Event | When | Props |
|---|---|---|
| `organiser_mode_selected` | Continue on “Who’s joining you?” with I’ll plan for everyone | `guests`, `named` |
| `collaborative_mode_selected` | Continue with Plan Together, or switch after booking | `guests`, `named` / `after_booking` |
| `guest_added` | A diner is added | `placeholder`, `count` |
| `dish_allocation_changed` | Who-ate-it changed for a dish | `kind` (me/one/some/everyone/later/by_qty/custom_pct/resolve_everyone), `people_count` |
| `split_mode_selected` | Equal / itemised / custom chosen | `method` |
| `bill_split_viewed` | Split Smart opened (once per session) | `guests`, `mode` |
| `private_budget_guard_enabled` | Someone sets their own limit | `surface` |
| `budget_warning_displayed` | Their private warning appears | `surface` |
| `payment_summary_shared` | Reminders copied or shared to WhatsApp | `channel`, `transfers` |

Denominators: Split Smart adoption = sessions with `bill_split_viewed` ÷ sessions with `demo_reservation_confirmed`; organiser share = `organiser_mode_selected` ÷ (`organiser_mode_selected` + `collaborative_mode_selected`). Preferred by Women and the venue questionnaire send no events in this prototype.
