import { AlertTriangle, BarChart3, Bell, Bike, CalendarDays, ChefHat, Clock, Settings, Timer } from 'lucide-react';
import { CPDelCount, CPKitchenOrders } from '../campus/campus';
import { createContext, useContext, useState } from 'react';
import { RESTAURANTS } from '../data/seed';
import { MIN, allActiveReady, canFireItem, canFlagUnavailable, canMarkItemReady, canTicket, effectivePrep, fmtTime } from '../engine/scheduler';
import { linePrice } from '../engine/pricing';
import { act, at, cfgFor, restaurantOf, ticketEta, useNow, useStore, type State } from '../store';
import type { KitchenTicket, Station } from '../types';
import { inr } from '../customer/ui';
import DelayHero from './DelayHero';

type Tab = 'res' | 'kitchen' | 'eta' | 'insights' | 'settings' | 'delivery';
const RCtx = createContext(RESTAURANTS[0]);
const STATUS_PILL: Record<string, string> = { submitted: 'amber', accepted: 'blue', preparing: 'or', ready: 'green', served: 'gray', rejected: 'red', cancelled: 'red' };

export default function Dashboard({ compact = false, rid = 'r1', partnerView = false }: { compact?: boolean; rid?: string; partnerView?: boolean }) {
  const R = restaurantOf(rid) ?? RESTAURANTS[0];
  const [tab, setTab] = useState<Tab>(() => (window.__dashTab as Tab) ?? 'kitchen');
  const s = useStore((x) => x);
  const now = useNow();
  const myTickets = s.tickets.filter((t) => s.reservations.find((r) => r.id === t.reservationId)?.restaurantId === R.id);
  const pending = myTickets.filter((t) => t.status === 'submitted').length;
  const unacked = s.alerts.filter((a) => a.audience !== 'customer' && a.restaurantId === R.id && !a.ack).length;
  const otherRestaurant = s.activeResId && s.reservations.find((r) => r.id === s.activeResId)?.restaurantId !== R.id;

  return (
    <RCtx.Provider value={R}>
    <div className="dash" style={compact ? { minHeight: 824 } : undefined}>
      <div className="dside">
        <div className="rn">{R.name}<div className="xs" style={{ color: '#9aa0aa', fontWeight: 600 }}>{partnerView ? 'Demo partner account' : 'Partner console'} • Powai pilot</div></div>
        {([['kitchen', 'Kitchen queue', ChefHat, pending], ['eta', 'ETA sync', Timer, 0], ['res', 'Reservations', CalendarDays, 0], ['insights', 'Insights', BarChart3, 0], ['settings', 'Scheduling rules', Settings, 0], ['delivery', 'Delivery orders', Bike, CPDelCount(s, R.id)]] as const).map(([k, l, I, b]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><I size={16} />{l}{b > 0 && <span className="badge">{b}</span>}</button>
        ))}
        <div style={{ flex: 1 }} />
        <label className="xs row" style={{ color: '#c9ccd3', padding: 8, gap: 6 }}><input type="checkbox" checked={s.autoPartner} onChange={(e) => act.set({ autoPartner: e.target.checked })} />Auto-accept &amp; start on time (simulated staff)</label>
        <div className="xs" style={{ color: '#9aa0aa', padding: 8, lineHeight: 1.4 }}>Prototype partner service on demo data. Not a Swiggy system; shows only {R.name}’s bookings and alerts — never research results.</div>
      </div>
      <div className="dmain">
        <div className="between" style={{ marginBottom: 12 }}>
          <div><h2>{({ kitchen: 'Kitchen preorder queue', eta: 'Arrival-synchronised preparation', res: 'Reservations — today', insights: 'Restaurant insights', settings: 'Scheduling rules', delivery: 'Delivery & campus orders' } as const)[tab]}</h2>
            <div className="small muted">{fmtTime(now)} • {myTickets.filter((t) => ['accepted', 'preparing'].includes(t.status)).length} active tickets • {unacked} unread alerts</div></div>
          <span className="sim">Demo mode • shared local state</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: compact ? '1fr' : 'minmax(0,1fr) 260px', gap: 14 }}>
          <div style={{ minWidth: 0 }}>
            {tab === 'kitchen' && <Kitchen s={s} now={now} tickets={myTickets} />}
            {tab === 'eta' && <Eta s={s} now={now} tickets={myTickets} />}
            {tab === 'res' && <Reservations s={s} now={now} />}
            {tab === 'insights' && <Insights s={s} tickets={myTickets} />}
            {tab === 'settings' && <Rules s={s} />}
            {tab === 'delivery' && <><div className="xs muted" style={{ marginBottom: 8 }}>Campus delivery orders are a separate queue from dine-in preorders. Nothing here affects table timing.</div><CPKitchenOrders rid={R.id} /></>}
          </div>
          <Alerts s={s} compact={compact} />
        </div>
      </div>
    </div>
    </RCtx.Provider>
  );
}

