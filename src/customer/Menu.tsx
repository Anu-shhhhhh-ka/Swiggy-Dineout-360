import { Check, Clock, Lock, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import { MENUS } from '../data/seed';
import { fmtTime } from '../engine/scheduler';
import { linePrice, modsText } from '../engine/pricing';
import { describeAlloc, type AllocPart } from '../engine/money';
import { act, activeRes, activeTicket, getState, restaurantOf, useStore } from '../store';
import { guestsOf, nameMap, organiserOf } from '../plan';
import { useViewer } from '../privacy/vault';
import type { CartLine, MenuItem } from '../types';
import { Header, Photo, Sim, Veg, inr } from './ui';
import { DISH_PHOTO } from '../data/photos';
import BudgetGuard from './BudgetGuard';
import AllocPicker, { type Who } from './Alloc';
import { track, useTrackMount } from '../research/track';
import { CPDish } from '../campus/campus';
import { declineProposal } from '../sync/planSync';

let n = 0;
type TableLine = CartLine & { alloc?: AllocPart[] };

export default function Menu() {
  const res = useStore((s) => activeRes(s));
  const cart = useStore((s) => s.cart);
  const alloc = useStore((s) => s.split.alloc);
  const ticket = useStore((s) => activeTicket(s));
  const journey = useStore((s) => s.journey);
  const mode = useStore((s) => s.group?.mode ?? 'organiser');
  const ps = useStore((s) => guestsOf(s));
  const viewer = useViewer();
  const names = nameMap(ps);
  const people: Who[] = ps.map((p) => ({ id: p.id, name: names[p.id] }));
  const org = organiserOf(getState());
  const isOrg = mode === 'organiser' || !org || org.id === viewer; // organiser mode: this is the organiser's phone
  const me = mode === 'organiser' ? org?.id ?? 'p1' : viewer;
  const [pick, setPick] = useState<MenuItem | null>(null);
  const [review, setReview] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const [tableCart, setTableCart] = useState<TableLine[]>([]);
  const [cat, setCat] = useState('All');
  const [wants, setWants] = useState<boolean | null>(null);
  useTrackMount('menu_opened', { restaurantId: res?.restaurantId, props: { at_table: journey?.status === 'arrived' } });
  if (!res) return null;
  const r = restaurantOf(res.restaurantId)!;
  const atTable = journey?.status === 'arrived';
  const locked = !atTable && !!ticket && !['submitted', 'rejected'].includes(ticket.status);
  const menu = MENUS[r.id];
  const unavailable = new Set(ticket?.items.filter((i) => i.status === 'unavailable').map((i) => i.itemId));
  const cats = ['All', ...Array.from(new Set(menu.map((m) => m.category)))];
  const lines: TableLine[] = atTable ? tableCart : cart;
  const setLines = (fn: (c: TableLine[]) => TableLine[]) => (atTable ? setTableCart(fn) : act.cart(fn));
  const partsOf = (l: TableLine) => (atTable ? l.alloc ?? [] : alloc[l.id] ?? []);
  const setParts = (l: TableLine, p: AllocPart[]) => (atTable ? setTableCart((c) => c.map((x) => (x.id === l.id ? { ...x, alloc: p } : x))) : act.alloc(l.id, p));
  const active = lines.filter((l) => !l.proposedBy || l.approved);
  const total = active.reduce((a, l) => a + linePrice(l), 0);
  const count = lines.reduce((a, l) => a + l.qty, 0);
  const qtyOf = (id: string) => lines.filter((l) => l.itemId === id).reduce((a, l) => a + l.qty, 0);
  const showMenu = atTable || wants === true || lines.length > 0 || !!ticket;
  const pending = lines.filter((l) => l.proposedBy && !l.approved);

  if (!r.preorderEnabled) return (
    <div className="screen"><Header title="Preorder" back="rides" /><div className="cardp" style={{ margin: 14 }}><div className="b">{r.name} isn’t in the preorder pilot yet.</div><div className="small muted">Your table is booked — you’ll order at the table.</div><button className="btn block" style={{ marginTop: 10 }} onClick={() => act.go('live')}>Continue to live itinerary</button></div></div>
  );

  return (
    <div className="screen" style={{ paddingBottom: 0 }}>
      <Header title={atTable ? 'Add more items' : showMenu ? 'Your preorder' : 'Preorder'} sub={`${r.name} • dine-in menu`} back={atTable ? 'live' : 'rides'} right={<Sim>Simulated menu</Sim>} />
      {!atTable && !locked && (
        <div className="cardp" style={{ margin: 14, background: 'linear-gradient(120deg,#fff,var(--or-50))' }}>
          <div className="b" style={{ fontSize: 15 }}>Would you like to preorder your food?</div>
          <div className="small muted" style={{ marginTop: 4 }}>Each dish is timed to finish close to your arrival — not when you order. The restaurant confirms before anything is cooked.</div>
          <div className="row" style={{ marginTop: 8, gap: 8 }}>
            {!showMenu && <button className="btn sm" onClick={() => setWants(true)}>Yes, preorder</button>}
            <button className="btn sm soft" onClick={() => act.go('live')}>{showMenu ? 'Skip for now' : 'No, order when I arrive'}</button>
          </div>
        </div>
      )}
      {locked && <div className="toast info"><Lock size={16} />Preorder accepted by the restaurant. To change dishes, contact staff from the live itinerary — or add items once you’re seated. You can still change who shares what in Split Smart; the kitchen order doesn’t change.</div>}
      {showMenu && <>
        <div className="xs muted" style={{ margin: '0 14px 8px' }}>Dine-in menu, prices and prep times are seeded demo data. Swiggy delivery menus are not assumed to match dine-in.</div>
        <div className="chips" style={{ marginBottom: 8 }}>{cats.map((c) => <button key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>)}</div>
        <div>
          {menu.filter((m) => cat === 'All' || m.category === cat).map((m) => {
            const off = !m.available || unavailable.has(m.id);
            return (
              <div key={m.id} className="mitem" style={{ opacity: off ? .5 : 1 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Veg nv={m.diet === 'nonveg'} />
                  <div className="b" style={{ fontSize: 15, marginTop: 4 }}>{m.name}</div>
                  <div className="b small" style={{ marginTop: 2 }}>{inr(m.price)}</div>
                  <div className="row xs muted" style={{ marginTop: 4, gap: 4 }}><Clock size={12} />Approx. {m.prepMin} min • {m.station}</div>
                  <div className="xs muted" style={{ marginTop: 4, lineHeight: 1.35 }}>{m.desc}</div>
                  {m.allergens.length > 0 && <div className="xs" style={{ marginTop: 4, color: 'var(--amber)' }}>Contains: {m.allergens.join(', ')}</div>}
                  {off && <div className="pill red" style={{ marginTop: 4 }}>Unavailable today</div>}
                </div>
                <div className="col" style={{ alignItems: 'center', gap: 0 }}>
                  <div style={{ width: 118 }}><Photo src={DISH_PHOTO[m.name] || CPDish(m)} alt={m.name} label={m.category} hue={(m.price * 7) % 360} h={104} radius={16} /></div>
                  {qtyOf(m.id) > 0 && !locked ? (
                    <div className="stepper add" style={{ padding: 0 }}><button aria-label={`One fewer ${m.name}`} onClick={() => setLines((c) => { const i = c.map((l) => l.itemId).lastIndexOf(m.id); if (i < 0) return c; const x = [...c]; if (x[i].qty > 1) x[i] = { ...x[i], qty: x[i].qty - 1, alloc: x[i].alloc }; else x.splice(i, 1); return x; })}><Minus size={14} /></button><span>{qtyOf(m.id)}</span><button aria-label={`Add ${m.name}`} onClick={() => setPick(m)}><Plus size={14} /></button></div>
                  ) : (
                    <button className="add" disabled={off || locked} onClick={() => setPick(m)} aria-label={`Add ${m.name}`}>ADD</button>
                  )}
                  {m.customisations.length > 0 && <div className="xs muted" style={{ marginTop: 4 }}>Customisable</div>}
                </div>
              </div>
            );
          })}
        </div>
      </>}

      {count > 0 && !locked && (
        <div className="sticky-cta" style={{ background: 'var(--green)', color: '#fff', border: 0 }}>
          <button className="between" style={{ width: '100%', color: '#fff' }} onClick={() => setReview(true)}>
            <span className="b">{count} item{count > 1 ? 's' : ''} • {inr(total)} <span className="xs" style={{ opacity: .85 }}>before offer & tax</span></span>
            <span className="row b">{atTable ? 'Send to kitchen' : 'Review Pre-order'} <ShoppingBag size={16} /></span>
          </button>
        </div>
      )}
      {pick && <ItemSheet m={pick} people={people} me={me} onClose={() => setPick(null)} onAdd={(l, parts) => {
        const line: TableLine = !isOrg ? { ...l, proposedBy: viewer } : l;
        if (atTable) setTableCart((c) => [...c, { ...line, alloc: parts }]);
        else { act.cart((c) => [...c, line]); act.alloc(line.id, parts); }
        setPick(null);
        track('menu_item_added', { restaurantId: r.id, props: { qty: l.qty, customised: Object.keys(l.choices).length > 0, assigned: parts.length > 0, proposal: !isOrg } });
      }} />}
      {review && (
        <div className="sheet-bg" onClick={() => setReview(false)}>
          <div className="sheet tall" onClick={(e) => e.stopPropagation()}>
            <div className="between"><div className="b" style={{ fontSize: 17 }}>{atTable ? 'Add to your table order' : 'Review Your Pre-order'}</div><button onClick={() => setReview(false)} aria-label="Close"><X size={18} /></button></div>
            {lines.map((l) => { const m = MENUS[r.id].find((x) => x.id === l.itemId)!; const parts = partsOf(l); const desc = describeAlloc(parts, l.qty, (id) => names[id] ?? 'removed guest', people.map((p) => p.id)); const unassigned = desc.includes('not assigned'); return (
              <div key={l.id} className="opt cartline" data-line={l.id}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="row"><Veg nv={m.diet === 'nonveg'} /><b>{l.qty} × {m.name}</b></div>
                  <div className="xs muted">{modsText(l) || 'No changes'}</div>
                  {people.length > 1 && <button className={`alloctag ${unassigned ? 'warn' : ''}`} onClick={() => setEdit(edit === l.id ? null : l.id)} data-testid="alloc-tag">{m.name} — {desc} <u>edit</u></button>}
                  {l.proposedBy && !l.approved && <div className="row xs" style={{ marginTop: 4, gap: 6 }}><span className="pill amber">Proposed by {names[l.proposedBy] ?? 'a friend'}</span>
                    {isOrg ? <><button className="chip" onClick={() => act.approveLine(l.id, true)}><Check size={12} />Approve</button><button className="chip" onClick={() => { declineProposal(l.id); act.approveLine(l.id, false); }}>Decline</button></> : <span className="muted">Waiting for {names[org?.id ?? 'p1']} to approve</span>}</div>}
                  {edit === l.id && <div style={{ marginTop: 8 }}><AllocPicker qty={l.qty} parts={parts} onChange={(p) => setParts(l, p)} people={people} me={me} /></div>}
                </div>
                <div className="row"><b>{inr(linePrice(l))}</b><button onClick={() => setLines((c) => c.filter((x) => x.id !== l.id))} aria-label={`Remove ${m.name}`}><X size={14} /></button></div>
              </div>); })}
            <div className="kv total"><span>Items total{pending.length ? ' (approved)' : ''}</span><span>{inr(total)}</span></div>
            {!atTable && <div style={{ margin: '10px 0' }}><BudgetGuard surface="menu" /></div>}
            <div className="xs muted">Offer, GST and optional service charge are applied on the final bill. Nothing is charged now. Who shares what can be changed later in Split Smart without changing the kitchen order.</div>
            {!atTable && journey && <div className="toast info" style={{ margin: '10px 0' }}><Clock size={16} />Planned arrival ~{fmtTime(getState().journey ? getState().journey!.plannedDeparture + (journey.pickupMin + journey.travelMin) * 60000 : 0)}. The kitchen schedules from your live ETA once the restaurant accepts.</div>}
            <button className="btn block" disabled={!isOrg || !active.length} onClick={() => {
              if (atTable) { act.addAtTable(lines.filter((l) => !l.proposedBy || l.approved)); setTableCart([]); act.go('live'); }
              else { act.submitPreorder(); track('preorder_submitted', { restaurantId: r.id, props: { item_count: active.reduce((a, l) => a + l.qty, 0) } }); act.go('live'); }
              setReview(false);
            }}>{!isOrg ? `Only ${names[org?.id ?? 'p1']} (organiser) can send the order` : atTable ? 'Send to kitchen' : ticket?.status === 'submitted' ? 'Update Pre-order' : 'Confirm Pre-order'}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ItemSheet({ m, people, me, onClose, onAdd }: { m: MenuItem; people: Who[]; me: string; onClose: () => void; onAdd: (l: CartLine, parts: AllocPart[]) => void }) {
  const [choices, setChoices] = useState<Record<string, string[]>>(() => Object.fromEntries(m.customisations.filter((c) => !c.multi).map((c) => [c.id, [c.options[0].id]])));
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [parts, setParts] = useState<AllocPart[]>(() => (people.length > 1 ? [{ qty: 1, people: people.map((p) => p.id) }] : [{ qty: 1, people: [me] }]));
  const line: CartLine = { id: 'l' + Date.now().toString(36) + n++, itemId: m.id, qty, choices, note, assignee: 'shared' };
  const setQ = (q: number) => { setQty(q); setParts((p) => (p.length === 1 ? [{ ...p[0], qty: q }] : p)); };
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet tall" onClick={(e) => e.stopPropagation()}>
        <div className="row"><Veg nv={m.diet === 'nonveg'} /><div className="b" style={{ fontSize: 17 }}>{m.name}</div></div>
        <div className="xs muted" style={{ margin: '4px 0 8px' }}>{m.desc} • approx. {m.prepMin} min</div>
        {m.customisations.map((c) => (
          <div key={c.id} style={{ marginTop: 10 }}>
            <div className="b small">{c.label}{c.multi ? ' (optional)' : ''}</div>
            {c.options.map((o) => { const on = (choices[c.id] ?? []).includes(o.id); return (
              <label key={o.id} className="opt"><span>{o.label}</span><span className="row">{o.price ? `+${inr(o.price)}` : ''}<input type={c.multi ? 'checkbox' : 'radio'} name={c.id} checked={on} onChange={() => setChoices((x) => ({ ...x, [c.id]: c.multi ? (on ? x[c.id].filter((y) => y !== o.id) : [...(x[c.id] ?? []), o.id]) : [o.id] }))} /></span></label>); })}
          </div>
        ))}
        <label className="field" style={{ marginTop: 10 }}>Special instructions<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. no onion or garlic (Jain)" /></label>
        <div style={{ marginTop: 12 }}><AllocPicker qty={qty} parts={parts} onChange={setParts} people={people} me={me} /></div>
        <div className="between" style={{ marginTop: 14 }}>
          <div className="stepper"><button aria-label="Fewer" onClick={() => setQ(Math.max(1, qty - 1))}><Minus size={14} /></button><span>{qty}</span><button aria-label="More" onClick={() => setQ(qty + 1)}><Plus size={14} /></button></div>
          <button className="btn" onClick={() => onAdd(line, parts.map((p) => ({ ...p, qty: Math.min(p.qty, qty) })))}>Add item • {inr(linePrice(line))}</button>
        </div>
      </div>
    </div>
  );
}
