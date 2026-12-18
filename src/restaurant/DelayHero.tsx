// HERO: ETA-synchronised preparation, before vs after a traffic delay.
// Before = plan captured at the moment the delay was applied (store.delayCompare.before).
// After  = the live plan recomputed by the same scheduler. Dishes already cooking never move.

import { ArrowRight, Bell, ChefHat, Clock, Navigation, TrafficCone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MIN, fmtTime, snapshot, type PlanSnapshot } from '../engine/scheduler';
import { track } from '../research/track';
import { act, activeTicket, cfgFor, getState, journeyEta, ridOf, useNow, useStore } from '../store';

const STATION_COLOR: Record<string, string> = { oven: '#e0640c', stove: '#c2410c', grill: '#9a3412', cold: '#0e7490', bar: '#6d28d9' };
const short = (ms: number) => fmtTime(ms).replace(/ (AM|PM)/, '');

export function DelayButton({ small = false }: { small?: boolean }) {
  const j = useStore((s) => s.journey);
  const t = useStore((s) => activeTicket(s));
  const ok = !!j && j.status !== 'arrived' && !!t && !['rejected', 'cancelled', 'served', 'submitted'].includes(t.status);
  const why = !j ? 'Choose a ride first' : j.status === 'arrived' ? 'Group has arrived' : !t ? 'No preorder' : t.status === 'submitted' ? 'Restaurant must accept first' : '';
  return (
    <button className={`btn delay ${small ? 'sm' : ''}`} disabled={!ok} title={why} onClick={() => { track('eta_delay_simulated', { restaurantId: t ? ridOf(getState(), t) : null, props: { minutes: 12, ticket_status: t?.status ?? 'none' } }); act.delay(12); }}>
      <TrafficCone size={small ? 14 : 16} />Simulate 12-minute traffic delay
    </button>
  );
}

