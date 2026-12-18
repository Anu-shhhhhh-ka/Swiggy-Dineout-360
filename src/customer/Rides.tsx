import { Bike, Bus, Car, ExternalLink, Footprints, MapPin, Navigation } from 'lucide-react';
import { useState } from 'react';
import { roadKm, rideOptions, sortRides, type RideSort } from '../engine/rides';
import { estimatePerPerson } from '../engine/pricing';
import { MIN, fmtTime } from '../engine/scheduler';
import { act, activeRes, at, restaurantOf, useStore } from '../store';
import type { RideOption } from '../types';
import { Header, Sim, inr } from './ui';
import BudgetGuard from './BudgetGuard';
import { track, useTrackMount } from '../research/track';

const COLORS: Record<string, string> = { Uber: '#111', Ola: '#7cb342', Rapido: '#f9c623', BEST: '#c62828', Walk: '#5c6bc0' };
const Icon = ({ m }: { m: RideOption['mode'] }) => m === 'bike' ? <Bike size={18} /> : m === 'bus' ? <Bus size={18} /> : m === 'walk' ? <Footprints size={18} /> : <Car size={18} />;


export function departureFor(resDate: string, resTime: string, o: Pick<RideOption, 'pickupMin' | 'travelMin'>) {
  return at(resDate, resTime) - (o.pickupMin + o.travelMin + 5) * MIN;
}

export default function Rides() {
  const res = useStore((s) => activeRes(s));
  const journey = useStore((s) => s.journey);
  const loc = useStore((s) => s.locationShared);
  const [sort, setSort] = useState<RideSort>('cheapest');
  useTrackMount('ride_comparison_viewed', { restaurantId: res?.restaurantId });
  const pref = useStore((s) => s.group?.travelPref ?? null);
  const [sel, setSel] = useState<string | null>(journey?.rideId ?? pref ?? null);
  if (!res) return <div className="screen"><Header title="Compare travel" back="home" /><div className="pad">Book a table first.</div></div>;
  const r = restaurantOf(res.restaurantId)!;
  const list = sortRides(rideOptions(r, res.guests), sort);
  const chosen = list.find((o) => o.id === sel) ?? null;
  const est = estimatePerPerson(r, res.guests);
  const ride = chosen ?? est.ride!;
  const dep = departureFor(res.date, res.time, ride);
  const rideTotal = ride.totalFare * 2;

  return (
    <div className="screen" style={{ paddingBottom: 0 }}>
      <Header title="Compare travel" sub={`IIT Bombay → ${r.name} • ~${roadKm(r)} km`} back="confirmed" right={<Sim>Simulated fares</Sim>} />
      <div className="cardp" style={{ margin: 14, padding: 12 }}>
        <div className="row small"><MapPin size={14} color="var(--green)" /><b>IIT Bombay Main Gate</b></div>
        <div style={{ borderLeft: '2px dotted var(--ink-4)', height: 12, marginLeft: 6 }} />
        <div className="row small"><MapPin size={14} color="var(--red)" /><b>{r.name}</b><span className="muted">• table at {fmtTime(at(res.date, res.time))}</span></div>
      </div>
      <div className="seg" style={{ margin: '0 14px 10px' }}>{(['cheapest', 'fastest', 'convenient'] as RideSort[]).map((x) => <button key={x} className={sort === x ? 'on' : ''} onClick={() => setSort(x)}>{x === 'convenient' ? 'Most convenient' : x[0].toUpperCase() + x.slice(1)}</button>)}</div>
      <div className="col" style={{ margin: '0 14px' }}>
        {list.map((o) => (
          <button key={o.id} className={`ride ${sel === o.id ? 'on' : ''} ${o.feasible ? '' : 'off'}`} disabled={!o.feasible} onClick={() => setSel(o.id)}>
            <div className="rlogo" style={{ background: COLORS[o.provider], color: o.provider === 'Rapido' ? '#111' : '#fff' }}><Icon m={o.mode} /></div>
            <div style={{ minWidth: 0 }}>
              <div className="b" style={{ fontSize: 14 }}>{o.provider} {o.label}{o.vehicles > 1 && o.mode !== 'bus' ? ` ×${o.vehicles}` : ''}</div>
              <div className="xs muted">{o.mode === 'walk' ? '' : `Pickup ~${o.pickupMin} min • `}{o.travelMin} min ride • arrive ~{fmtTime(dep + (o.pickupMin + o.travelMin) * MIN)}</div>
              {o.note && <div className="xs" style={{ color: o.feasible ? 'var(--ink-3)' : 'var(--red)' }}>{o.note}</div>}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="b tnum">{o.totalFare ? inr(o.totalFare) : 'Free'}</div>
              <div className="xs muted tnum">{o.feasible ? (o.totalFare ? `${inr(o.perPerson)}/person` : '') : `Not for ${res.guests}`}</div>
            </div>
          </button>
        ))}
      </div>
      <div className="xs muted" style={{ margin: '8px 14px' }}>Fares are simulated estimates from a demo fare model (incl. 1.1× evening demand). We don’t book rides — choose one here and we hand off to the provider app.</div>

      <div className="sec-t">Total outing budget</div>
      <div className="cardp" style={{ margin: '0 14px' }}>
        <div className="kv"><span>Food, typical spend (after demo offer, incl. GST)</span><b>{inr(est.meal * res.guests)}</b></div>
        <div className="kv"><span>{ride.provider} {ride.label}, there and back</span><b>{inr(rideTotal)}</b></div>
        <div className="kv total"><span>Estimated outing</span><span>{inr(est.meal * res.guests + rideTotal)}</span></div>
        <div className="kv"><span className="b" style={{ color: 'var(--or-d)' }}>Per person</span><b style={{ color: 'var(--or-d)' }}>{inr((est.meal * res.guests + rideTotal) / res.guests)}</b></div>
      </div>
      <div style={{ margin: "12px 14px 0" }}><BudgetGuard surface="rides" /></div>
      <div className="toast info"><Navigation size={16} /><span>Leave IIT Bombay around <b>{fmtTime(dep)}</b> to arrive before your {fmtTime(at(res.date, res.time))} reservation.</span></div>
      <label className="cardp between" style={{ margin: '10px 14px', padding: 12 }}><span className="small"><b>Share live trip progress</b><br /><span className="muted xs">Off = you update arrival manually; we never track continuously.</span></span><input type="checkbox" checked={loc} onChange={(e) => act.set({ locationShared: e.target.checked })} /></label>

      <div className="sticky-cta">
        {chosen?.handoffUrl && <a className="btn soft block" style={{ marginBottom: 8, textDecoration: 'none' }} href={chosen.handoffUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} />Open {chosen.provider} {chosen.provider === 'Uber' ? '(destination prefilled)' : 'site'}</a>}
        <button className="btn block" disabled={!chosen} onClick={() => { track('ride_option_selected', { restaurantId: r.id, props: { provider: chosen!.provider, mode: chosen!.mode } }); act.chooseRide(chosen!, dep); act.go('menu'); }}>{chosen ? `Use ${chosen.provider} ${chosen.label} • ${inr(chosen.perPerson)}/person` : 'Select a travel option'}</button>
      </div>
    </div>
  );
}
