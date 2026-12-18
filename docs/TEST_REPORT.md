# Test report — Dineout 360 v4.1 (19 Dec 2026)

| Suite | Command | Result |
|---|---|---|
| Split Smart + Preferred by Women unit tests | `npm run test:unit` | 30 / 30 passed |
| Database access control (real migrations 0001–0003 in PGlite) | `npm run test:db` | 44 / 44 passed |
| v4 acceptance — tests 1–9, 11, 12 + Preferred by Women + consoles for all restaurants | `python3 tests/acceptance_v4.py` | 65 / 65 passed |
| Live AI + real Plan Together (mock free-AI endpoint; organiser + 2 friends in separate browsers) | `python3 tests/acceptance_live.py` | 22 / 22 passed |
| Research end-to-end — test 10 (student test → Supabase stand-in → admin dashboard) | `python3 tests/acceptance.py` | 24 / 24 passed |

## Mapping to the brief’s 12 acceptance tests

| # | Test | Covered by |
|---|---|---|
| 1 | One organiser, four friends (plus a fifth added by hand); nobody else signs in | acceptance_v4 “1 …” checks |
| 2 | ₹400 pizza shared by Aarav + Riya → ₹200 / ₹200 / ₹0 | acceptance_v4 “2 …”, money.test “Test 2” |
| 3 | Dutch: pasta for Aarav, fries for Riya + Kabir | acceptance_v4 “3 …”, money.test “Test 3” |
| 4 | ₹300 cab for two riders → ₹150 each, others ₹0 | acceptance_v4 “4 …”, money.test “Test 4” |
| 5 | Aarav pays; others owe him exactly their shares | acceptance_v4 “5 …”, money.test “Test 5” |
| 6 | Ananya’s private ₹450 limit; estimate rises to ₹520; only she sees “₹70 above your target” | acceptance_v4 “6 …” (Aarav and Riya checked on 5 screens) |
| 7 | Changing the limit reveals nothing: shared state byte-identical, no network request | acceptance_v4 “7 …” |
| 8 | Pasta Republic booking appears only in its console | acceptance_v4 “8 …”, acceptance.py “9 …” |
| 9 | Delay re-plans only pending dishes; cooking dishes keep start time | acceptance_v4 “9 …” |
| 10 | Consented events + feedback in the secure dashboard; internal sessions excluded; v4 events stored without money values | acceptance.py (24 checks) |
| 11 | Teammate modules: Food, Instamart, Scenes, Home, Dineout, late-night, filters | acceptance_v4 “11 …” |
| 12 | Full 15-step journey, 6-step hero, 5-slide deck, 5 concierge questions offline, no page errors | acceptance_v4 “12 …” |

## v4 acceptance output

```
PASS campus home opens first with Food / Instamart / Dineout / Scenes
PASS 1 “Who’s joining you?” appears after choosing a restaurant
PASS 1 “I’ll plan for everyone” is the default
PASS 1 guest list has 5 diners with stable ids
PASS 2 cart line reads “Farmhouse Pizza — shared by Aarav + Riya”
PASS 2 everyone-shared dish says so explicitly
PASS 2 ₹400 pizza: Aarav ₹200, Riya ₹200, others ₹0
PASS 3 Dutch: pasta is only Aarav’s (₹399)
PASS 3 Dutch: fries split Riya ₹99.50 / Kabir ₹99.50
PASS kitchen ticket got every approved dish once
PASS changing a dish allocation does not touch the kitchen ticket
PASS five diners default to one leg per vehicle
PASS 4 ₹300 cab: Aarav ₹150, Riya ₹150
PASS 4 non-riders owe nothing for the cab
PASS 5 split is complete and reconciles
PASS 5 every repayment goes to Aarav
PASS 5 each friend owes Aarav exactly their share
PASS 5 settlement shown in the app (copy / WhatsApp)
PASS equal split: restaurant bill divided equally (±1 paisa)
PASS custom split: Aarav treats Ananya, still reconciles
PASS W questionnaire: a second review for the same visit is refused
PASS W no gender question anywhere in booking (only the optional opt-in on the review)
PASS 1 journey completes with only the organiser using the app
PASS 6 Ananya’s estimate rises to ₹520 after her proposal
PASS 6 Ananya sees “Your estimated spend is ₹70 above your target.”
PASS 6 the shared plan holds no budget at all
PASS 6 Aarav (organiser) cannot see Ananya’s limit or warning on any screen
PASS 6 Riya cannot see Ananya’s limit or warning on any screen
PASS 7 limit change is stored only on this device
PASS 7 no shared state changed when the limit changed
PASS 7 no network request carried the change
PASS 7 organiser view still shows nothing about it
PASS 8 console follows the booked restaurant (Pasta Republic)
PASS 8 Pasta Republic queue shows the preorder
PASS 8 Trattoria Lakeside does not see it
PASS delivery orders are a separate queue
PASS every listed Dineout restaurant has a partner console
PASS a newly listed restaurant (The Terrace Table) gets its own console with the booking
PASS 9 cooking dishes keep their real start time and status
PASS 9 pending dishes move later by the delay
PASS 11 Food / Instamart / Scenes / Home / Dineout tabs render
PASS 11 late-night dining opens
PASS 11 campus home lists Food, Instamart, Dineout and Scenes
PASS 11 Dineout filters change the restaurant list
PASS W chip highlighted late at night but not switched on
PASS W main Dineout filter narrows the list to badged venues
PASS W filter drawer has the Preferred by Women toggle + one-tap explanation
PASS W explanation says no badge ≠ unsafe and data is demo
PASS W late-night filter (from v2.2) still works, now evidence-based
PASS W AI applies both rules and explains the evidence
PASS W AI gives an honest empty state when nothing qualifies
PASS W “after 11 PM” is treated as opening hours, not a booking time
PASS W badged venue shows evidence: rating, count, categories, demo label
PASS W late-night travel: closing time, distance, ride estimates, share with a friend
PASS W venue with too little feedback: no badge, neutral wording
PASS W no safety-guarantee claims
PASS W demo story runs to booking (5 steps)
PASS 12 story: Ananya sees her private warning
PASS 12 story: organiser view shows no trace of it
PASS 12 full journey ran all 15 steps to Split Smart
PASS 12 story ends with a settled split (pizza only on Aarav + Riya)
PASS 12 hero walkthrough completes (6 steps)
PASS 12 business case has 5 slides
PASS 12 concierge answers five questions offline
PASS no page errors in any test
```

