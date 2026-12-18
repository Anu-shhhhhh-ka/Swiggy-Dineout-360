import { useEffect, useState } from 'react';
import { getHealth, type Health } from '../adapters/llm';
import { mcpTool } from '../adapters/dineout';
import { PHOTO_CREDITS } from '../data/photos';

function IntegrationStatus() {
  const [h, setH] = useState<Health | null | undefined>(undefined);
  const [test, setTest] = useState<string>('');
  useEffect(() => { getHealth().then(setH); }, []);
  const row = (name: string, state: string, ok: boolean, note: string) => <tr key={name}><td><b>{name}</b></td><td><span className={`pill ${ok ? 'green' : 'amber'}`}>{state}</span></td><td>{note}</td></tr>;
  return (
    <>
      <table><thead><tr><th>Integration</th><th>Status in this session</th><th>Notes</th></tr></thead><tbody>
        {row('Swiggy AI concierge', h?.llm ? `Live (${h.model})` : 'Offline planner', !!h?.llm, h === null ? 'No server detected (static HTML or file://). Every message is labelled “Offline planner”.' : h?.llm ? 'Model answers via server/index.mjs; the app validates ids and computes all card numbers.' : 'Server running without ANTHROPIC_API_KEY.')}
        {row('Dineout MCP (search, slots, book)', h?.mcp ? 'Proxy configured' : 'Demo adapter', !!h?.mcp, h?.mcp ? 'Read tools reachable via /api/mcp/dineout. The booking UI still uses demo restaurants until response mapping is verified.' : 'Bookings are demo reservations, labelled everywhere.')}
        {row('Ride fares', 'Simulated', false, 'Formula-based estimates. Uber link pre-fills destination; Ola/Rapido open their sites. No ride is booked.')}
        {row('Preorder + kitchen console', 'Prototype partner service', false, 'Runs in the browser with shared local state. Not a Swiggy system; Dineout MCP has no kitchen API.')}
        {row('Payments / group settlement', 'Not integrated', false, 'Split Smart calculates shares in paise and generates copy/WhatsApp reminder text. No money moves; no UPI transfer is confirmed.')}
        {row('Private budgets', 'Device-local', true, 'Stored only in this browser (localStorage key d360.private.v1), never in the shared plan, analytics or the LLM context. Multi-device sync would need per-user rows behind RLS.')}
        {row('Preferred by Women', 'Demo feedback', false, 'Evidence model + badge rule are implemented; every score shown is demo feedback. Reviews submitted after an outing are stored on this device only. A live version needs verified visits, moderation and a backend.')}
        {row('Campus modules (Food, Instamart, tiffin, food budget, Scenes)', 'Simulated', false, 'Inherited from the teammate’s v2.2. Outlets, prices, plans and events are demo data; checkouts are mock.')}
        {row('Research analytics', 'Supabase (when configured)', false, '/test and /research-admin. Without VITE_SUPABASE_URL the app runs and records nothing remotely.')}
      </tbody></table>
      {h?.mcp && <p><button className="btn sm ghost" onClick={async () => { const r = await mcpTool('search_restaurants_dineout', { latitude: 19.1259, longitude: 72.9165, query: 'italian' }); setTest(JSON.stringify(r).slice(0, 400)); }}>Test Dineout MCP: search “italian” near IIT Bombay</button></p>}
      {test && <pre style={{ background: '#fff', padding: 10, borderRadius: 8, whiteSpace: 'pre-wrap' }}>{test}</pre>}
    </>
  );
}