function Alerts({ s, compact }: { s: State; compact: boolean }) {
  const R = useContext(RCtx);
  const list = s.alerts.filter((a) => a.audience !== 'customer' && a.restaurantId === R.id).slice(0, compact ? 4 : 12);
  return (
    <div className="col" style={{ alignContent: 'start' }}>
      <div className="b row small"><Bell size={15} />Alerts</div>
      {list.length === 0 && <div className="small muted">No alerts yet.</div>}
      {list.map((a) => (
        <div key={a.id} className={`alert ${a.level} ${a.ack ? 'acked' : ''}`}>
          <div style={{ flex: 1 }}><div>{a.text}</div><div className="xs muted">{fmtTime(a.at)}</div></div>
          {!a.ack && <button className="btn sm soft" onClick={() => act.ack(a.id)}>OK</button>}
        </div>
      ))}
    </div>
  );
}

function Kitchen({ s, now, tickets }: { s: State; now: number; tickets: KitchenTicket[] }) {
  const order = ['submitted', 'preparing', 'accepted', 'ready', 'served', 'rejected', 'cancelled'];
  const list = [...tickets].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  if (!list.length) return <div className="cardp muted">No preorders yet.</div>;
  return <div className="col" style={{ gap: 12 }}>{list.map((t) => <Ticket key={t.id} t={t} s={s} now={now} />)}</div>;
}