## Live features output

```
PASS AI header says Live AI with the provider name
PASS free-text question answered by the live model (via server, key never in browser)
PASS reply is labelled as live AI, with cards computed by the app
PASS the AI key never reaches the browser (page, storage, health endpoint)
PASS if every provider fails, the offline planner answers and says so
PASS organiser gets a real invite link with an unguessable code
PASS simulation controls are hidden once the plan is live
PASS friend opens the link without any account
PASS organiser phone receives Riya’s join, vote and diet live
PASS a claimed guest is no longer offered to other phones
PASS a friend not on the list can add themselves; organiser sees them
PASS friends see the booking appear
PASS organiser receives Riya’s dish proposal
PASS Riya sees her dish approved by the organiser
PASS Riya sees her own share computed from the shared plan
PASS Riya’s private budget never reaches the shared plan
PASS …nor the organiser’s phone
PASS a friend’s key cannot rewrite the plan (organiser-only)
PASS a friend cannot act as another guest
PASS an unknown code returns not found
PASS malformed member operations are rejected
PASS no page errors on any phone
```

## Research end-to-end output

```
PASS 12 empty DB shows "No research data collected yet"
PASS 4 dashboard records two starts — 2
PASS 4 dashboard records one completion — 1
PASS 6 average usefulness = 3.50 from 5 and 2 — 3.50 / 5
PASS 5–6 both responses visible (n = 2)
PASS open text feedback shown
PASS findings are computed (booking-step statement present)
PASS 8 reload keeps collected research
PASS 7 anonymous API call to admin data is refused — 401 {'code': '42501', 'message': 'permission denied for function admin_research_data'}
PASS 7 signed-in non-admin is denied in the UI
PASS 7 non-admin token cannot query analytics via the API — 403 {'code': '42501', 'message': 'not authorised'}
PASS AI query text is not stored
PASS 11 internal (team) and studio sessions excluded — 2 sessions
PASS v4 events recorded (organiser mode, allocation, split, share)
PASS no money or budget values in any stored event — []
PASS 9 preorder routed to the booked restaurant — r2
PASS 9 Restaurant B console shows the ticket
PASS 9 Restaurant A console does not show it
PASS partner console shows no research data
PASS 10 delay alert goes to Restaurant B only — ["r2"]
PASS 10 customer journey shows the new ETA
PASS 10 Restaurant B console receives the delay alert
PASS delay + schedule events recorded — ai_assistant_opened, ai_query_submitted, bill_split_viewed, demo_reservation_confirmed, dish_allocation_changed, eta_delay_simulated, feedback_submitted, journey_completed, kitchen_schedule_updated, menu_item_added, menu_opened, organiser_mode_selected, payment_summary_shared, preorder_submitted, prototype_opened, research_consent_granted, reservation_started, restaurant_preorder_accepted, restaurant_selected, ride_comparison_viewed, ride_option_selected, split_mode_selected, test_abandoned, test_started
PASS no page errors
```

## Not verifiable in this sandbox
- Unsplash photos (blocked host; illustrated fallbacks shown).
- A real Supabase project and email OTP (a local stand-in running the real migrations was used).
- Real Groq/Gemini calls (this sandbox has no access to those hosts); the provider chain was tested against a mock OpenAI-compatible endpoint.
- Swiggy MCP live calls.
- Plan Together across real devices on the internet (tested across separate browser contexts against the local Supabase stand-in).
