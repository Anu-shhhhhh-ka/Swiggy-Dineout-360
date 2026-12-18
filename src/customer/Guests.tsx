import { Check, Crown, Link2, Minus, Plus, UserPlus, Users, X } from 'lucide-react';
import { act, restaurantOf, useStore } from '../store';
import { guestsOf, nameMap } from '../plan';
import { allocatedQty } from '../engine/money';
import { Header, RPhoto, Rating, inr } from './ui';
import { track } from '../research/track';

/** "Who's joining you?" — guest count and names, then one of two ways to plan.
 *  Default: one organiser plans for everyone; nobody else needs the app. */
export default function Guests() {
  const d = useStore((s) => s.draft);
  const g = useStore((s) => s.group)!;
  const s = useStore((x) => x);
  const r = restaurantOf(d.restaurantId);
  const ps = guestsOf(s);
  const names = nameMap(ps);
  const allocated = (id: string) => Object.values(s.split.alloc).some((parts) => parts.some((p) => p.people.includes(id) && allocatedQty([p]) > 0));
  const choose = (mode: 'organiser' | 'together') => act.setMode(mode);
  const next = () => {
    // Tracked when the choice is committed, so every booking start has exactly one mode event.
    track(g.mode === 'organiser' ? 'organiser_mode_selected' : 'collaborative_mode_selected', { restaurantId: d.restaurantId, props: { guests: ps.length, named: ps.filter((p) => !p.placeholder).length } });
    if (g.mode === 'together') { act.group((x) => ({ ...x, shortlist: Array.from(new Set([d.restaurantId!, ...x.shortlist])).slice(0, 4) })); act.go('group'); }
    else act.go('book');
  };

  return (
    <div className="screen" style={{ paddingBottom: 0 }}>
      <Header title="Who’s joining you?" sub={r ? r.name : undefined} back="detail" />
      {r && <div className="cardp row" style={{ margin: 14 }}><div style={{ width: 54, height: 54, borderRadius: 12, overflow: 'hidden', flex: 'none' }}><RPhoto r={r} h={54} /></div>
        <div><div className="b">{r.name}</div><div className="xs muted">{r.area} • {inr(r.costForTwo)} for two</div><div className="row" style={{ marginTop: 4 }}><Rating v={r.rating} /></div></div></div>}

      <div className="cardp" style={{ margin: '0 14px' }}>
        <div className="between"><div><div className="b">Diners</div><div className="xs muted">Including you</div></div>
          <div className="stepper lg"><button aria-label="Fewer diners" disabled={ps.length <= 1} onClick={() => act.setGuestCount(ps.length - 1)}><Minus size={16} /></button><span data-testid="guest-count">{ps.length}</span><button aria-label="More diners" disabled={ps.length >= 12} onClick={() => { act.setGuestCount(ps.length + 1); track('guest_added', { props: { placeholder: true, count: ps.length + 1 } }); }}><Plus size={16} /></button></div></div>
        <div className="col" style={{ marginTop: 10, gap: 6 }}>
          {ps.map((p, i) => (
            <div key={p.id} className="gname">
              <span className="gav">{(names[p.id] || '?')[0].toUpperCase()}</span>
              <input value={p.placeholder ? '' : p.name} placeholder={p.placeholder ? `Guest ${i + 1} (name optional)` : 'Name'} aria-label={`Name of diner ${i + 1}`}
                onChange={(e) => act.renameGuest(p.id, e.target.value || (p.isOrganiser ? 'You' : ''))}
                onBlur={(e) => { if (!e.target.value.trim() && !p.isOrganiser) act.renameGuest(p.id, ''); }} />
              {p.isOrganiser ? <span className="pill or" title="Organiser"><Crown size={11} /> You</span>
                : <button className="gx" aria-label={`Remove ${names[p.id]}`} onClick={() => { if (allocated(p.id) && !confirm(`${names[p.id]} has dishes assigned. Remove anyway? Their share will show as “not assigned” until you reassign it.`)) return; act.removeGuest(p.id); }}><X size={14} /></button>}
            </div>
          ))}
          {ps.length < 12 && <button className="btn sm ghost" onClick={() => { act.setGuestCount(ps.length + 1); track('guest_added', { props: { placeholder: true, count: ps.length + 1 } }); }}><UserPlus size={14} />Add a guest</button>}
        </div>
        <div className="xs muted" style={{ marginTop: 8 }}>Names are optional and only used to label dishes and the split. You can edit the list any time — even after booking.</div>
      </div>

      <div className="sec-t">How do you want to plan?</div>
      <div className="col" style={{ margin: '0 14px', gap: 8 }}>
        <button className={`modecard ${g.mode === 'organiser' ? 'on' : ''}`} onClick={() => choose('organiser')} aria-pressed={g.mode === 'organiser'}>
          <div className="row b"><Users size={16} />I’ll plan for everyone {g.mode === 'organiser' && <Check size={16} className="mk" />}</div>
          <div className="xs muted">Only you need Swiggy. Book the table, choose food for everyone, assign dishes and share the final amounts — no one else signs up.</div>
          <span className="pill green" style={{ marginTop: 6 }}>Recommended • fastest</span>
        </button>
        <button className={`modecard ${g.mode === 'together' ? 'on' : ''}`} onClick={() => choose('together')} aria-pressed={g.mode === 'together'}>
          <div className="row b"><Link2 size={16} />Plan Together {g.mode === 'together' && <Check size={16} className="mk" />}</div>
          <div className="xs muted">Share a link. Friends can vote, set their diet, pick dishes and keep a private budget. You still confirm the booking and preorder; anyone who doesn’t join stays on your list.</div>
        </button>
      </div>

      <div className="sticky-cta">
        <button className="btn block" onClick={next}>{g.mode === 'together' ? 'Create plan & invite friends' : `Continue to booking • ${ps.length} diner${ps.length > 1 ? 's' : ''}`}</button>
      </div>
    </div>
  );
}