function Ticket({ t, s, now }: { t: KitchenTicket; s: State; now: number }) {
  const R = useContext(RCtx); const cfg = cfgFor(s, R.id);
  const [reason, setReason] = useState('Kitchen at capacity');
  const res = s.reservations.find((r) => r.id === t.reservationId)!;
  const eta = ticketEta(s, t, now);
  const live = t.reservationId === s.activeResId;
  const queued = t.items.filter((i) => i.status === 'queued');
  const suggested = queued.length ? Math.min(...queued.map((i) => i.plannedStart)) : null;
  const left = Math.round((t.targetReady - now) / MIN);
  const value = live ? s.cart.reduce((a, l) => a + linePrice(l), 0) : null;
  return (
    <div className={`ticket ${live ? 'hl' : ''}`}>
      <div className="th">
        <div><div className="row b">{t.id} <span className={`pill ${STATUS_PILL[t.status]}`}>{t.status}</span>{live && <span className="pill or">Dineout 360 group</span>}{t.version > 1 && <span className="pill gray">v{t.version}</span>}</div>
          <div className="xs muted">{res.ref} • {res.organiser} • {t.guests} guests • table {res.time}{res.table ? ` • seated ${res.table}` : ''}{value ? ` • ${inr(value)}` : ''}</div></div>
        <div className="row wrap" style={{ justifyContent: 'flex-end' }}>
          {t.status === 'submitted' && <><button className="btn sm green" onClick={() => act.accept(t.id)}>Accept</button><select className="minp" style={{ width: 150 }} value={reason} onChange={(e) => setReason(e.target.value)}><option>Kitchen at capacity</option><option>Items unavailable</option><option>Too close to closing</option></select><button className="btn sm red" onClick={() => act.reject(t.id, reason)}>Reject</button></>}
          {canTicket(t.status, 'preparing') && <button className="btn sm" onClick={() => act.startPrep(t.id)}>Start preparation</button>}
          {t.status === 'preparing' && <button className="btn sm green" disabled={!allActiveReady(t)} onClick={() => act.orderReady(t.id)}>Mark order ready</button>}
          {t.status === 'ready' && <button className="btn sm dark" onClick={() => act.served(t.id)}>Served</button>}
          {['accepted', 'preparing'].includes(t.status) && <button className="btn sm soft" onClick={() => act.kitchenDelay(t.id, 10)}>Send delay +10</button>}
        </div>
      </div>
      <div className="row wrap small" style={{ padding: '8px 12px', gap: 16, borderBottom: '1px solid var(--line)' }}>
        <span><span className="muted">Customer ETA</span> <b>{fmtTime(eta)}</b></span>
        <span><span className="muted">Target ready</span> <b>{fmtTime(t.targetReady)}</b></span>
        <span><span className="muted">Suggested start</span> <b>{suggested ? fmtTime(suggested) : '—'}</b></span>
        <span><span className="muted">Readiness in</span> <b className={left < 0 ? '' : ''}>{left >= 0 ? `${left} min` : `${-left} min past`}</b></span>
        <span className={`pill ${t.feasibility === 'on_track' ? 'green' : t.feasibility === 'tight' ? 'amber' : 'red'}`}>{t.feasibility === 'on_track' ? 'On track' : t.feasibility === 'tight' ? 'Start soon' : `May miss window • ~${fmtTime(t.projectedReady)}`}</span>
      </div>
      {t.items.map((i) => (
        <div key={i.lineId} className="titem">
          <div style={{ minWidth: 0 }}><div className="b">{i.qty} × {i.name}</div><div className="xs muted">{i.station}{i.mods ? ` • ${i.mods}` : ''}</div></div>
          <div className="xs"><label className="row" style={{ gap: 4 }}>Prep <input className="minp" type="number" min={1} value={i.prepMin} disabled={i.status === 'ready' || i.status === 'served'} onChange={(e) => act.editPrep(t.id, i.lineId, Number(e.target.value))} />m</label>{cfg.loadFactor > 0 && i.status === 'queued' && <div className="muted">{effectivePrep(i, cfg)}m at load</div>}</div>
          <div className="xs">{i.status === 'queued' ? <>Fire at <b>{fmtTime(i.plannedStart)}</b></> : i.status === 'cooking' ? <>Started {fmtTime(i.startedAt!)} • {Math.max(0, Math.round((i.startedAt! + i.prepMin * MIN - now) / MIN))}m left</> : i.status === 'ready' ? <>Ready {fmtTime(i.readyAt!)}</> : <span className="pill red">{i.status}</span>}</div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            {canFireItem(t, i) && <button className="btn sm soft" onClick={() => act.fireItem(t.id, i.lineId)}>Fire now</button>}
            {canMarkItemReady(t, i) && <button className="btn sm green" onClick={() => act.itemReady(t.id, i.lineId)}>Ready</button>}
            {canFlagUnavailable(t, i) && <button className="btn sm soft" title="Flag unavailable" onClick={() => act.unavailable(t.id, i.lineId)}>86</button>}
          </div>
        </div>
      ))}
    </div>
  );
}

const COLORS: Record<Station, string> = { oven: '#e0640c', stove: '#c2410c', grill: '#9a3412', cold: '#0e7490', bar: '#6d28d9' };

