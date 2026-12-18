import { AlertTriangle, Bike, Car, Check, Copy, Footprints, Gift, MessageCircle, Plus, Receipt, Trash2, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MENUS } from '../data/seed';
import { act, activeRes, getState, restaurantOf, useStore } from '../store';
import { billLines, guestsOf, legsFor, nameMap, organiserOf, planSplit } from '../plan';
import { describeAlloc, fmt, toPaise, type SplitMethod, type TransportLeg } from '../engine/money';
import { useViewer } from '../privacy/vault';
import { Header, Sim } from './ui';
import AllocPicker from './Alloc';
import BudgetGuard from './BudgetGuard';
import { track, useTrackMount } from '../research/track';
import { cpAddExpense } from '../campus/campus';

const METHODS: [SplitMethod, string, string][] = [
  ['equal', 'Equal', 'Divide the restaurant bill equally'],
  ['dutch', 'Itemised (Dutch)', 'Everyone pays for what they ate'],
  ['custom', 'Custom', 'Set amounts — treats, birthdays'],
];

/** Split Smart — works for every group booking, including when only the organiser uses the app. */
export default function SplitSmart() {
  const s = useStore((x) => x);
  const res = activeRes(s);
  const r = res ? restaurantOf(res.restaurantId) : null;
  const viewer = useViewer();
  const ps = guestsOf(s);
  const names = nameMap(ps);
  const org = organiserOf(s);
  const together = s.group?.mode === 'together';
  const me = together ? viewer : org?.id ?? 'p1';
  const canEdit = !together || me === org?.id;
  const sp = s.split;
  const out = planSplit(s);
  const [editLine, setEditLine] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  useTrackMount('bill_split_viewed', { restaurantId: res?.restaurantId, onceKey: 'bsv', props: { guests: ps.length, mode: s.group?.mode ?? 'organiser' } });
  useEffect(() => { /* nothing: amounts are never tracked */ }, []);
  if (!res || !r || !out) return <div className="screen"><Header title="Split Smart" back="home" /><div className="pad">Book a table first.</div></div>;
  const lines = billLines(s);
  const legs = legsFor(s);
  const people = ps.map((p) => ({ id: p.id, name: names[p.id] }));
  const setLegs = (fn: (l: TransportLeg[]) => TransportLeg[]) => act.splitSet({ legs: fn(legsFor(getState())) });
  const setMethod = (m: SplitMethod) => {
    const patch: Partial<typeof sp> = { method: m };
    if (m === 'custom' && !Object.keys(sp.custom).length) { const d = planSplit(getState(), 'dutch')!; patch.custom = Object.fromEntries(d.people.map((p) => [p.id, p.total])); }
    act.splitSet(patch); track('split_mode_selected', { restaurantId: r.id, props: { method: m } });
  };
  const msg = () => {
    const lines2 = out.settlements.map((t) => `${names[t.from]} → ${names[t.to]}: ${fmt(t.amountPaise)}`);
    return `${r.name} • ${new Date(res.date + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}\n` + (lines2.length ? lines2.join('\n') : 'All settled — nobody owes anything.') + `\nTotal ${fmt(out.grandTotal)} (${METHODS.find((m) => m[0] === sp.method)![1].toLowerCase()} split) — via Dineout 360 Split Smart. Amounts only; no money has been moved.`;
  };
  const share = (channel: 'copy' | 'whatsapp') => {
    if (channel === 'copy') { navigator.clipboard?.writeText(msg()).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1600); }
    act.set({ remindersSent: true });
    track('payment_summary_shared', { restaurantId: r.id, props: { channel, transfers: out.settlements.length } });
  };
  const unassignedLines = out.lines.filter((l) => l.unallocatedQty > 0);
  const mine = out.people.find((p) => p.id === me);

  return (
    <div className="screen" style={{ paddingBottom: 0 }}>
      <Header title="Split Smart" sub={`${r.name} • ${ps.length} diners`} back={s.journey?.status === 'arrived' ? 'bill' : 'confirmed'} right={<Sim>No real payments</Sim>} />

      <div className="seg" role="tablist" aria-label="Split method" style={{ margin: '12px 14px 0' }}>
        {METHODS.map(([k, l, d]) => <button key={k} role="tab" aria-selected={sp.method === k} className={sp.method === k ? 'on' : ''} disabled={!canEdit} onClick={() => setMethod(k)} title={d}>{l}</button>)}
      </div>
      <div className="xs muted" style={{ margin: '6px 14px 0' }}>{METHODS.find((m) => m[0] === sp.method)![2]}. Rides are always split only among the people who took them.</div>

      {together && !canEdit && mine && <div className="cardp mine" style={{ margin: '12px 14px 0' }}><div className="b small">Your share, {names[me]}</div><div className="b tnum" style={{ fontSize: 20 }}>{fmt(mine.total)}</div><div className="xs muted">Only {names[org!.id]} (organiser) can change the split. Your dishes are listed below.</div></div>}

      {/* Who owes what */}
      <div className="sec-t between"><span>Who owes what</span><span className="xs muted tnum">Total {fmt(out.grandTotal)}</span></div>
      <div className="cardp" style={{ margin: '0 14px', padding: '6px 12px' }}>
        {out.people.map((p) => (
          <div key={p.id} className={`srow ${p.id === me ? 'me' : ''}`} data-person={p.id}>
            <div style={{ minWidth: 0 }}>
              <div className="b">{names[p.id]}{p.id === org?.id && <span className="pill or" style={{ marginLeft: 6 }}>organiser</span>}</div>
              <div className="xs muted">{sp.method === 'dutch' ? <>dishes {fmt(p.items)}{p.discount ? ` − offer ${fmt(p.discount)}` : ''}{p.gst ? ` + GST ${fmt(p.gst)}` : ''}{p.service ? ` + service ${fmt(p.service)}` : ''}{p.adjust ? ` ${p.adjust > 0 ? '+' : '−'} bill diff ${fmt(Math.abs(p.adjust))}` : ''}</> : <>restaurant {fmt(p.restaurant)}</>}{p.transport ? ` • rides ${fmt(p.transport)}` : ' • no rides'}</div>
              {sp.method === 'custom' && canEdit && <label className="xs row" style={{ gap: 4, marginTop: 4 }}>Pays ₹<input className="amt" inputMode="decimal" value={(sp.custom[p.id] ?? 0) / 100} aria-label={`Custom amount for ${names[p.id]}`} onChange={(e) => act.splitSet({ custom: { ...sp.custom, [p.id]: toPaise(Number(e.target.value) || 0) } })} /></label>}
            </div>
            <div style={{ textAlign: 'right' }}><div className="b tnum" data-testid={`owes-${p.id}`}>{fmt(p.total)}</div>{p.paid ? <div className="xs" style={{ color: 'var(--green)' }}>paid {fmt(p.paid)}</div> : null}</div>
          </div>
        ))}
        {sp.method === 'equal' && canEdit && <div className="xs" style={{ padding: '8px 0' }}><span className="muted">Sharing the restaurant bill: </span>{ps.map((p) => { const on = (sp.equalIds ?? ps.map((x) => x.id)).includes(p.id); return <button key={p.id} className={`gchip sm ${on ? 'on' : ''}`} onClick={() => { const cur = sp.equalIds ?? ps.map((x) => x.id); const nx = on ? cur.filter((x) => x !== p.id) : [...cur, p.id]; if (nx.length) act.splitSet({ equalIds: nx }); }}>{names[p.id]}</button>; })}</div>}
        {sp.method === 'custom' && <CustomHelper names={names} ids={ps.map((p) => p.id)} diff={out.customDiff} canEdit={canEdit} />}
        {out.unallocated.restaurant > 0 && <div className="kv"><span className="muted">Not assigned yet</span><b className="tnum" style={{ color: 'var(--amber)' }}>{fmt(out.unallocated.restaurant)}</b></div>}
      </div>

      {out.issues.length > 0 && <div className="col" style={{ margin: '10px 14px 0', gap: 6 }}>{out.issues.map((i) => <div key={i} className="toast warn" style={{ margin: 0 }}><AlertTriangle size={15} />{i}</div>)}</div>}

      {/* Dishes */}
      <div className="sec-t between"><span>Dishes — who ate what</span>{unassignedLines.length > 0 && canEdit && sp.method === 'dutch' && <button className="btn sm ghost" onClick={() => { for (const l of unassignedLines) { const cur = sp.alloc[l.lineId] ?? []; const q = lines.find((x) => x.id === l.lineId)!.qty; act.alloc(l.lineId, [...cur.filter((x) => x.people.length && x.qty > 0), { qty: Math.min(l.unallocatedQty, q), people: ps.map((p) => p.id) }]); } track('dish_allocation_changed', { props: { kind: 'resolve_everyone', people_count: ps.length } }); }}>Share unassigned equally</button>}</div>
      <div className="cardp" style={{ margin: '0 14px', padding: '4px 12px' }}>
        {!lines.length && <div className="small muted" style={{ padding: '10px 0' }}>No dishes yet. Preorder from the menu, or use Equal / Custom with the final bill below.</div>}
        {lines.map((l) => { const m = MENUS[r.id].find((x) => x.id === l.itemId); const parts = sp.alloc[l.id] ?? []; const d = describeAlloc(parts, l.qty, (id) => names[id] ?? 'removed guest', ps.map((p) => p.id)); const ls = out.lines.find((x) => x.lineId === l.id); return (
          <div key={l.id} className="dline">
            <button className={`alloctag ${ls?.unallocatedQty ? 'warn' : ''}`} disabled={!canEdit} onClick={() => setEditLine(editLine === l.id ? null : l.id)} data-testid="split-alloc-tag"><b>{l.qty > 1 ? `${l.qty} × ` : ''}{m?.name ?? 'Item'}</b> — {d}{canEdit && <u>edit</u>}</button>
            {editLine === l.id && <div style={{ margin: '6px 0 4px' }}><AllocPicker qty={l.qty} parts={parts} onChange={(p) => act.alloc(l.id, p)} people={people} me={me} compact /></div>}
          </div>); })}
        <div className="xs muted" style={{ padding: '6px 0' }}>Changing who shares a dish only changes the split. The kitchen order stays exactly as sent.</div>
      </div>

      {/* Rides */}
      <div className="sec-t between"><span>Rides</span>{canEdit && <button className="btn sm ghost" onClick={() => setLegs((ls) => [...ls, { id: 'leg-' + Date.now().toString(36), label: 'Ride back', farePaise: ls[0]?.farePaise ?? 20000, riders: ls[0]?.riders ?? ps.map((p) => p.id), payerId: ls[0]?.riders[0] ?? org?.id ?? null }])}><Plus size={13} />Add a ride</button>}</div>
      <div className="col" style={{ margin: '0 14px', gap: 8 }}>
        {!legs.length && <div className="cardp small muted">No ride recorded. Walking or bus? Nothing to split. Add a ride if anyone took one.</div>}
        {legs.map((l) => (
          <div key={l.id} className="cardp leg" data-leg={l.id}>
            <div className="between">
              <div className="row b small">{/auto/i.test(l.label) ? <Bike size={15} /> : /walk/i.test(l.label) ? <Footprints size={15} /> : <Car size={15} />}{canEdit ? <input className="lbl" value={l.label} aria-label="Ride name" onChange={(e) => setLegs((ls) => ls.map((x) => (x.id === l.id ? { ...x, label: e.target.value } : x)))} /> : l.label}</div>
              <div className="row">₹<input className="amt" inputMode="decimal" disabled={!canEdit} value={l.farePaise / 100} aria-label={`Fare for ${l.label}`} onChange={(e) => setLegs((ls) => ls.map((x) => (x.id === l.id ? { ...x, farePaise: toPaise(Number(e.target.value) || 0) } : x)))} />{canEdit && <button aria-label={`Remove ${l.label}`} onClick={() => setLegs((ls) => ls.filter((x) => x.id !== l.id))}><Trash2 size={14} /></button>}</div>
            </div>
            <div className="xs muted" style={{ margin: '6px 0 4px' }}>Who rode? {l.riders.length ? `${fmt(Math.floor(l.farePaise / l.riders.length))} each` : 'nobody selected'}</div>
            <div className="row wrap" style={{ gap: 4 }}>{ps.map((p) => { const on = l.riders.includes(p.id); return <button key={p.id} disabled={!canEdit} className={`gchip sm ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setLegs((ls) => ls.map((x) => (x.id === l.id ? { ...x, riders: on ? x.riders.filter((y) => y !== p.id) : [...x.riders, p.id].sort((a, b) => ps.findIndex((q) => q.id === a) - ps.findIndex((q) => q.id === b)) } : x)))}>{names[p.id]}</button>; })}</div>
            <label className="xs row" style={{ gap: 6, marginTop: 6 }}>Paid by<select disabled={!canEdit} value={l.payerId ?? ''} onChange={(e) => setLegs((ls) => ls.map((x) => (x.id === l.id ? { ...x, payerId: e.target.value || null } : x)))}><option value="">Not paid yet</option>{ps.map((p) => <option key={p.id} value={p.id}>{names[p.id]}</option>)}</select></label>
          </div>
        ))}
      </div>

      {/* Payments */}
      <div className="sec-t">Who paid</div>
      <div className="cardp" style={{ margin: '0 14px' }}>
        <div className="kv"><span>Restaurant bill {sp.actualPaise ? '(final)' : '(estimate)'}</span><b className="tnum">{fmt(out.restaurant.total)}</b></div>
        <label className="xs row" style={{ gap: 6 }}><Receipt size={13} />Final bill from the restaurant (optional) ₹<input className="amt" inputMode="decimal" disabled={!canEdit} placeholder={String(out.restaurant.estimated / 100)} value={sp.actualPaise ? sp.actualPaise / 100 : ''} aria-label="Final bill amount" onChange={(e) => act.splitSet({ actualPaise: e.target.value ? toPaise(Number(e.target.value) || 0) : null })} /></label>
        <label className="field" style={{ marginTop: 8 }}>Who paid the restaurant?<select disabled={!canEdit} value={sp.restaurantPayerId ?? ''} onChange={(e) => act.splitSet({ restaurantPayerId: e.target.value || null })}><option value="">Not paid yet</option>{ps.map((p) => <option key={p.id} value={p.id}>{names[p.id]}</option>)}</select></label>
        {sp.extraPayments.map((x, i) => (
          <div key={i} className="row xs" style={{ gap: 6, marginTop: 6 }}>
            <select disabled={!canEdit} value={x.payerId} onChange={(e) => act.splitSet({ extraPayments: sp.extraPayments.map((y, k) => (k === i ? { ...y, payerId: e.target.value } : y)) })}>{ps.map((p) => <option key={p.id} value={p.id}>{names[p.id]}</option>)}</select>
            <span>also paid ₹</span><input className="amt" inputMode="decimal" disabled={!canEdit} value={x.amountPaise / 100} onChange={(e) => act.splitSet({ extraPayments: sp.extraPayments.map((y, k) => (k === i ? { ...y, amountPaise: toPaise(Number(e.target.value) || 0) } : y)) })} />
            {canEdit && <button aria-label="Remove payment" onClick={() => act.splitSet({ extraPayments: sp.extraPayments.filter((_, k) => k !== i) })}><Trash2 size={13} /></button>}
          </div>))}
        {canEdit && <button className="link xs" style={{ marginTop: 6 }} onClick={() => act.splitSet({ extraPayments: [...sp.extraPayments, { payerId: ps.find((p) => p.id !== sp.restaurantPayerId)?.id ?? ps[0].id, amountPaise: 0 }] })}>+ Someone else paid part of the bill</button>}
        <div className="divider" />
        <div className="xs b">Money already sent between friends</div>
        {sp.repayments.map((x) => (
          <div key={x.id} className="row xs" style={{ gap: 6, marginTop: 6 }}>
            <select disabled={!canEdit} value={x.from} onChange={(e) => act.splitSet({ repayments: sp.repayments.map((y) => (y.id === x.id ? { ...y, from: e.target.value } : y)) })}>{ps.map((p) => <option key={p.id} value={p.id}>{names[p.id]}</option>)}</select>
            <span>sent</span>
            <select disabled={!canEdit} value={x.to} onChange={(e) => act.splitSet({ repayments: sp.repayments.map((y) => (y.id === x.id ? { ...y, to: e.target.value } : y)) })}>{ps.map((p) => <option key={p.id} value={p.id}>{names[p.id]}</option>)}</select>
            <span>₹</span><input className="amt" inputMode="decimal" disabled={!canEdit} value={x.amountPaise / 100} onChange={(e) => act.splitSet({ repayments: sp.repayments.map((y) => (y.id === x.id ? { ...y, amountPaise: toPaise(Number(e.target.value) || 0) } : y)) })} />
            {canEdit && <button aria-label="Remove" onClick={() => act.splitSet({ repayments: sp.repayments.filter((y) => y.id !== x.id) })}><Trash2 size={13} /></button>}
          </div>))}
        {canEdit && <button className="link xs" style={{ marginTop: 6 }} onClick={() => act.splitSet({ repayments: [...sp.repayments, { id: 'rp' + Date.now().toString(36), from: ps[1]?.id ?? ps[0].id, to: sp.restaurantPayerId ?? ps[0].id, amountPaise: 0 }] })}>+ Record a partial payment already made</button>}
      </div>

      {/* Settle up */}
      <div className="sec-t">Settle up</div>
      <div className="cardp settle" style={{ margin: '0 14px' }}>
        {!out.ready ? <div className="small" style={{ color: 'var(--amber)' }}>Resolve the notes above to see who pays whom.</div>
          : out.settlements.length === 0 ? <div className="small row"><Check size={15} color="var(--green)" />Everyone is square.</div>
          : out.settlements.map((t, i) => <div key={i} className="kv" data-testid="transfer"><span><b>{names[t.from]}</b> pays <b>{names[t.to]}</b></span><b className="tnum">{fmt(t.amountPaise)}</b></div>)}
        {out.ready && out.settlements.length > 0 && <div className="xs muted">{out.settlements.length} payment{out.settlements.length > 1 ? 's' : ''} — the fewest needed to settle everyone.</div>}
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          <button className="btn sm" disabled={!out.ready} onClick={() => share('copy')}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy reminders'}</button>
          <a className={`btn sm soft ${!out.ready ? 'disabled' : ''}`} aria-disabled={!out.ready} href={out.ready ? `https://wa.me/?text=${encodeURIComponent(msg())}` : undefined} target="_blank" rel="noreferrer" onClick={() => out.ready && share('whatsapp')}><MessageCircle size={14} />Share on WhatsApp</a>
        </div>
        <div className="xs muted" style={{ marginTop: 8 }}>Prototype: Split Smart works out amounts and reminder text only. It doesn’t move money or confirm UPI transfers.</div>
      </div>

      <div style={{ margin: '12px 14px 0' }}><BudgetGuard surface="split" /></div>

      {mine && mine.total > 0 && (
        <div className="cardp" style={{ margin: '12px 14px 0' }}>
          <div className="row b small"><Wallet size={14} />Student Food Budget</div>
          <div className="xs muted" style={{ margin: '4px 0 8px' }}>Your weekly/monthly food tracker is separate from this outing. Nothing is added unless you choose to.</div>
          <button className="btn sm soft" disabled={saved} onClick={() => { cpAddExpense({ place: r.name, amount: Math.round(mine.total / 100), cat: 'Dineout', note: 'Added from Split Smart' }); setSaved(true); }}>{saved ? 'Added to your food budget' : `Add my share (${fmt(mine.total)}) to my food budget`}</button>
        </div>
      )}
      <div className="pad"><button className="btn block" onClick={() => act.go(s.journey?.status === 'arrived' ? 'done' : 'live')}>{s.journey?.status === 'arrived' ? 'Finish' : 'Back to my outing'}</button></div>
    </div>
  );
}

function CustomHelper({ names, ids, diff, canEdit }: { names: Record<string, string>; ids: string[]; diff: number; canEdit: boolean }) {
  const [from, setFrom] = useState(ids[0]); const [to, setTo] = useState(ids[1] ?? ids[0]);
  const sp = getState().split;
  return (
    <div className="xs" style={{ padding: '8px 0' }}>
      <div className={diff === 0 ? '' : 'b'} style={{ color: diff === 0 ? 'var(--green)' : 'var(--amber)' }}>{diff === 0 ? 'Amounts add up to the bill.' : diff > 0 ? `${fmt(diff)} still to cover` : `${fmt(-diff)} too much`}</div>
      {canEdit && <div className="row wrap" style={{ gap: 4, marginTop: 6 }}><Gift size={13} /><select value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Who treats">{ids.map((i) => <option key={i} value={i}>{names[i]}</option>)}</select> treats <select value={to} onChange={(e) => setTo(e.target.value)} aria-label="Who is treated">{ids.map((i) => <option key={i} value={i}>{names[i]}</option>)}</select>
        <button className="chip" disabled={from === to} onClick={() => { const c = { ...sp.custom }; c[from] = (c[from] ?? 0) + (c[to] ?? 0); c[to] = 0; act.splitSet({ custom: c }); }}>Apply</button>
        {diff !== 0 && <button className="chip" onClick={() => { const c = { ...sp.custom }; c[ids[0]] = Math.max(0, (c[ids[0]] ?? 0) + diff); act.splitSet({ custom: c }); }}>Put the difference on {names[ids[0]]}</button>}</div>}
    </div>
  );
}
