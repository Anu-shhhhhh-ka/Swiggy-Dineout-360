import { EyeOff, Lightbulb, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { act, useStore } from '../store';
import { estimateFor, guestsOf, nameMap } from '../plan';
import { setMyBudget, useMyBudget } from '../privacy/vault';
import type { AllocPart } from '../engine/money';
import type { CartLine } from '../types';
import { inr } from './ui';
import { track } from '../research/track';

/** Private Budget Guard. Shows ONLY the current viewer's own limit and estimate. Other people's limits
 *  are never read here — and they don't exist in the shared plan to begin with. There is no group-level
 *  "someone is over budget" signal, so nobody can be singled out. */
export default function BudgetGuard({ surface, extra = [] }: { surface: 'group' | 'book' | 'rides' | 'menu' | 'split' | 'bill'; extra?: { line: CartLine; parts: AllocPart[] }[] }) {
  const { viewer, budget } = useMyBudget();
  const s = useStore((x) => x);
  const me = guestsOf(s).find((p) => p.id === viewer);
  const [draft, setDraft] = useState<string>(budget.limit ? String(budget.limit) : '');
  const est = me ? estimateFor(s, me.id, extra) : null;
  const over = budget.enabled && budget.limit && est ? est.total - budget.limit : 0;
  // Analytics: booleans only. No limit, no estimate, no gap.
  useEffect(() => { if (over > 0) track('budget_warning_displayed', { onceKey: `bw:${surface}`, props: { surface } }); }, [over > 0, surface]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!me || !est) return null;
  const name = nameMap(guestsOf(s))[me.id];

  if (!budget.enabled) return (
    <div className="pguard" data-private="budget">
      <div className="row b small"><Lock size={14} />Private Budget Guard <span className="pill gray" style={{ marginLeft: 'auto' }}>Only you</span></div>
      <div className="xs muted" style={{ margin: '4px 0 8px' }}>Optional. Set your own limit for this outing (food + your rides). It stays on this device — {s.group?.mode === 'together' ? 'friends and the organiser never see it' : 'it isn’t shared with anyone'}.</div>
      <div className="row"><input className="pg-in" inputMode="numeric" placeholder="e.g. 450" value={draft} onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))} aria-label="My outing limit in rupees" />
        <button className="btn sm" disabled={!Number(draft)} onClick={() => { setMyBudget(me.id, { limit: Number(draft), enabled: true }); track('private_budget_guard_enabled', { onceKey: 'pbg', props: { surface } }); }}>Set my limit</button></div>
    </div>
  );

  const tips: { t: string; go?: () => void }[] = [];
  if (over > 0) {
    tips.push({ t: 'Pick cheaper dishes', go: () => act.go('menu') });
    tips.push({ t: 'Change how dishes are shared', go: () => act.go('split') });
    tips.push({ t: 'Compare cheaper travel', go: () => act.go('rides') });
  }
  return (
    <div className={`pguard ${over > 0 ? 'over' : 'ok'}`} data-private="budget">
      <div className="row b small"><Lock size={14} />Your private Budget Guard <span className="pill gray" style={{ marginLeft: 'auto' }}><EyeOff size={11} /> Only {name} sees this</span></div>
      <div className="between" style={{ marginTop: 8 }}>
        <div><div className="xs muted">Estimated spend {est.basis === 'dishes' ? '(your dishes + your rides)' : '(typical meal + your ride share)'}</div><div className="b tnum" style={{ fontSize: 18 }}>{inr(est.total)}</div></div>
        <div style={{ textAlign: 'right' }}><div className="xs muted">Your target</div><div className="b tnum">{inr(budget.limit!)}</div></div>
      </div>
      {over > 0
        ? <div className="pg-msg warn" role="status">Your estimated spend is {inr(over)} above your target.</div>
        : <div className="pg-msg okm" role="status"><ShieldCheck size={14} />Within your target{budget.limit! - est.total > 0 ? ` — ${inr(budget.limit! - est.total)} to spare` : ''}.</div>}
      {tips.length > 0 && <div className="row wrap" style={{ gap: 6, marginTop: 8 }}><Lightbulb size={13} color="var(--amber)" />{tips.map((x) => <button key={x.t} className="chip" onClick={x.go}>{x.t}</button>)}</div>}
      <div className="row wrap xs" style={{ gap: 6, marginTop: 8 }}>
        <button className="chip" onClick={() => setMyBudget(me.id, { limit: budget.limit! + 50 })}>Raise to {inr(budget.limit! + 50)}</button>
        <button className="chip" onClick={() => setMyBudget(me.id, { limit: Math.max(50, est.total) })}>Relax to my estimate</button>
        <button className="chip" onClick={() => setMyBudget(me.id, { enabled: false })}>Turn off</button>
      </div>
    </div>
  );
}