function Eta({ s, now, tickets }: { s: State; now: number; tickets: KitchenTicket[] }) {
  const R = useContext(RCtx); const cfg = cfgFor(s, R.id);
  const active = tickets.filter((t) => ['submitted', 'accepted', 'preparing', 'ready'].includes(t.status));
  const live = active.find((t) => t.reservationId === s.activeResId) ?? active[0];
  if (!live) return <div className="cardp muted">No active preorders to coordinate.</div>;
  const eta = ticketEta(s, live, now);
  const span0 = Math.min(now - 5 * MIN, ...live.items.map((i) => i.startedAt ?? i.plannedStart)) ;
  const span1 = Math.max(eta, live.projectedReady) + 10 * MIN;
  const x = (ms: number) => `${((ms - span0) / (span1 - span0)) * 100}%`;
  const w = (a: number, b: number) => `${Math.max(1.5, ((b - a) / (span1 - span0)) * 100)}%`;
  const gap = Math.round((eta - live.projectedReady) / MIN);
  if (live.reservationId === s.activeResId && s.journey) return (
    <div className="col" style={{ gap: 12 }}>
      <DelayHero />
      <div className="cardp small">
        <div className="b" style={{ marginBottom: 4 }}>How the plan is computed</div>
        Start = target ready − prep × (1 + 0.4 × kitchen load); target ready = arrival − {cfg.readyBufferMin} min. Stations run in parallel within their capacity; dishes that hold worst get the slot nearest arrival. Nothing cooks before the restaurant accepts and the chef taps Start. Dishes already cooking are never restarted or paused. Both sides are notified when the ETA shifts ≥ {cfg.notifyThresholdMin} min.
        {s.journey.status !== 'arrived' && <div className="row" style={{ marginTop: 10 }}><button className="btn sm soft" onClick={() => act.delay(-5)}>Customer 5 min earlier</button></div>}
      </div>
    </div>
  );
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="grid3">
        <div className="kpi"><div className="l">Customer arrival ETA</div><div className="v">{fmtTime(eta)}</div><div className="xs muted">{s.journey && live.reservationId === s.activeResId ? `${s.journey.rideLabel}${s.journey.delayMin ? ` • +${s.journey.delayMin} min delay` : ''}` : 'Reservation time'}</div></div>
        <div className="kpi"><div className="l">Kitchen completion ETA</div><div className="v">{fmtTime(live.projectedReady)}</div><div className="xs muted">Target {fmtTime(live.targetReady)} ({cfg.readyBufferMin} min buffer)</div></div>
        <div className="kpi"><div className="l">Gap</div><div className="v" style={{ color: gap < 0 ? 'var(--red)' : gap > 12 ? 'var(--amber)' : 'var(--green)' }}>{gap >= 0 ? `${gap} min early` : `${-gap} min late`}</div><div className="xs muted">{gap < 0 ? 'Food after guests are seated' : gap > 12 ? 'Food may wait — check hold times' : 'Within readiness window'}</div></div>
      </div>
      <div className="gantt">
        <div className="small b" style={{ marginBottom: 36 }}>{live.id} — dish timeline</div>
        <div style={{ position: 'relative' }}>
          {[['Now', now, '#1b1e24'], ['Target ready', live.targetReady, 'var(--blue)'], ['Customer ETA', eta, 'var(--red)']].map(([l, ms, c]) => (
            <div key={l as string} className="vline" style={{ left: x(ms as number), background: c as string }}><span className="vlab" style={{ background: c as string, top: l === 'Target ready' ? -34 : -18 }}>{l} {fmtTime(ms as number).replace(/ (AM|PM)/, '')}</span></div>
          ))}
          <div style={{ height: 16 }} />
          {live.items.filter((i) => i.status !== 'unavailable').map((i) => {
            const st = i.startedAt ?? Math.max(i.plannedStart, now);
            const en = i.readyAt ?? st + (i.status === 'queued' ? effectivePrep(i, cfg) : i.prepMin) * MIN;
            const bg = i.status === 'ready' || i.status === 'served' ? 'var(--green)' : i.status === 'cooking' ? COLORS[i.station] : '#9aa0aa';
            return <div key={i.lineId} className="lane"><div className="blk" style={{ left: x(st), width: w(st, en), background: bg, opacity: i.status === 'queued' ? .75 : 1, border: i.status === 'queued' ? '1.5px dashed #fff' : undefined }}>{i.qty}× {i.name} • {i.prepMin}m</div></div>;
          })}
        </div>
        <div className="between xs muted" style={{ marginTop: 6 }}><span>{fmtTime(span0)}</span><span className="row" style={{ gap: 10 }}><span>▬ planned (dashed)</span><span style={{ color: '#e0640c' }}>▬ cooking</span><span style={{ color: 'var(--green)' }}>▬ ready</span></span><span>{fmtTime(span1)}</span></div>
      </div>
      <div className="cardp small">
        <div className="b" style={{ marginBottom: 4 }}>How the plan is computed</div>
        Each dish’s start = target ready − prep time × (1 + 0.4 × kitchen load). Dishes on different stations run in parallel; a station runs at most its capacity at once; dishes that hold worst get the slot closest to arrival and overflow is stacked earlier. Dishes already cooking are never restarted or paused — only unfired dishes move when the ETA changes. Restaurant notified when ETA shifts ≥ {cfg.notifyThresholdMin} min.
        {s.journey && live.reservationId === s.activeResId && s.journey.status !== 'arrived' && <div className="row" style={{ marginTop: 10 }}><button className="btn sm" onClick={() => act.delay(15)}>Simulate customer delayed 15 min</button><button className="btn sm soft" onClick={() => act.delay(-5)}>Customer 5 min earlier</button></div>}
      </div>
    </div>
  );
}

