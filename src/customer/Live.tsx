import { Bell, Car, CheckCircle2, ChefHat, MapPin, MessageCircle, Phone, Plus, Receipt, Send, Star } from 'lucide-react';
import { useState } from 'react';
import { MENUS } from '../data/seed';
import { MIN, fmtTime } from '../engine/scheduler';
import { linePrice } from '../engine/pricing';
import { fmt, toPaise } from '../engine/money';
import { billLines, guestsOf, nameMap, planSplit } from '../plan';
import { act, activeRes, activeTicket, journeyEta, restaurantOf, setState, simNow, useNow, useStore } from '../store';
import type { Feedback } from '../types';
import { Header, Sim, inr } from './ui';
import DelayHero from '../restaurant/DelayHero';
import BudgetGuard from './BudgetGuard';
import { VenueReviewForm } from './WomenPref';

const ITEM_LABEL = { queued: 'Scheduled', cooking: 'Cooking', ready: 'Ready', served: 'Served', unavailable: 'Unavailable' } as const;
const ITEM_PILL = { queued: 'gray', cooking: 'amber', ready: 'green', served: 'green', unavailable: 'red' } as const;

export default function Live() {
  const now = useNow();
  const res = useStore((s) => activeRes(s));
  const j = useStore((s) => s.journey);
  const t = useStore((s) => activeTicket(s));
  const alerts = useStore((s) => s.alerts.filter((a) => a.audience !== 'restaurant' && !a.ack).slice(0, 3));
  const cart = useStore((s) => s.cart);
  if (!res) return <div className="screen"><Header title="My outing" back="home" /><div className="cardp" style={{ margin: 14 }}><div className="b">No outing planned yet</div><div className="small muted">Ask Swiggy AI to plan one.</div><button className="btn block" style={{ marginTop: 10 }} onClick={() => act.go('ai')}>Plan with Swiggy AI</button></div></div>;
  const r = restaurantOf(res.restaurantId)!;
  const eta = j ? (j.status === 'arrived' ? j.arrivedAt! : journeyEta(j, now)) : null;
  const arrived = j?.status === 'arrived';
  const started = !!j?.startedAt;
  const totalTrip = j ? (j.pickupMin + j.travelMin + j.delayMin) * MIN : 1;
  const prog = j?.startedAt ? Math.min(1, (now - j.startedAt) / totalTrip) : 0;
  const queuedStarts = t?.items.filter((i) => i.status === 'queued').map((i) => i.plannedStart) ?? [];
  const planStart = queuedStarts.length ? Math.min(...queuedStarts) : null;

  const stages: [string, 'done' | 'now' | '', string?][] = [
    ['Reservation confirmed', 'done', `${res.ref} • ${res.guests} guests`],
    ['Ride selected', j ? 'done' : 'now', j ? `${j.rideLabel} • ${inr(j.totalFare)}` : 'Compare travel options'],
    [t?.status === 'submitted' ? 'Preorder sent — awaiting restaurant' : 'Preorder accepted', !t ? '' : t.status === 'submitted' ? 'now' : t.status === 'rejected' ? 'now' : 'done', !t ? 'Optional — order at the table instead' : t.status === 'submitted' ? 'Waiting for the restaurant to confirm' : t.status === 'rejected' ? `Declined: ${t.rejectReason}` : 'Confirmed by restaurant'],
    ['Journey underway', arrived ? 'done' : started ? 'now' : '', started ? (j!.status === 'waiting_pickup' ? 'Waiting for pickup' : 'On the way') : j ? `Suggested departure ${fmtTime(j.plannedDeparture)}` : ''],
    ['Kitchen preparation', t?.status === 'ready' || t?.status === 'served' ? 'done' : t?.status === 'preparing' ? 'now' : '', t?.status === 'preparing' ? `${t.items.filter((i) => i.status === 'ready').length}/${t.items.filter((i) => i.status !== 'unavailable').length} dishes ready` : t?.status === 'accepted' && planStart ? `Planned start ~${fmtTime(planStart)}` : ''],
    ['Arrived', arrived ? 'done' : '', arrived ? `Checked in at ${fmtTime(j!.arrivedAt!)} • Table ${res.table ?? '—'}` : ''],
    ['Meal served', t?.status === 'served' ? 'done' : t?.status === 'ready' && arrived ? 'now' : '', ''],
  ];

  return (
    <div className="screen" style={{ paddingBottom: 40 }}>
      <Header title="Live itinerary" sub={`${r.name} • ${fmtTime(new Date(res.date + 'T' + res.time).getTime())}`} back="home" right={<Sim>Simulated journey</Sim>} />
      {j && (
        <div className="cardp" style={{ margin: 14 }}>
          <div className="between"><div><div className="xs muted b">{arrived ? 'ARRIVED' : 'ESTIMATED ARRIVAL'}</div><div style={{ fontSize: 26, fontWeight: 900, letterSpacing: -.5 }} className="tnum">{fmtTime(eta!)}</div></div>
            <div style={{ textAlign: 'right' }}><div className="row b small" style={{ justifyContent: 'flex-end' }}><Car size={15} />{j.rideLabel}</div>{j.delayMin > 0 && <span className="pill amber">+{j.delayMin} min traffic</span>}</div></div>
          {!arrived && <div className="small muted" style={{ marginTop: 2 }}>{started ? `Your arrival is estimated at ${fmtTime(eta!)}.` : `Leave around ${fmtTime(j.plannedDeparture)} to make your table.`}</div>}
          {!arrived && eta! > new Date(res.date + 'T' + res.time).getTime() + 60000 && <div className="small" style={{ color: 'var(--amber)', marginTop: 2 }}>About {Math.round((eta! - new Date(res.date + 'T' + res.time).getTime()) / MIN)} min after your table time — the restaurant can see your live ETA.</div>}
          <div className="bar" style={{ marginTop: 10 }}><div style={{ width: `${arrived ? 100 : prog * 100}%` }} /></div>
          <div className="between xs muted" style={{ marginTop: 4 }}><span><MapPin size={11} /> IIT Bombay</span><span>{r.name}</span></div>
          <div className="row" style={{ marginTop: 10 }}>
            {!started && <button className="btn sm" style={{ flex: 1 }} onClick={act.startJourney}>I’ve left — start trip</button>}
            {started && !arrived && <button className="btn sm green" style={{ flex: 1 }} onClick={act.arrive}><CheckCircle2 size={15} />I’ve arrived</button>}
            {started && !arrived && <button className="btn sm soft" onClick={() => act.delay(5)}>Running late +5</button>}
            {arrived && <button className="btn sm" style={{ flex: 1 }} onClick={() => act.go('menu')}><Plus size={14} />Add items</button>}
            {arrived && <button className="btn sm dark" style={{ flex: 1 }} onClick={() => act.go('bill')}><Receipt size={14} />Bill & split</button>}
          </div>
          {!j.manualOnly ? <div className="xs muted" style={{ marginTop: 6 }}>ETA updates from simulated trip progress. Turn off sharing anytime; you can update manually.</div> : <div className="xs muted" style={{ marginTop: 6 }}>Manual mode: we only know what you tell us — tap “Running late” to update the restaurant.</div>}
        </div>
      )}
      {j && !arrived && <DemoTime eta={eta!} started={started} />}
      {!j && <div className="pad"><button className="btn block" onClick={() => act.go('rides')}>Compare travel options</button></div>}

      {alerts.map((a) => <div key={a.id} className={`toast ${a.level}`}><Bell size={15} style={{ flex: 'none', marginTop: 1 }} /><span>{a.text}<span className="xs" style={{ display: 'block', opacity: .7 }}>{fmtTime(a.at)}</span></span></div>)}

      {j && t && !['rejected', 'submitted'].includes(t.status) && !arrived && <><div className="sec-t">Kitchen timing</div><DelayHero variant="phone" /></>}
      <div className="sec-t">Your outing</div>
      <div className="cardp tl" style={{ margin: '0 14px', paddingLeft: 36 }}>
        {stages.map(([w, c, sub]) => <div key={w} className={`st ${c}`}><div className="w">{w}</div>{sub && <div className="xs muted">{sub}</div>}</div>)}
      </div>

      {t && t.status !== 'rejected' && (
        <>
          <div className="sec-t between"><span>Preorder status</span><span className="pill blue">v{t.version} • {t.status}</span></div>
          <div className="cardp" style={{ margin: '0 14px' }}>
            {t.status === 'accepted' && planStart && <div className="toast info" style={{ margin: '0 0 8px' }}><ChefHat size={16} />Kitchen plans to begin preparing your meal at {fmtTime(planStart)}.</div>}
            {t.feasibility === 'cannot_meet' && t.status !== 'submitted' && <div className="toast warn" style={{ margin: '0 0 8px' }}>Some dishes can’t finish before you arrive — expected around {fmtTime(t.projectedReady)}. The restaurant has been notified.</div>}
            {t.items.map((i) => (
              <div key={i.lineId} className="opt">
                <div style={{ minWidth: 0 }}><div className="b small">{i.qty} × {i.name}</div><div className="xs muted">{i.status === 'cooking' && i.startedAt ? `Started ${fmtTime(i.startedAt)} • ~${Math.max(0, Math.round((i.startedAt + i.prepMin * MIN - now) / MIN))} min left` : i.status === 'queued' && t.status !== 'submitted' ? `Fires ~${fmtTime(Math.max(i.plannedStart, now))}` : i.mods || '—'}</div></div>
                <span className={`pill ${ITEM_PILL[i.status]}`}>{ITEM_LABEL[i.status]}</span>
              </div>
            ))}
            {t.items.filter((i) => i.status === 'unavailable').map((i) => { const m = MENUS[res.restaurantId].find((x) => x.id === i.itemId)!; const alts = MENUS[res.restaurantId].filter((x) => x.category === m.category && x.id !== m.id && x.available).slice(0, 2); return (
              <div key={'u' + i.lineId} className="toast warn" style={{ margin: '8px 0 0', flexDirection: 'column' }}><b>{i.name} is unavailable</b><div className="row wrap">{alts.map((a) => <button key={a.id} className="btn sm ghost" onClick={() => act.replaceUnavailable(i.lineId, a.id)}>Swap for {a.name}</button>)}<button className="btn sm soft" onClick={() => act.dropUnavailable(i.lineId)}>Remove</button></div></div>); })}
          </div>
        </>
      )}
      {t?.status === 'rejected' && <div className="pad"><button className="btn block ghost" onClick={() => act.go('menu')}>Edit & resubmit preorder</button></div>}
      {!t && j && r.preorderEnabled && !arrived && <div className="pad"><button className="btn block ghost" onClick={() => act.go('menu')}>Preorder food (optional)</button></div>}

      <div className="sec-t">Need help?</div>
      <div className="row" style={{ margin: '0 14px' }}>
        <button className="btn soft" style={{ flex: 1 }} onClick={() => setState((s) => ({ ...s, alerts: [{ id: 'call' + simNow(s), at: simNow(s), audience: 'restaurant', restaurantId: res.restaurantId, level: 'info', ack: false, text: `${res.ref}: guest requested a call-back.` }, ...s.alerts] }))}><Phone size={15} />Call restaurant</button>
        <button className="btn soft" style={{ flex: 1 }} onClick={() => setState((s) => ({ ...s, alerts: [{ id: 'msg' + simNow(s), at: simNow(s), audience: 'restaurant', restaurantId: res.restaurantId, level: 'info', ack: false, text: `${res.ref}: guest asked staff to come to the table.` }, ...s.alerts] }))}><MessageCircle size={15} />Message staff</button>
      </div>
      {cart.length > 0 && <div className="xs muted" style={{ margin: '8px 14px' }}>Preorder value so far: {inr(cart.reduce((a, l) => a + linePrice(l), 0))} before offer & tax.</div>}
    </div>
  );
}

