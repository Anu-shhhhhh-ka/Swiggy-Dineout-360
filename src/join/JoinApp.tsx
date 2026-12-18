// The page a friend opens from an invite link (#/join/CODE) on their own phone. No account, no app.
// They pick their name once (one phone per guest), then can vote, set diet/arrival, propose a dish for
// themselves, see what everyone ordered and their own share, and keep a private budget on this phone.
// Everything else (booking, approving dishes, the split method, payments) stays with the organiser.

import { Check, ChefHat, Clock, Lock, Plus, RefreshCw, Users, Wallet, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { MENUS, RESTAURANTS } from '../data/seed';
import { computeSplit, describeAlloc, fmt, toPaise } from '../engine/money';
import { GST_RATE, SERVICE_RATE, estimatePerPerson, linePrice } from '../engine/pricing';
import { to12, dietLabel } from '../engine/assistant';
import { fetchPlan, fetchVersion, joinPlan, memberOf, memberOp, liveAvailable, type SharedPlan } from '../sync/planSync';
import { setMyBudget, setViewer, useMyBudget } from '../privacy/vault';
import { nameMap } from '../plan';
import { inr } from '../customer/ui';
import type { Diet } from '../types';

const codeFromUrl = () => (location.hash.match(/#\/join\/([A-Za-z0-9]{6,12})/)?.[1] ?? location.pathname.match(/\/join\/([A-Za-z0-9]{6,12})/)?.[1] ?? '').toUpperCase();

export default function JoinApp() {
  const code = codeFromUrl();
  const [plan, setPlan] = useState<{ version: number; state: SharedPlan; claimed: string[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [me, setMe] = useState(() => memberOf(code));
  const [tab, setTab] = useState<'plan' | 'food' | 'share'>('plan');
  const [busy, setBusy] = useState(false);

  const load = async () => { try { setPlan(await fetchPlan(code)); setErr(null); } catch (e) { setErr((e as Error).message); } };
  useEffect(() => { if (code && liveAvailable) load(); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // live updates: cheap version check every 2.5 s
    if (!plan) return;
    const t = setInterval(async () => { if (document.visibilityState === 'hidden') return; try { const v = await fetchVersion(code); if (v > plan.version) load(); } catch { /* keep last copy */ } }, 2500);
    return () => clearInterval(t);
  }, [plan?.version]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (me) setViewer(me.pid); }, [me]);

  const op = async (o: Record<string, unknown>) => { if (!me) return; setBusy(true); try { await memberOp(code, me, o); await load(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };

  if (!liveAvailable) return <Shell><div className="cardp"><b>Live plans aren’t set up on this deployment.</b><div className="small muted">The organiser’s app needs the shared backend (Supabase). See DEPLOY.md.</div></div></Shell>;
  if (!code) return <Shell><div className="cardp"><b>This invite link is incomplete.</b></div></Shell>;
  if (err && !plan) return <Shell><div className="cardp"><b>{/expired|not found/i.test(err) ? 'This plan has ended or the link is wrong.' : 'Couldn’t open the plan.'}</b><div className="small muted">{err}</div><button className="btn sm" style={{ marginTop: 8 }} onClick={load}><RefreshCw size={13} />Try again</button></div></Shell>;
  if (!plan) return <Shell><div className="cardp small muted">Opening the plan…</div></Shell>;

  const st = plan.state; const ps = st.group?.participants ?? []; const names = nameMap(ps);
  const org = ps.find((p) => p.isOrganiser);
  const res = st.reservation; const r = RESTAURANTS.find((x) => x.id === (res?.restaurantId ?? st.draft.restaurantId));
  const meP = me ? ps.find((p) => p.id === me.pid) : null;

  if (!me || !meP) return (
    <Shell>
      <div className="cardp">
        <div className="b" style={{ fontSize: 18 }}>{names[org?.id ?? 'p1']} invited you to plan dinner</div>
        <div className="small muted" style={{ marginTop: 4 }}>{r ? `${r.name} • ${r.area}` : 'Restaurant not decided yet'}{res ? ` • ${new Date(res.date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, ${to12(res.time)}` : ''}</div>
        {me && !meP && <div className="toast warn" style={{ margin: '10px 0 0' }}>The organiser removed you from this plan.</div>}
      </div>
      <Pick ps={ps} names={names} claimed={plan.claimed} busy={busy} onPick={async (pid, name) => { setBusy(true); try { const m = await joinPlan(code, pid, name); setMe(m); await load(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }} />
      {err && <div className="toast critical">{err}</div>}
      <div className="xs muted" style={{ padding: '0 4px' }}>No account needed. Your name is only visible to people in this plan. Personal budgets never leave your phone.</div>
    </Shell>
  );

  return (
    <Shell title={`Hi ${names[meP.id]}`} sub={`${names[org?.id ?? 'p1']}’s dinner plan`}>
      <div className="seg" role="tablist">{([['plan', 'Plan'], ['food', 'Food'], ['share', 'My share']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      {err && <div className="toast critical">{err}</div>}
      {tab === 'plan' && <PlanTab st={st} meP={meP} names={names} busy={busy} op={op} />}
      {tab === 'food' && <FoodTab st={st} me={meP.id} names={names} busy={busy} op={op} />}
      {tab === 'share' && <ShareTab st={st} me={meP.id} names={names} />}
      <div className="xs muted" style={{ textAlign: 'center' }}>Updates live from {names[org?.id ?? 'p1']}’s phone • Dineout 360 prototype — demo restaurants, no real booking or payment</div>
    </Shell>
  );
}

function Shell({ children, title = 'Dineout 360', sub = 'Plan Together' }: { children: React.ReactNode; title?: string; sub?: string }) {
  return (
    <div className="joinapp">
      <div className="jhead"><span className="logo">🍽</span><div><div className="b">{title}</div><div className="xs" style={{ opacity: .85 }}>{sub}</div></div></div>
      <div className="jbody">{children}</div>
    </div>
  );
}

function Pick({ ps, names, claimed, busy, onPick }: { ps: SharedPlan['group'] extends infer G ? G extends { participants: infer P } ? P : never : never; names: Record<string, string>; claimed: string[]; busy: boolean; onPick: (pid: string | null, name: string | null) => void }) {
  const [sel, setSel] = useState<string | null>(null); const [nm, setNm] = useState(''); const [other, setOther] = useState(false);
  const open = (ps as { id: string; isOrganiser: boolean; placeholder?: boolean }[]).filter((p) => !p.isOrganiser && !claimed.includes(p.id));
  return (
    <div className="cardp">
      <div className="b">Which one is you?</div>
      <div className="col" style={{ gap: 6, marginTop: 8 }}>
        {open.map((p) => <button key={p.id} className={`modecard ${sel === p.id ? 'on' : ''}`} onClick={() => { setSel(p.id); setOther(false); }}>{names[p.id]}{p.placeholder ? <span className="xs muted"> (name not set)</span> : ''}</button>)}
        <button className={`modecard ${other ? 'on' : ''}`} onClick={() => { setOther(true); setSel(null); }}>I’m not on the list</button>
      </div>
      {(other || (sel && (open.find((p) => p.id === sel) as { placeholder?: boolean })?.placeholder)) && <label className="field" style={{ marginTop: 8 }}>Your first name<input value={nm} maxLength={30} onChange={(e) => setNm(e.target.value)} placeholder="e.g. Riya" /></label>}
      <button className="btn block" style={{ marginTop: 10 }} disabled={busy || (!sel && !(other && nm.trim()))} onClick={() => onPick(other ? null : sel, nm.trim() || null)}>{busy ? 'Joining…' : 'Join the plan'}</button>
      {open.length === 0 && !other && <div className="xs muted" style={{ marginTop: 6 }}>Everyone on the list has already joined from their phones.</div>}
    </div>
  );
}

type P = { id: string; name: string; isOrganiser: boolean; joined: boolean; diet: Diet; vote: string | null; arrival: string };
function PlanTab({ st, meP, names, busy, op }: { st: SharedPlan; meP: P; names: Record<string, string>; busy: boolean; op: (o: Record<string, unknown>) => void }) {
  const ps = (st.group?.participants ?? []) as P[];
  const res = st.reservation;
  const short = (st.group?.shortlist?.length ? st.group.shortlist : [st.draft.restaurantId].filter(Boolean)) as string[];
  return (
    <>
      {res ? (
        <div className="cardp"><div className="row b"><Check size={16} color="var(--green)" />Table booked <span className="sim" style={{ marginLeft: 'auto' }}>Demo reservation</span></div>
          <div className="small" style={{ marginTop: 4 }}><b>{RESTAURANTS.find((r) => r.id === res.restaurantId)?.name}</b> • {new Date(res.date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, {to12(res.time)} • {res.guests} guests</div>
          {st.journey && <div className="xs muted" style={{ marginTop: 4 }}><Clock size={11} /> Travel: {st.journey.rideLabel}{st.journey.delayMin ? ` • running ${st.journey.delayMin} min late` : ''} • {st.journey.status.replace('_', ' ')}</div>}
          {st.ticket && <div className="xs muted" style={{ marginTop: 2 }}><ChefHat size={11} /> Preorder: {st.ticket.status}</div>}
        </div>
      ) : (
        <div className="cardp"><div className="b">Vote for a place</div>
          <div className="col" style={{ gap: 6, marginTop: 8 }}>
            {short.map((rid) => { const r = RESTAURANTS.find((x) => x.id === rid); if (!r) return null; const pp = estimatePerPerson(r, Math.max(ps.length, 1)); const votes = ps.filter((p) => p.vote === rid).length; return (
              <button key={rid} className={`modecard ${meP.vote === rid ? 'on' : ''}`} disabled={busy} onClick={() => op({ type: 'vote', restaurantId: rid })} data-testid={`vote-${rid}`}>
                <div className="between"><b>{r.name}</b><span className="xs">{votes} vote{votes === 1 ? '' : 's'}</span></div>
                <div className="xs muted">{r.cuisines.slice(0, 2).join(', ')} • typical ~{inr(pp.total)}/person incl. travel (estimate)</div>
              </button>); })}
          </div>
          <div className="xs muted" style={{ marginTop: 6 }}>{names[ps.find((p) => p.isOrganiser)?.id ?? 'p1']} picks the final place and books.</div>
        </div>
      )}
      <div className="cardp"><div className="b">Your preferences</div>
        <label className="field">Diet<select value={meP.diet} disabled={busy} onChange={(e) => op({ type: 'prefs', diet: e.target.value })}>{(['any', 'veg', 'jain', 'vegan', 'nonveg'] as Diet[]).map((d) => <option key={d} value={d}>{dietLabel(d)}</option>)}</select></label>
        <label className="field">I can reach by<select value={meP.arrival} disabled={busy} onChange={(e) => op({ type: 'prefs', arrival: e.target.value })}>{['19:30', '19:45', '20:00', '20:15', '20:30', '21:00'].map((t) => <option key={t} value={t}>{to12(t)}</option>)}</select></label>
      </div>
      <div className="cardp"><div className="row b"><Users size={15} />Who’s coming</div>
        {ps.map((p) => <div key={p.id} className="kv small"><span>{names[p.id]}{p.isOrganiser ? ' (organiser)' : ''}</span><span className="xs muted">{p.joined ? (p.vote ? 'voted' : 'joined') : 'organiser is managing'}</span></div>)}
      </div>
    </>
  );
}

function FoodTab({ st, me, names, busy, op }: { st: SharedPlan; me: string; names: Record<string, string>; busy: boolean; op: (o: Record<string, unknown>) => void }) {
  const rid = st.reservation?.restaurantId; const r = RESTAURANTS.find((x) => x.id === rid);
  const [cat, setCat] = useState('All');
  if (!r) return <div className="cardp small muted">Dishes open once the table is booked.</div>;
  const menu = MENUS[r.id] ?? []; const ids = (st.group?.participants ?? []).map((p) => p.id);
  const locked = !!st.ticket && !['submitted', 'rejected'].includes(st.ticket.status);
  const cats = ['All', ...Array.from(new Set(menu.map((m) => m.category)))];
  return (
    <>
      <div className="cardp"><div className="b">What’s ordered</div>
        {!st.cart.length && <div className="small muted">Nothing yet.</div>}
        {st.cart.map((l) => { const m = menu.find((x) => x.id === l.itemId); const pending = l.proposedBy && !l.approved; return (
          <div key={l.id} className="dline">
            <div className="between small"><b>{l.qty} × {m?.name ?? 'Dish'}</b><span>{inr(linePrice(l))}</span></div>
            <div className="xs muted">{describeAlloc(st.split.alloc[l.id], l.qty, (id) => names[id] ?? 'guest', ids)}{pending ? ` • proposed by ${names[l.proposedBy!]} — waiting for approval` : ''}</div>
            {pending && l.proposedBy === me && <button className="link xs" disabled={busy} onClick={() => op({ type: 'withdraw', lineId: l.id })}><X size={11} />Withdraw</button>}
          </div>); })}
      </div>
      {!r.preorderEnabled ? <div className="cardp small muted">{r.name} isn’t in the preorder pilot — you’ll order at the table.</div> : locked ? <div className="cardp small"><b>The restaurant has accepted the preorder.</b> New dishes can be added at the table.</div> : (
        <div className="cardp"><div className="b">Propose a dish for yourself</div><div className="xs muted">The organiser approves it before it goes to the kitchen. Dine-in menu and prices are demo data.</div>
          <div className="chips" style={{ margin: '8px 0', padding: 0 }}>{cats.map((c) => <button key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>)}</div>
          {menu.filter((m) => m.available && (cat === 'All' || m.category === cat)).map((m) => (
            <div key={m.id} className="kv small"><span><span className={`vg ${m.diet === 'nonveg' ? 'nv' : ''}`} /> {m.name} <span className="xs muted">{inr(m.price)}</span></span>
              <button className="btn sm soft" disabled={busy} onClick={() => op({ type: 'propose', itemId: m.id, qty: 1 })} aria-label={`Propose ${m.name}`}><Plus size={12} />Propose</button></div>))}
        </div>
      )}
    </>
  );
}

function ShareTab({ st, me, names }: { st: SharedPlan; me: string; names: Record<string, string> }) {
  const r = RESTAURANTS.find((x) => x.id === (st.reservation?.restaurantId ?? st.draft.restaurantId));
  const out = useMemo(() => {
    if (!r) return null;
    const ps = st.group?.participants ?? [];
    const lines = st.cart.filter((l) => !l.proposedBy || l.approved || l.proposedBy === me);
    const legs = st.split.legs ?? (st.journey?.totalFare ? [{ id: 'ride-1', label: st.journey.rideLabel, farePaise: toPaise(st.journey.totalFare), riders: ps.map((p) => p.id), payerId: ps[0]?.id ?? null }] : []);
    return computeSplit({ guests: ps.map((p) => ({ id: p.id, name: names[p.id] })), lines: lines.map((l) => ({ id: l.id, name: l.id, unitPaise: toPaise(linePrice(l) / Math.max(l.qty, 1)), qty: l.qty })), alloc: st.split.alloc,
      offer: r.offer ? { pct: r.offer.pct, capPaise: toPaise(r.offer.cap) } : null, gstBps: GST_RATE * 10000, serviceBps: SERVICE_RATE * 10000, serviceOn: st.serviceCharge, transport: legs,
      method: st.split.method, equalIds: st.split.equalIds ?? undefined, custom: st.split.custom, restaurantPayerId: st.split.restaurantPayerId, extraPayments: st.split.extraPayments, repayments: st.split.repayments, actualRestaurantPaise: st.split.actualPaise });
  }, [st, me, names, r]);
  const { budget } = useMyBudget();
  const [draft, setDraft] = useState('');
  if (!r || !out) return <div className="cardp small muted">Your share appears once there’s a restaurant.</div>;
  const mine = out.people.find((p) => p.id === me)!;
  const owe = out.settlements.filter((t) => t.from === me); const getBack = out.settlements.filter((t) => t.to === me);
  const est = Math.round(mine.total / 100);
  const over = budget.enabled && budget.limit ? est - budget.limit : 0;
  return (
    <>
      <div className="cardp mine" data-testid="my-share"><div className="small b">Your share so far</div><div className="b tnum" style={{ fontSize: 24 }}>{fmt(mine.total)}</div>
        <div className="xs muted">dishes {fmt(mine.restaurant)}{mine.transport ? ` + rides ${fmt(mine.transport)}` : ''} • {st.split.method === 'dutch' ? 'itemised split' : st.split.method === 'equal' ? 'equal split' : 'custom split'} set by the organiser{st.cart.some((l) => l.proposedBy === me && !l.approved) ? ' • includes your pending proposals' : ''}</div>
        {out.ready && owe.map((t, i) => <div key={i} className="kv small"><span>You pay <b>{names[t.to]}</b></span><b>{fmt(t.amountPaise)}</b></div>)}
        {out.ready && getBack.map((t, i) => <div key={i} className="kv small"><span><b>{names[t.from]}</b> pays you</span><b>{fmt(t.amountPaise)}</b></div>)}
        {!out.ready && <div className="xs muted" style={{ marginTop: 4 }}>The organiser hasn’t finished the split yet.</div>}
      </div>
      <div className={`pguard ${over > 0 ? 'over' : budget.enabled ? 'ok' : ''}`} data-private="budget">
        <div className="row b small"><Lock size={14} />Private budget <span className="pill gray" style={{ marginLeft: 'auto' }}>Only on this phone</span></div>
        {!budget.enabled ? <>
          <div className="xs muted" style={{ margin: '4px 0 8px' }}>Optional. It’s saved only on this phone — the organiser and friends never see it.</div>
          <div className="row"><input className="pg-in" inputMode="numeric" placeholder="e.g. 450" value={draft} onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))} aria-label="My outing limit in rupees" /><button className="btn sm" disabled={!Number(draft)} onClick={() => setMyBudget(me, { limit: Number(draft), enabled: true })}>Set</button></div>
        </> : <>
          <div className="between" style={{ marginTop: 6 }}><span className="small">Estimate {inr(est)}</span><span className="small">Target {inr(budget.limit!)}</span></div>
          {over > 0 ? <div className="pg-msg warn">Your estimated spend is {inr(over)} above your target.</div> : <div className="pg-msg okm">Within your target.</div>}
          <div className="row" style={{ gap: 6, marginTop: 6 }}><button className="chip" onClick={() => setMyBudget(me, { limit: budget.limit! + 50 })}>+₹50</button><button className="chip" onClick={() => setMyBudget(me, { enabled: false })}>Turn off</button></div>
        </>}
      </div>
      <div className="xs muted"><Wallet size={11} /> Amounts only — no money moves in this prototype.</div>
    </>
  );
}