function Reservations({ s, now }: { s: State; now: number }) {
  const R = useContext(RCtx);
  const list = s.reservations.filter((r) => r.restaurantId === R.id).sort((a, b) => a.time.localeCompare(b.time));
  return (
    <div className="card" style={{ overflowX: 'auto' }}>
      <table className="t">
        <thead><tr><th>Time</th><th>Ref</th><th>Guest</th><th>Pax</th><th>Status</th><th>Preorder</th><th>Expected</th></tr></thead>
        <tbody>{list.map((r) => { const t = s.tickets.find((x) => x.reservationId === r.id); const live = r.id === s.activeResId; return (
          <tr key={r.id} className={live ? 'hl' : ''}><td className="b">{r.time}</td><td className="tnum">{r.ref}</td><td>{r.organiser}<div className="xs muted">{r.source}</div></td><td>{r.guests}</td>
            <td><span className={`pill ${r.status === 'checked_in' ? 'green' : 'blue'}`}>{r.status.replace('_', ' ')}{r.table ? ` • ${r.table}` : ''}</span></td>
            <td>{t ? <span className={`pill ${STATUS_PILL[t.status]}`}>{t.status}</span> : <span className="muted">—</span>}</td>
            <td>{live && s.journey ? (s.journey.status === 'arrived' ? 'Arrived' : fmtTime(t ? ticketEta(s, t, now) : at(r.date, r.time))) : r.status === 'checked_in' ? 'Seated' : fmtTime(at(r.date, r.time))}</td></tr>); })}</tbody>
      </table>
    </div>
  );
}

