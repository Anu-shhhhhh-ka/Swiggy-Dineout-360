import { BatteryFull, ChevronRight, Signal, Wifi } from 'lucide-react';
import { fmtTime } from '../engine/scheduler';
import { activeRes, activeTicket, journeyEta, restaurantOf, useNow, useStore, type State } from '../store';
import { act } from '../store';
import AI from './AI';
import { Book, Confirmed, Group } from './GroupBook';
import Home, { Detail } from './Home';
import Live, { Bill, Done } from './Live';
import Menu from './Menu';
import Rides from './Rides';
import { to12 } from '../engine/assistant';
import Guests from './Guests';
import SplitSmart from './SplitSmart';
import { CampusRouter, CPNavGate, CPBoundary, DineHome, LateNight } from '../campus/campus';
import { guestsOf, nameMap } from '../plan';
import { setViewer, useViewer } from '../privacy/vault';
import { useSync } from '../sync/planSync';

/** Plan Together demo: every friend's phone is simulated in this one browser. The switcher picks whose
 *  device you're looking at; private data (budgets) is only ever read for that person. */
function ViewerBar() {
  const mode = useStore((s) => s.group?.mode);
  const ps = useStore((s) => guestsOf(s));
  const screen = useStore((s) => s.screen);
  const v = useViewer();
  const live = useSync();
  if (live.link) return null; // real Plan Together: every friend has their own phone
  if (mode !== 'together' || ['home', 'campus', 'late', 'ai', 'detail'].includes(screen)) return null;
  const names = nameMap(ps);
  return (
    <div className="viewerbar" role="group" aria-label="Viewing as">
      <span className="xs b">Viewing as</span>
      <select value={v} onChange={(e) => setViewer(e.target.value)} aria-label="Whose phone">
        {ps.map((p) => <option key={p.id} value={p.id}>{names[p.id]}{p.isOrganiser ? ' (organiser)' : ''}</option>)}
      </select>
      <span className="xs muted">demo: one browser plays every phone</span>
    </div>
  );
}

function nextStep(s: State, now: number) {
  const t = activeTicket(s); const j = s.journey;
  if (!j) return 'Next: choose how to travel';
  if (j.status === 'arrived') return t?.status === 'ready' ? 'Food ready — enjoy!' : 'Checked in • food on the way';
  if (t?.status === 'submitted') return 'Preorder awaiting restaurant';
  if (t?.status === 'preparing') return 'Kitchen is cooking';
  if (t?.status === 'accepted') { const q = t.items.filter((i) => i.status === 'queued').map((i) => i.plannedStart); return q.length ? `Kitchen starts ~${fmtTime(Math.min(...q))}` : 'Preorder confirmed'; }
  if (!j.startedAt) return `Leave by ${fmtTime(j.plannedDeparture)}`;
  return 'On the way';
}

/** Compact, persistent itinerary once a table is booked — always one tap from the live view. */
function ItineraryPill() {
  const now = useNow();
  const s = useStore((x) => x);
  const res = activeRes(s);
  if (!res || ['live', 'confirmed', 'done', 'campus', 'late'].includes(s.screen)) return null;
  const r = restaurantOf(res.restaurantId)!;
  const eta = s.journey ? (s.journey.arrivedAt ?? journeyEta(s.journey, now)) : null;
  return (
    <button className="itin" onClick={() => act.go('live')} aria-label="Open live itinerary">
      <span className="dot" />
      <span style={{ minWidth: 0 }}><div className="t1">{r.name} • {to12(res.time)} • {res.guests} guests</div><div className="t2">{nextStep(s, now)}</div></span>
      <span className="eta">{eta ? <>ETA<b>{fmtTime(eta).replace(/ (AM|PM)/, '')}</b></> : <ChevronRight size={16} />}</span>
    </button>
  );
}

export default function Phone({ top, overlay }: { top?: import('react').ReactNode; overlay?: import('react').ReactNode } = {}) {
  const screen = useStore((s) => s.screen);
  const now = useNow();
  const S = { home: DineHome, ai: AI, detail: Detail, guests: Guests, group: Group, book: Book, confirmed: Confirmed, rides: Rides, menu: Menu, live: Live, bill: Bill, split: SplitSmart, done: Done, late: LateNight, campus: CampusRouter }[screen] ?? Home;
  return (
    <div className="phone">
      <div className="phone-inner">
        <div className="statusbar"><span className="tnum">{fmtTime(now).replace(/ (AM|PM)/, '')}</span><span className="row" style={{ gap: 5 }}><Signal size={14} /><Wifi size={14} /><BatteryFull size={16} /></span></div>
        {top}
        <ItineraryPill />
        <ViewerBar />
        <div className="phone-scroll"><CPBoundary key={screen}><S key={screen} /></CPBoundary></div>
        <CPNavGate />
        {overlay}
      </div>
    </div>
  );
}