export function Bill() {
  const s = useStore((x) => x);
  const res = activeRes(s);
  const svc = s.serviceCharge;
  const t = activeTicket(s);
  if (!res) return null;
  const r = restaurantOf(res.restaurantId)!;
  const lines = billLines(s);
  const out = planSplit(s);
  if (!out) return null;
  const b = out.restaurant;
  const names = nameMap(guestsOf(s));
  return (
    <div className="screen" style={{ paddingBottom: 40 }}>
      <Header title="Bill & split" sub={`${r.name} • ${res.ref}`} back="live" right={<Sim>Demo bill</Sim>} />
      <div className="cardp" style={{ margin: 14 }}>
        <div className="b" style={{ marginBottom: 6 }}>Itemised bill</div>
        {lines.length === 0 && <div className="small muted">No items yet — add items from the menu.</div>}
        {lines.map((l) => { const m = MENUS[r.id].find((x) => x.id === l.itemId)!; return <div key={l.id} className="kv"><span>{l.qty} × {m.name}</span><span className="tnum">{fmt(toPaise(linePrice(l)))}</span></div>; })}
        <div className="divider" />
        <div className="kv"><span>Item total</span><span className="tnum">{fmt(b.subtotal)}</span></div>
        {b.discount > 0 && <div className="kv" style={{ color: 'var(--green)' }}><span>{r.offer!.label} <Sim>illustrative</Sim></span><span className="tnum">−{fmt(b.discount)}</span></div>}
        <div className="kv"><span>GST @5%</span><span className="tnum">{fmt(b.gst)}</span></div>
        <label className="kv"><span>Service charge 10% <span className="xs muted">(optional — your choice)</span></span><span className="row"><input type="checkbox" checked={svc} onChange={(e) => act.set({ serviceCharge: e.target.checked })} /><span className="tnum">{fmt(b.service)}</span></span></label>
        <div className="kv total"><span>Restaurant bill{b.actual ? ' (final)' : ''}</span><span className="tnum">{fmt(b.total)}</span></div>
        <div className="kv muted"><span>Rides recorded — paid to the provider</span><span className="tnum">{fmt(out.transportTotal)}</span></div>
        <div className="kv total" style={{ color: 'var(--or-d)' }}><span>Total outing</span><span className="tnum">{fmt(out.grandTotal)}</span></div>
      </div>
      {b.discount > 0 && <div className="toast ok"><Star size={15} />You save {fmt(b.discount)} with the Dineout offer. No other savings are claimed.</div>}

      <div className="sec-t">Split Smart</div>
      <div className="cardp" style={{ margin: '0 14px' }}>
        <div className="xs muted" style={{ marginBottom: 6 }}>{s.split.method === 'dutch' ? 'Itemised: each person pays for their dishes and their share of shared ones; offer and tax follow item value; rides only among riders.' : s.split.method === 'equal' ? 'Equal split of the restaurant bill; rides only among riders.' : 'Custom amounts.'}</div>
        {out.people.map((p) => <div key={p.id} className="kv"><span><b>{names[p.id]}</b> <span className="xs muted">restaurant {fmt(p.restaurant)}{p.transport ? ` + rides ${fmt(p.transport)}` : ''}</span></span><b className="tnum">{fmt(p.total)}</b></div>)}
        {out.unallocated.restaurant > 0 && <div className="kv"><span className="muted">Not assigned yet</span><b className="tnum" style={{ color: 'var(--amber)' }}>{fmt(out.unallocated.restaurant)}</b></div>}
        <button className="btn block" style={{ marginTop: 10 }} onClick={() => act.go('split')}><Send size={15} />Open Split Smart — payers & reminders</button>
        <div className="xs muted" style={{ marginTop: 6 }}>Prototype generates amounts and reminder text only. It does not collect or settle money between friends.</div>
      </div>
      <div style={{ margin: '12px 14px 0' }}><BudgetGuard surface="bill" /></div>
      <div className="pad"><button className="btn dark block" onClick={() => { if (t && t.status === 'ready') act.served(t.id); act.go('done'); }}>Finish outing</button></div>
    </div>
  );
}