function Insights({ s, tickets }: { s: State; tickets: KitchenTicket[] }) {
  const R = useContext(RCtx);
  const resToday = s.reservations.filter((r) => r.restaurantId === R.id);
  const accepted = tickets.filter((t) => !['submitted', 'rejected', 'cancelled'].includes(t.status)).length;
  const liveT = tickets.find((t) => t.reservationId === s.activeResId);
  const firstDish = liveT && s.journey?.arrivedAt ? Math.min(...liveT.items.filter((i) => i.readyAt).map((i) => i.readyAt!)) : null;
  const arrToDish = firstDish && s.journey?.arrivedAt ? Math.max(0, Math.round((firstDish - s.journey.arrivedAt) / MIN)) : null;
  const live = [
    ['Preorder adoption (today)', `${Math.round((tickets.length / Math.max(resToday.length, 1)) * 100)}%`, `${tickets.length} of ${resToday.length} reservations`],
    ['Preorders accepted', String(accepted), `${tickets.filter((t) => t.status === 'rejected').length} rejected`],
    ['Arrival → first dish (demo group)', arrToDish === null ? '—' : `${arrToDish} min`, arrToDish === null ? 'After the group arrives' : 'Ready on or before seating = 0'],
    ['Delayed arrivals', String(s.journey && s.journey.delayMin > 0 ? 1 : 0), 'ETA shift ≥ threshold'],
  ];
  const seeded = [
    ['Kitchen readiness accuracy', '≥ 70%', 'dishes ready within ±5 min of arrival'],
    ['Restaurant accept time', '≤ 5 min', 'from preorder to approval'],
    ['Preorder no-show', '≤ 10%', 'of accepted preorders'],
    ['Partners still active', '≥ 6 of 10', 'after week 8'],
  ];
  const hours = [['6p', 4], ['7p', 9], ['8p', 16], ['9p', 12], ['10p', 6]] as const;
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="b small">Live from this demo session</div>
      <div className="grid4">{live.map(([l, v, n]) => <div key={l} className="kpi"><div className="l">{l}</div><div className="v">{v}</div><div className="xs muted">{n}</div></div>)}</div>
      <div className="between"><div className="b small">Pilot gates (targets, not results)</div><span className="sim">Targets — to be measured in the pilot</span></div>
      <div className="grid4">{seeded.map(([l, v, n]) => <div key={l} className="kpi" style={{ borderStyle: 'dashed' }}><div className="l">{l}</div><div className="v" style={{ color: 'var(--ink-3)' }}>{v}</div><div className="xs muted">{n}</div></div>)}</div>
      <div className="cardp"><div className="b small" style={{ marginBottom: 8 }}>Covers by hour (illustrative)</div><div className="row" style={{ alignItems: 'flex-end', gap: 14, height: 120 }}>{hours.map(([h, v]) => <div key={h} className="col" style={{ alignItems: 'center', gap: 4, flex: 1 }}><span className="xs b">{v}</span><div style={{ width: '100%', height: v * 6, background: h === '8p' ? 'var(--or)' : 'var(--or-100)', borderRadius: 6 }} /><span className="xs muted">{h}</span></div>)}</div></div>
    </div>
  );
}

function Rules({ s }: { s: State }) {
  const R = useContext(RCtx);
  const c = cfgFor(s, R.id);
  return (
    <div className="cardp col" style={{ gap: 12, maxWidth: 560 }}>
      <label className="field">Readiness buffer before arrival: {c.readyBufferMin} min<input type="range" min={0} max={15} value={c.readyBufferMin} onChange={(e) => act.config(R.id, { readyBufferMin: Number(e.target.value) })} /></label>
      <label className="field">Notify restaurant when ETA shifts by ≥ {c.notifyThresholdMin} min<input type="range" min={2} max={20} value={c.notifyThresholdMin} onChange={(e) => act.config(R.id, { notifyThresholdMin: Number(e.target.value) })} /></label>
      <label className="field">Kitchen load: {Math.round(c.loadFactor * 100)}% (adds up to 40% to prep times)<input type="range" min={0} max={1} step={0.05} value={c.loadFactor} onChange={(e) => act.config(R.id, { loadFactor: Number(e.target.value) })} /></label>
      <div className="field">Station capacity (dishes at once)<div className="row wrap">{(Object.keys(c.stationCapacity) as Station[]).map((k) => <label key={k} className="row xs" style={{ gap: 4 }}>{k}<input className="minp" type="number" min={1} max={6} value={c.stationCapacity[k]} onChange={(e) => act.config(R.id, { stationCapacity: { ...c.stationCapacity, [k]: Math.max(1, Number(e.target.value)) } })} /></label>)}</div></div>
      <label className="row small"><input type="checkbox" checked={c.autoFire} onChange={(e) => act.config(R.id, { autoFire: e.target.checked })} />After the chef starts a ticket, fire remaining dishes at their planned time</label>
      <label className="row small"><input type="checkbox" checked={c.simulateStaff} onChange={(e) => act.config(R.id, { simulateStaff: e.target.checked })} /><span>Simulate kitchen staff marking dishes ready <span className="sim">demo only</span></span></label>
      <div className="xs muted"><Clock size={11} /> Changes recalculate every open ticket immediately.</div>
    </div>
  );
}
