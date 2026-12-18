import { useEffect, useState } from 'react';
import Dashboard from './Dashboard';
import { partners } from '../partner/PartnerApp';
import { RESTAURANTS } from '../data/seed';
import { useStore } from '../store';

export default function DashListen() {
  const [k, setK] = useState(0);
  useEffect(() => { const h = (e: Event) => { window.__dashTab = (e as CustomEvent).detail; setK((x) => x + 1); }; window.addEventListener('dash-tab', h); return () => window.removeEventListener('dash-tab', h); }, []);
  // The studio console follows the restaurant the demo group booked; switchable for showing other partners.
  const activeRid = useStore((s) => s.reservations.find((r) => r.id === s.activeResId)?.restaurantId ?? null);
  const [pick, setPick] = useState<string | null>(null);
  const bookings = useStore((s) => { const m: Record<string, number> = {}; for (const r of s.reservations) if (r.status !== 'cancelled') m[r.restaurantId] = (m[r.restaurantId] ?? 0) + 1; return JSON.stringify(m); });
  const bookingsMap = JSON.parse(bookings) as Record<string, number>;
  useEffect(() => { setPick(null); }, [activeRid]); // a new booking: jump to that restaurant's console
  const rid = pick ?? activeRid ?? 'r1';
  return (
    <>
      <div className="row xs" style={{ gap: 6, marginBottom: 8 }}><span className="b muted">Partner console:</span>
        {activeRid && <button className={`chip ${rid === activeRid ? 'on' : ''}`} onClick={() => setPick(null)}>{RESTAURANTS.find((r) => r.id === activeRid)?.name} • demo group</button>}
        <select className="consel" aria-label="Partner console" value={rid} onChange={(e) => setPick(e.target.value)}>
          {partners().map((p) => { const r = RESTAURANTS.find((x) => x.id === p.rid)!; const n = bookingsMap[p.rid] ?? 0; return <option key={p.rid} value={p.rid}>{r.name}{n ? ` (${n} booking${n > 1 ? 's' : ''})` : ''}</option>; })}
        </select>
        {pick && <button className="chip" onClick={() => setPick(null)}>Follow demo group</button>}
      </div>
      <Dashboard key={k + rid} rid={rid} />
    </>
  );
}
declare global { interface Window { __dashTab?: string } }