export default function DelayHero({ variant = 'console' }: { variant?: 'console' | 'phone' }) {
  const now = useNow();
  const cmp = useStore((s) => s.delayCompare);
  const j = useStore((s) => s.journey);
  const t = useStore((s) => activeTicket(s));
  const cfg = useStore((s) => { const tk = activeTicket(s); return cfgFor(s, tk ? ridOf(s, tk) : null); });
  const alerts = useStore((s) => s.alerts);
  const [settled, setSettled] = useState(false);
  useEffect(() => { setSettled(false); const id = setTimeout(() => setSettled(true), 80); return () => clearTimeout(id); }, [cmp?.at]);

  if (!t || !j) return <div className="hero"><div className="hh"><b>ETA-synchronised preparation</b></div><div className="pad small muted">Appears once the group has a confirmed preorder and a chosen ride.</div></div>;
  const eta = j.status === 'arrived' && j.arrivedAt ? j.arrivedAt : journeyEta(j, now);
  const after = snapshot(t, eta, now, cfg);
  const before: PlanSnapshot = cmp?.before ?? after;
  const has = !!cmp;
  const show = has && settled ? after : before; // animate solid bars from "before" to "after"
  const delta = (a: number, b: number) => Math.round((b - a) / MIN);
  const notes = has ? alerts.filter((a) => a.at >= cmp!.at && /^(eta|hold|miss)/.test(a.id)) : [];
  const custNote = notes.find((a) => a.audience === 'customer');
  const restNote = notes.find((a) => a.audience === 'restaurant' && a.id.startsWith('eta'));
  const holdNote = notes.find((a) => a.id.startsWith('hold'));
  const kept = has ? before.dishes.filter((d) => d.status !== 'queued') : [];

  const rows: [string, typeof Navigation, number, number][] = [
    ['Arrival estimate', Navigation, before.eta, after.eta],
    ['Kitchen starts', ChefHat, before.prepStart, after.prepStart],
    ['Meal ready (target)', Clock, before.targetReady, after.targetReady],
  ];

  if (variant === 'phone') return (
    <div className="hero" style={{ margin: '0 14px' }}>
      <div className="hh" style={{ padding: '10px 12px' }}><b style={{ fontSize: 13.5 }}>{has ? `Traffic delay: +${cmp!.delayMin} min` : 'Kitchen timed to your arrival'}</b><span className="sim" style={{ background: '#3a2a12', color: '#ffb36b', borderColor: '#6b4a1f' }}>Simulated</span></div>
      {rows.map(([k, I, a, b]) => (
        <div key={k} className="between" style={{ padding: '9px 12px', borderTop: '1px solid #f2f2f4', fontSize: 13 }}>
          <span className="row" style={{ gap: 6 }}><I size={14} color="var(--ink-3)" />{k}</span>
          <span className="row tnum" style={{ gap: 6 }}>{has && delta(a, b) !== 0 && <><span className="muted" style={{ textDecoration: 'line-through' }}>{short(a)}</span><ArrowRight size={12} /></>}<b>{fmtTime(b)}</b>{has && delta(a, b) !== 0 && <span className="pill red">+{delta(a, b)}</span>}</span>
        </div>))}
      {has && <div className="xs muted" style={{ padding: '0 12px 10px' }}>{kept.length ? `${kept.map((d) => d.name).join(', ')} already cooking — kept as is. ` : 'Nothing had been cooked yet, so every dish moved. '}The restaurant was notified automatically.</div>}
      <div style={{ padding: '0 12px 12px' }}><DelayButton small /></div>
    </div>
  );

  // console variant: timeline spanning both plans
  const all = [...before.dishes, ...after.dishes];
  const t0 = Math.min(...all.map((d) => d.start), before.prepStart, now) - 4 * MIN;
  const t1 = Math.max(...all.map((d) => d.end), before.eta, after.eta) + 4 * MIN;
  const x = (ms: number) => `${((ms - t0) / (t1 - t0)) * 100}%`;
  const w = (a: number, b: number) => `${Math.max(1.2, ((b - a) / (t1 - t0)) * 100)}%`;
  return (
    <div className={`hero ${has ? 'pulse' : ''}`}>
      <div className="hh">
        <div><b style={{ fontSize: 15 }}>{has ? `Before vs after: customer delayed ${cmp!.delayMin} min` : 'ETA-synchronised preparation'}</b>
          <div className="xs" style={{ color: '#c9ccd3' }}>{has ? `Applied at ${fmtTime(cmp!.at)} • only dishes not yet fired move • restaurant still controls the start` : 'Each dish is timed to finish just before the group arrives — not when it was ordered.'}</div></div>
        <DelayButton small />
      </div>
      <div className="cmp">
        <div><div className="k">{t.id}</div><div className="b" style={{ marginTop: 3 }}>{t.guests} guests • {j.rideLabel}</div><div className="xs muted">Status: {t.status}</div></div>
        {rows.map(([k, , a, b]) => (
          <div key={k}><div className="k">{k}</div>
            {has && delta(a, b) !== 0 && <div className="old tnum">{fmtTime(a)}</div>}
            <div className="new tnum">{fmtTime(b)}{has && delta(a, b) !== 0 && <span className="shift">+{delta(a, b)} min</span>}</div></div>))}
      </div>
      <div className="htl">
        <div className="overlay">
          {has && <div className="vl" style={{ left: x(before.eta), background: '#b5b8c0' }}><span style={{ background: '#9aa0aa', top: -22 }}>was {short(before.eta)}</span></div>}
          <div className="vl" style={{ left: x(show.eta), background: 'var(--red)' }}><span style={{ background: 'var(--red)', top: 'auto', bottom: -20 }}>Arrival {short(show.eta)}</span></div>
          <div className="vl" style={{ left: x(now), background: '#1b1e24' }}><span style={{ background: '#1b1e24', top: -22 }}>Now {short(now)}</span></div>
        </div>
        {show.dishes.map((d) => {
          const g = before.dishes.find((b) => b.lineId === d.lineId);
          const a2 = after.dishes.find((a) => a.lineId === d.lineId);
          const moved = g && a2 && Math.abs(g.start - a2.start) > 30_000;
          return (
            <div key={d.lineId} className="row2">
              <div style={{ minWidth: 0 }}><div className="b" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.qty}× {d.name}</div>
                <div className="xs muted">{has && g ? (moved ? <>{short(g.start)} → <b style={{ color: 'var(--ink)' }}>{short(a2!.start)}</b></> : g.status !== 'queued' ? 'already cooking — not moved' : `fires ${short(g.start)}`) : `fires ${short(d.start)} • ${d.station}`}</div></div>
              <div className="track">
                {has && g && <div className="ghost" style={{ left: x(g.start), width: w(g.start, g.end) }} />}
                <div className="solid" style={{ left: x(d.start), width: w(d.start, d.end), background: d.status === 'ready' ? 'var(--green)' : STATION_COLOR[d.station], opacity: d.status === 'queued' ? .85 : 1 }}>{Math.round((d.end - d.start) / MIN)}m</div>
              </div>
            </div>);
        })}
      </div>
      <div className="row xs muted" style={{ padding: '6px 14px 0', gap: 14 }}><span className="row" style={{ gap: 4 }}><i style={{ width: 18, height: 8, border: '1.5px dashed #b5b8c0', borderRadius: 3, display: 'inline-block' }} />plan before delay</span><span className="row" style={{ gap: 4 }}><i style={{ width: 18, height: 8, background: '#e0640c', borderRadius: 3, display: 'inline-block' }} />current plan</span><span>{fmtTime(t0)} – {fmtTime(t1)}</span></div>
      {has ? (
        <div className="notes2">
          <div className="n" style={{ background: 'var(--blue-50)' }}><div className="row b" style={{ gap: 6, marginBottom: 3 }}><Bell size={13} />Student app</div>{custNote?.text ?? 'Customer notified of new ETA.'}</div>
          <div className="n" style={{ background: 'var(--amber-50)' }}><div className="row b" style={{ gap: 6, marginBottom: 3 }}><ChefHat size={13} />Restaurant console</div>{restNote?.text ?? 'Shift below notification threshold — schedule updated silently.'}{holdNote && <div style={{ marginTop: 4, color: '#a3192b' }}>{holdNote.text}</div>}</div>
        </div>
      ) : <div className="small muted" style={{ padding: '8px 14px 14px' }}>Press <b>Simulate 12-minute traffic delay</b> to see the ETA move, unfired dishes shift, and both sides get notified.</div>}
    </div>
  );
}
