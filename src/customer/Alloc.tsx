import { Percent, Split } from 'lucide-react';
import { useState } from 'react';
import { allocatedQty, type AllocPart } from '../engine/money';
import { track } from '../research/track';

export interface Who { id: string; name: string }

/** Shorthand for analytics: what kind of allocation this is (no names, no money). */
export function allocKind(parts: AllocPart[], qty: number, all: string[], me: string): string {
  if (!parts.length || allocatedQty(parts) === 0) return 'later';
  if (parts.length > 1) return 'by_qty';
  const p = parts[0];
  if (p.weights && p.people.length > 1) return 'custom_pct';
  if (p.people.length === all.length && all.length > 1) return 'everyone';
  if (p.people.length === 1) return p.people[0] === me ? 'me' : 'one';
  return allocatedQty(parts) < qty ? 'partial' : 'some';
}

/** Who's eating this? Just me · one person · any combination · everyone · assign later.
 *  Equal shares by default; quantities and custom % only appear when asked for. */
export default function AllocPicker({ qty, parts, onChange, people, me, compact }: { qty: number; parts: AllocPart[]; onChange: (p: AllocPart[]) => void; people: Who[]; me: string; compact?: boolean }) {
  const all = people.map((p) => p.id);
  const [byQty, setByQty] = useState(parts.length > 1);
  const [pct, setPct] = useState(!!parts[0]?.weights);
  const single = parts.length <= 1 ? (parts[0]?.people ?? []) : [];
  const emit = (p: AllocPart[]) => { onChange(p); track('dish_allocation_changed', { props: { kind: allocKind(p, qty, all, me), people_count: new Set(p.flatMap((x) => x.people)).size } }); };
  const setPeople = (ids: string[]) => emit(ids.length ? [{ qty, people: ids }] : []);
  const toggle = (id: string) => setPeople(single.includes(id) ? single.filter((x) => x !== id) : [...single, id].sort((a, b) => all.indexOf(a) - all.indexOf(b)));
  const isAll = single.length === all.length && all.length > 1;
  const later = !parts.length || allocatedQty(parts) === 0;

  if (people.length <= 1) return <div className="xs muted">Just you — nothing to split.</div>;

  return (
    <div className="alloc">
      {!compact && <div className="b small">Who’s eating this?</div>}
      {!byQty && (
        <>
          <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
            <button className={`chip ${single.length === 1 && single[0] === me ? 'on' : ''}`} onClick={() => setPeople([me])}>Just me</button>
            <button className={`chip ${isAll ? 'on' : ''}`} onClick={() => setPeople(all)}>Everyone</button>
            <button className={`chip ${later ? 'on' : ''}`} onClick={() => emit([])}>Assign later</button>
          </div>
          <div className="row wrap gchips" style={{ gap: 6, marginTop: 6 }} role="group" aria-label="Select who shares this dish">
            {people.map((p) => <button key={p.id} className={`gchip ${single.includes(p.id) ? 'on' : ''}`} aria-pressed={single.includes(p.id)} onClick={() => toggle(p.id)}><span>{p.name[0]}</span>{p.name}</button>)}
          </div>
          {single.length > 1 && (
            <div style={{ marginTop: 6 }}>
              {!pct ? <button className="link xs" onClick={() => setPct(true)}><Percent size={11} /> Not equal? Set custom shares</button> : (
                <div className="pctbox">
                  {single.map((id) => { const w = parts[0]?.weights?.[id] ?? Math.round(100 / single.length); return (
                    <label key={id} className="between xs"><span>{people.find((p) => p.id === id)?.name}</span><span className="row"><input type="number" min={0} max={100} value={w} aria-label={`Share for ${people.find((p) => p.id === id)?.name} in percent`} onChange={(e) => emit([{ qty, people: single, weights: { ...Object.fromEntries(single.map((x) => [x, parts[0]?.weights?.[x] ?? Math.round(100 / single.length)])), [id]: Math.max(0, Number(e.target.value) || 0) } }])} />%</span></label>); })}
                  <div className="xs muted">Shares are relative, e.g. 75 / 25. <button className="link xs" onClick={() => { setPct(false); setPeople(single); }}>Back to equal</button></div>
                </div>
              )}
            </div>
          )}
        </>
      )}
      {qty > 1 && (
        <div style={{ marginTop: 8 }}>
          {!byQty ? <button className="link xs" onClick={() => { setByQty(true); emit(Array.from({ length: qty }, () => ({ qty: 1, people: single.length ? single : [] })).filter((p) => p.people.length)); }}><Split size={11} /> Different people for each of the {qty}</button> : (
            <div className="col" style={{ gap: 6 }}>
              {Array.from({ length: qty }, (_, u) => {
                const unitParts = expandUnits(parts, qty);
                const cur = unitParts[u];
                const setUnit = (ids: string[]) => { const next = [...unitParts]; next[u] = ids; emit(compactUnits(next)); };
                return (
                  <div key={u} className="unit"><span className="xs b">#{u + 1}</span>
                    <div className="row wrap" style={{ gap: 4 }}>{people.map((p) => <button key={p.id} className={`gchip sm ${cur.includes(p.id) ? 'on' : ''}`} onClick={() => setUnit(cur.includes(p.id) ? cur.filter((x) => x !== p.id) : [...cur, p.id])}>{p.name}</button>)}</div>
                  </div>);
              })}
              <button className="link xs" onClick={() => { setByQty(false); setPeople(all); }}>Same people for all {qty}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** parts → one people-list per unit ([] = unassigned) */
function expandUnits(parts: AllocPart[], qty: number): string[][] {
  const out: string[][] = [];
  for (const p of parts) for (let i = 0; i < p.qty && out.length < qty; i++) out.push([...p.people]);
  while (out.length < qty) out.push([]);
  return out;
}
/** units → parts, merging consecutive identical sets */
function compactUnits(units: string[][]): AllocPart[] {
  const out: AllocPart[] = [];
  for (const u of units) {
    if (!u.length) continue;
    const key = [...u].sort().join(',');
    const last = out.find((p) => [...p.people].sort().join(',') === key);
    if (last) last.qty += 1; else out.push({ qty: 1, people: [...u] });
  }
  return out;
}