export default function Guide() {
  return (
    <div className="page doc">
      <h1>Walkthrough, scope and limitations</h1>
      <p className="muted">Swiggy Dineout 360 is a concept prototype for Swiggy Food for Thought 2.0. It is not affiliated with or endorsed by Swiggy. Restaurant names are fictional; menus, offers, fares and pilot figures are simulated or assumptions.</p>

      <h2>Two-minute judge walkthrough (the hero)</h2>
      <p className="small muted">Open <b>Demo</b>, press <b>Start 2-min walkthrough</b>, then <b>Next</b> after each line. Record at 1920×1080 (or browser zoom 80%) so the phone and console both fit.</p>
      <table><thead><tr><th>#</th><th>On screen</th><th>Say (≈20 s each)</th></tr></thead><tbody>
        {[
          ['1', 'Live itinerary + console', 'Aarav planned dinner for four with Swiggy AI — on his own, nobody else needed the app — booked Trattoria Lakeside for 8 PM and preordered with each dish tagged to who eats it. The restaurant accepted — but nothing is cooking yet.'],
          ['2', 'ETA sync tab, 7:20 PM', 'The console times each dish from the group’s live ETA: start = arrival − prep time − 5 minutes. Alfredo starts first, drinks last.'],
          ['3', 'Simulate 12-minute traffic delay', 'Rapido shows a 12-minute delay. Before vs after: arrival 7:55 → 8:07, kitchen start 7:25 → 7:37. Every dish that hadn’t started moves; the student and the restaurant are both told.'],
          ['4', 'Kitchen queue', 'At 7:37 the chef taps Start — nothing was cooked early. The group leaves; dishes fire while they travel.'],
          ['5', 'Arrive', 'They tap I’ve arrived. The food finished just before they walked in.'],
          ['6', 'Split Smart', 'The ₹400 pizza is only on Aarav’s and Riya’s shares, the cab only on the riders’; Aarav paid, so three reminders settle everything. No money moves.'],
        ].map(([a, b, c]) => <tr key={a}><td>{a}</td><td>{b}</td><td>{c}</td></tr>)}
      </tbody></table>
      <p className="small">The <b>Full 15-step journey</b> clicks through everything: discovery, AI, Plan Together, Budget Guard, booking, ride comparison, preorder, restaurant approval, ETA sync, delay, arrival and split. Scenario 3 buttons (dish unavailable, kitchen delay) appear around the delay step.</p>

      <h2>Other demo stories</h2>
      <ul className="small">
        <li><b>Full 15-step journey</b> — campus home → AI → “Who’s joining you?” (one organiser) → booking → rides → preorder with selective sharing → switch to Plan Together → Ananya’s private budget warning (only she sees it) → kitchen sync and delay → arrival → Split Smart.</li>
        <li><b>Late night: Preferred by Women</b> — 11:40 PM; AI finds places open after midnight with the badge; open the evidence; a venue with too little feedback (no badge, neutral wording); ride estimates + share-with-a-friend; continue to booking.</li>
      </ul>

      <h2>Integration status</h2>
      <IntegrationStatus />

      <h2>Mapping to the evaluation framework</h2>
      <table><thead><tr><th>Criterion</th><th>Where it shows up</th></tr></thead><tbody>
        {[
          ['Campus insight', 'Research tab → slides 1, 3, 4. Survey findings are listed separately from assumptions; nothing is pre-filled.'],
          ['Problem–solution fit', 'Each pillar replaces a step students do in another app: group chat → Plan Together, fare apps → ride comparison, waiting → ETA-timed preorder.'],
          ['Differentiation', 'Kitchen timed to a moving group (with before/after on delay) and a per-person Budget Guard — not just a booking.'],
          ['Realistic UX', 'Swiggy-style discovery, persistent itinerary bar, guarded state transitions, confirmation before booking or rescheduling.'],
          ['Swiggy MCP use', 'Demo adapter mirrors documented Dineout tools; a real server proxy (OAuth token server-side, confirmation gate, no retries) is included.'],
          ['Commercial viability', 'Slide 4: contribution per completed booking, separated costs, break-even volume, three scenarios — negative pilot economics shown, not hidden.'],
          ['Pilot feasibility', 'Slide 5: 12-week IIT Bombay pilot with go/no-go gates tied to the model’s break-even line.'],
        ].map(([a, b]) => <tr key={a}><td><b>{a}</b></td><td>{b}</td></tr>)}
      </tbody></table>

      <h2>How the pieces work</h2>
      <ul>
        <li><b>Scheduler</b> — target ready = ETA − buffer; dishes back-scheduled per station within capacity; least hold-tolerant dishes finish nearest arrival; prep scales with kitchen load. Nothing cooks before acceptance and an explicit chef start; cooking dishes never restart or pause; ETA shifts ≥ threshold notify both sides; one ticket per reservation.</li>
        <li><b>Split Smart</b> — one engine (src/engine/money.ts) for both planning modes: integer paise, per-dish allocations (just me, any combination, everyone, later; by quantity; custom %), offer/GST/service spread by item value with deterministic largest-remainder rounding, rides split only among riders, multiple payers and partial repayments, fewest-transfers settlement. Unassigned dishes stay visible and block an itemised settlement. Changing allocations never touches the kitchen ticket.</li>
        <li><b>Private Budget Guard</b> — optional, owned by one person, stored on their device. Only the current “Viewing as” person’s limit is ever read; there is no group-level over-budget signal.</li>
        <li><b>Preferred by Women</b> — badge only with ≥ 12 opted-in reviews in 180 days, comfort ≥ 4.2/5 and ≥ 75% recommending (a proposed rule, not a safety standard). No badge means not enough or mixed feedback, never “unsafe”. Nobody is asked their gender to browse or book.</li>
        <li><b>Concierge</b> — the offline planner parses requests (party, budget, tightest all-in budget, cuisine, diet, time) and answers from structured data, showing what it checked. In live mode the model sees the same data as JSON and may only return ids, intent fields and an action; the browser drops unknown ids and computes every displayed number. Booking and rescheduling always open a confirmation step.</li>
      </ul>

      <h2>Run it</h2>
      <pre style={{ background: '#fff', padding: 12, borderRadius: 10, overflowX: 'auto' }}>{`npm install
npm run dev                 # UI only, offline planner, http://localhost:5173
npm run build:single        # one self-contained dist/index.html
# Live AI / MCP (keys stay on the server):
ANTHROPIC_API_KEY=... npm start                     # http://localhost:8787
SWIGGY_MCP_TOKEN=... ANTHROPIC_API_KEY=... npm start`}</pre>

      <h2>Known limitations</h2>
      <ul>
        <li>No shared backend for state: sync works between tabs in one browser, not across devices. Plan Together’s “Viewing as” switch simulates each friend’s phone in one browser.</li>
        <li>The campus module from the teammate’s v2.2 was recovered from a compiled build. It now lives in src/campus as plain JavaScript (React.createElement), not TypeScript.</li>
        <li>Four restaurants have partner consoles (Trattoria Lakeside, Pasta Republic, Tandoor Trail, Green Basil Kitchen), each with its own bookings, tickets, prep rules and alerts. Forno &amp; Co. and Brew Theory Café are bookable but have no console.</li>
        <li>The live LLM path was tested end-to-end against a mock model endpoint, not a real API key. The MCP proxy was tested against a mock JSON-RPC server, not Swiggy’s live endpoint, and the OAuth flow to obtain the token is not implemented.</li>
        <li>Rescheduling is demo-only: the documented Dineout MCP tool list has no modify/cancel call.</li>
        <li>Fares, travel times, offers, GST (flat 5%) and all business-model inputs are assumptions.</li>
        <li>Photos load from images.unsplash.com; offline, an illustrated fallback appears. Several dishes (drinks, desserts, some Indian dishes) use the fallback because no matching photo was sourced.</li>
      </ul>

      <h2>Photo credits</h2>
      <p className="small">Stock photography from Unsplash under the Unsplash License — shows the type of venue or dish only, not the fictional restaurants. Photographers: {Array.from(new Set(PHOTO_CREDITS.map(([, n]) => n))).join(', ')}.</p>
    </div>
  );
}