export function Done() {
  const fb = useStore((s) => s.feedback);
  const doneRes = useStore((s) => activeRes(s));
  const [f, setF] = useState<Feedback>(fb ?? { waiting: 0, planning: 0, affordability: 0, comment: '' });
  const Stars = ({ k, label }: { k: 'waiting' | 'planning' | 'affordability'; label: string }) => (
    <div className="between" style={{ padding: '6px 0' }}><span className="small b">{label}</span><span className="row" style={{ gap: 2 }}>{[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={`${n} stars`} onClick={() => setF({ ...f, [k]: n })}><Star size={20} color="var(--or)" fill={f[k] >= n ? 'var(--or)' : 'none'} /></button>)}</span></div>
  );
  return (
    <div className="screen">
      <div style={{ padding: '40px 20px 20px', textAlign: 'center', background: 'linear-gradient(180deg,var(--or-50),var(--bg))' }}>
        <div style={{ fontSize: 44 }}>🍽️</div>
        <div style={{ fontWeight: 900, fontSize: 22, letterSpacing: -.4, marginTop: 6 }}>Your dinner, planned from start to finish.</div>
        <div className="small muted" style={{ marginTop: 6 }}>Table, travel, food and split — in one place.</div>
      </div>
      <div className="cardp" style={{ margin: 14 }}>
        <div className="b">How did it go?</div>
        <Stars k="waiting" label="Waiting time at the restaurant" />
        <Stars k="planning" label="Ease of planning" />
        <Stars k="affordability" label="Affordability" />
        <textarea className="field" style={{ width: '100%', marginTop: 6, padding: 8, borderRadius: 10, border: '1px solid var(--line)' }} rows={2} placeholder="Anything we should fix?" value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} />
        <button className="btn block" style={{ marginTop: 8 }} disabled={!f.waiting || !f.planning || !f.affordability} onClick={() => act.set({ feedback: f })}>{fb ? 'Feedback saved ✓' : 'Submit feedback'}</button>
      </div>
      {doneRes && <VenueReviewForm r={restaurantOf(doneRes.restaurantId)!} bookingId={doneRes.id} />}
      <div className="pad"><button className="btn soft block" onClick={() => act.go('home')}>Back to Dineout</button></div>
    </div>
  );
}

import { clock, getState } from '../store';
/** The journey runs on a demo clock. Testers can move time forward instead of waiting an hour. */
function DemoTime({ eta, started }: { eta: number; started: boolean }) {
  const now = useNow();
  return (
    <div className="cardp" style={{ margin: '10px 14px 0', padding: '10px 12px', background: '#fafafb', boxShadow: 'none', border: '1px dashed var(--line)' }}>
      <div className="between"><span className="xs b muted">DEMO TIME • {fmtTime(now)}</span><span className="xs muted">skip ahead instead of waiting</span></div>
      <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
        <button className="btn sm soft" onClick={() => clock.jump(5)}>+5 min</button>
        <button className="btn sm soft" onClick={() => clock.jump(15)}>+15 min</button>
        {!started && <button className="btn sm soft" onClick={() => { const j = getState().journey; if (j) clock.jumpTo(j.plannedDeparture); }}>Jump to departure</button>}
        {started && <button className="btn sm soft" onClick={() => clock.jumpTo(eta - 60_000)}>Jump to arrival</button>}
      </div>
    </div>
  );
}
