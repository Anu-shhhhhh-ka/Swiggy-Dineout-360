import { Check, Copy, Crown, Link2, Minus, Plus, ShieldCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { DemoDineout } from '../adapters/dineout';
import { RESTAURANTS, slotsFor } from '../data/seed';
import { dietLabel, recommend, to12 } from '../engine/assistant';
import { estimatePerPerson } from '../engine/pricing';
import { act, activeRes, getState, restaurantOf, useStore } from '../store';
import type { Diet, Participant } from '../types';
import { Header, RPhoto, Rating, Sim, inr } from './ui';
import BudgetGuard from './BudgetGuard';
import { guestsOf, nameMap } from '../plan';
import { setViewer, useViewer } from '../privacy/vault';
import { inviteUrl, liveAvailable, startSharing, useSync } from '../sync/planSync';
import { MessageCircle, Radio } from 'lucide-react';

/** Real invite link when the backend is configured; clearly-labelled demo link otherwise. */
function InviteCard({ demoLink, copied, setCopied }: { demoLink: string; copied: boolean; setCopied: (b: boolean) => void }) {
  const sync = useSync();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const url = sync.link ? inviteUrl(sync.link.code) : null;
  const shown = url ?? demoLink;
  const org = getState().group?.participants.find((p) => p.isOrganiser);
  const msg = url ? `${(org?.name ?? 'A friend').replace(' (you)', '')} is planning dinner on Dineout 360 — vote, pick your dish and see your share (no app or account needed): ${url}` : '';
  return (
    <div className="cardp" style={{ margin: 14 }} data-testid="invite-card">
      <div className="row b"><Link2 size={16} color="var(--or)" />Invite friends{sync.link && <span className={`pill ${sync.state === 'error' ? 'red' : 'green'}`} style={{ marginLeft: 'auto' }}><Radio size={11} />{sync.state === 'error' ? 'Sync problem' : 'Live'}</span>}</div>
      <div className="small muted" style={{ margin: '4px 0 8px' }}>Friends open the link on their own phone, pick their name, vote, set their diet and propose a dish. No Swiggy account needed. You still confirm the booking and the preorder; anyone who doesn’t join stays on your list.</div>
      {!sync.link && liveAvailable && <button className="btn block" disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { await startSharing(); track('collaborative_mode_selected', { props: { live_link: true } }); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}>{busy ? 'Creating link…' : 'Create invite link'}</button>}
      {(sync.link || !liveAvailable) && <div className="row"><div className="search" style={{ margin: 0, flex: 1, padding: '8px 10px', fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} data-testid="invite-url">{shown}</div>
        <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(url ? msg : shown).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy'}</button>
        {url && <a className="btn sm soft" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" aria-label="Share invite on WhatsApp"><MessageCircle size={14} /></a>}</div>}
      {sync.link && <div className="xs muted" style={{ marginTop: 6 }}>Synced {sync.lastSync ? `${Math.max(0, Math.round((Date.now() - sync.lastSync) / 1000))}s ago` : 'just now'} • link expires in 14 days • budgets are never shared</div>}
      {!liveAvailable && <div className="xs" style={{ marginTop: 6 }}><Sim>Demo link — live links need the shared backend (see DEPLOY.md)</Sim></div>}
      {err && <div className="xs" style={{ color: 'var(--red)', marginTop: 6 }}>Couldn’t create the link: {err}</div>}
    </div>
  );
}
import { track, useTrackMount } from '../research/track';
import { rideOptions } from '../engine/rides';

export function consensus() {
  const s = getState();
  const g = s.group!;
  const ids = g.shortlist.length ? g.shortlist : recommend(s.intent).map((x) => x.r.id);
  const joined = g.participants.filter((p) => p.joined);
  // Consensus uses votes and diets only. Private budgets are never part of the shared score, so the
  // ranking can't reveal that a particular friend has a tight limit.
  return ids.map((rid) => {
    const r = RESTAURANTS.find((x) => x.id === rid)!;
    const pp = estimatePerPerson(r, Math.max(g.participants.length, 1));
    const votes = joined.filter((p) => p.vote === rid).length;
    const dietFit = g.participants.filter((p) => p.diet === 'any' || p.diet === 'nonveg' ? true : p.diet === 'vegan' ? r.pureVeg || r.vegFriendly : r.vegFriendly).length;
    const score = votes * 3 + dietFit * 0.5;
    return { r, pp, votes, dietFit, score };
  }).sort((a, b) => b.score - a.score);
}

export function simulateFriends() {
  const s = getState();
  const ids = s.group!.shortlist.length ? s.group!.shortlist : recommend(s.intent).map((x) => x.r.id);
  if (!s.group!.shortlist.length) act.group((g) => ({ ...g, shortlist: ids }));
  const pref = ids.includes('r1') ? 'r1' : ids[0];
  const alt = ids.find((x) => x !== pref) ?? pref;
  act.group((g) => ({ ...g, participants: g.participants.map((p, i) => ({ ...p, joined: true, vote: i === 3 ? alt : pref })) }));
  track('group_vote_submitted', { restaurantId: pref, props: { simulated: true, votes: getState().group!.participants.length } });
}

export function Group() {
  const g = useStore((s) => s.group)!;
  useTrackMount('group_created', { onceKey: 'group_created' });
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useStore((s) => s.intent);
  const rows = consensus();
  const joined = g.participants.filter((p) => p.joined);
  const winner = rows[0];
  const upd = (id: string, patch: Partial<Participant>) => { if (patch.vote) track('group_vote_submitted', { restaurantId: patch.vote, props: { simulated: id !== 'p1' } }); return act.group((x) => ({ ...x, participants: x.participants.map((p) => (p.id === id ? { ...p, ...patch } : p)) })); };
  const viewer = useViewer();
  const sync = useSync();
  const names = nameMap(guestsOf(getState()));
  const link = `dineout360.demo/join/${g.inviteCode}`;

  return (
    <div className="screen" style={{ paddingBottom: 0 }}>
      <Header title="Plan Together" sub={`${joined.length} of ${g.participants.length} joined • Organiser: ${names[g.participants.find((p) => p.isOrganiser)?.id ?? 'p1']}`} back="guests" />
      <InviteCard demoLink={link} copied={copied} setCopied={setCopied} />

      <div className="sec-t between"><span>Who’s coming</span>{!sync.link && <button className="btn sm ghost" onClick={simulateFriends}>Simulate friends responding</button>}</div>
      <div className="col" style={{ margin: '0 14px' }}>
        {g.participants.map((p) => (
          <div key={p.id} className="cardp" style={{ padding: 12 }}>
            <button className="between" style={{ width: '100%' }} onClick={() => setOpen(open === p.id ? null : p.id)}>
              <div className="row"><div className="back" style={{ background: p.joined ? 'var(--or-50)' : '#f3f3f5', color: 'var(--or-d)', fontWeight: 900 }}>{p.name[0]}</div>
                <div style={{ textAlign: 'left' }}><div className="b row" style={{ gap: 4 }}>{p.name}{p.isOrganiser && <Crown size={13} color="var(--amber)" />}</div>
                  <div className="xs muted">{p.joined ? `${dietLabel(p.diet)} • ${to12(p.arrival)}` : 'Not joined — you’re managing for them'}</div></div></div>
              {p.joined ? (p.vote ? <span className="pill green">Voted</span> : <span className="pill amber">No vote</span>) : <span className="pill gray">Pending</span>}
            </button>
            {open === p.id && (
              <div className="col" style={{ marginTop: 10, borderTop: '1px solid var(--line)', paddingTop: 10 }}>
                <div className="xs muted">{p.isOrganiser ? 'Your preferences' : `Shared preferences for ${names[p.id]}`}</div>
                {!p.joined && <button className="btn sm" onClick={() => upd(p.id, { joined: true })}>Join as {names[p.id]} (demo)</button>}
                {p.id !== viewer && !sync.link && <button className="btn sm ghost" onClick={() => setViewer(p.id)}>Open {names[p.id]}’s phone (demo)</button>}
                {p.joined && <>
                  <label className="field">Dietary preference<select value={p.diet} onChange={(e) => upd(p.id, { diet: e.target.value as Diet })}>{(['any', 'veg', 'jain', 'vegan', 'nonveg'] as Diet[]).map((d) => <option key={d} value={d}>{dietLabel(d)}</option>)}</select></label>
                  <label className="field">Preferred arrival<select value={p.arrival} onChange={(e) => upd(p.id, { arrival: e.target.value })}>{['19:30', '19:45', '20:00', '20:15', '20:30'].map((t) => <option key={t} value={t}>{to12(t)}</option>)}</select></label>
                  <div className="field">Vote<div className="row wrap">{rows.map((x) => <button key={x.r.id} className={`chip ${p.vote === x.r.id ? 'on' : ''}`} onClick={() => upd(p.id, { vote: x.r.id })}>{x.r.name}</button>)}</div></div>
                </>}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="sec-t">Group consensus</div>
      <div className="col" style={{ margin: '0 14px' }}>
        {rows.map((x, i) => (
          <div key={x.r.id} className="cardp" style={{ padding: 12, border: i === 0 && joined.length > 1 ? '1.5px solid var(--or)' : undefined }}>
            <div className="between"><div className="b">{x.r.name} {i === 0 && joined.some((p) => p.vote) && <span className="pill or">Leading</span>}</div><Rating v={x.r.rating} /></div>
            <div className="row" style={{ marginTop: 6 }}><div className="bar" style={{ flex: 1 }}><div style={{ width: `${(x.votes / Math.max(joined.length, 1)) * 100}%` }} /></div><span className="xs b">{x.votes} vote{x.votes === 1 ? '' : 's'}</span></div>
            <div className="row wrap xs" style={{ marginTop: 6, gap: 10 }}>
              <span>🥗 {x.dietFit}/{g.participants.length} diet-compatible</span>
              <span>Typical ~{inr(x.pp.total)}/head incl. travel</span>
            </div>
          </div>
        ))}
        <div className="xs muted">Score = 3 × votes + ½ × diet-compatible. Personal budgets are private and never used in the shared ranking.</div>
        {winner && <TravelPick rid={winner.r.id} party={g.participants.length} />}
        <BudgetGuard surface="group" />
        {joined.some((p) => p.diet === 'jain') && <div className="toast warn" style={{ margin: 0 }}>A member is Jain — confirm no onion/garlic options with the restaurant when preordering.</div>}
      </div>

      {activeRes(getState()) ? <div className="sticky-cta"><button className="btn block" onClick={() => act.go(getState().journey?.status === 'arrived' ? 'split' : 'confirmed')}>Back to your booking — nothing was lost</button></div> :
      <div className="sticky-cta">
        <button className="btn block" disabled={!joined.some((p) => p.vote)} onClick={() => { track('restaurant_selected', { restaurantId: winner.r.id, props: { via: 'group' } }); act.group((x) => ({ ...x, locked: true, chosenId: winner.r.id })); const arr = joined.map((p) => p.arrival).sort()[Math.floor(joined.length / 2)]; act.draft({ restaurantId: winner.r.id, guests: g.participants.length, time: getState().draft.time ?? arr }); act.go('book'); }}>
          <Users size={16} />Lock {winner?.r.name} & continue to booking
        </button>
      </div>}
    </div>
  );
}

function addDays(date: string, n: number) { const [y, m, d] = date.split('-').map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }
const dayLabel = (date: string, i: number) => i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });

export function Book() {
  const d = useStore((s) => s.draft);
  const base = useStore((s) => s.date);
  const err = useStore((s) => s.bookingError);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const viewer = useViewer();
  const isOrg = (getState().group?.participants.find((p) => p.isOrganiser)?.id ?? 'p1') === viewer;
  const r = restaurantOf(d.restaurantId);
  useTrackMount('reservation_started', { restaurantId: d.restaurantId }, [d.restaurantId]);
  if (!r) return <div className="screen"><Header title="Book a table" back="home" /><div className="pad">Pick a restaurant first.</div></div>;
  const slots = slotsFor(r, d.date);
  const slot = slots.find((x) => x.time === d.time);
  const valid = slot && slot.left > 0;

  const doBook = async () => {
    if (busy || !slot) return; setBusy(true);
    const res = await DemoDineout.bookTable({ restaurantId: r.id, slotId: slot.id, reservationTime: slot.time, guestCount: d.guests });
    setBusy(false); setConfirm(false);
    if (res.ok) { act.confirmReservation(res.orderId, r.offer?.label ?? null); track('demo_reservation_confirmed', { restaurantId: r.id, props: { guests: d.guests, time: d.time ?? '' } }); act.go('confirmed'); }
    else act.bookingError(res.error === 'SLOT_UNAVAILABLE' ? 'That slot just filled up. Pick another time — we did not retry automatically.' : 'Booking failed. Check your bookings before trying again.');
  };

  return (
    <div className="screen" style={{ paddingBottom: 0 }}>
      <Header title="Book a table" sub={r.name} back={getState().group?.mode === 'together' ? 'group' : 'guests'} />
      <div className="cardp row" style={{ margin: 14 }}><div style={{ width: 64, height: 64, borderRadius: 12, overflow: 'hidden', flex: 'none' }}><RPhoto r={r} h={64} /></div>
        <div><div className="b">{r.name}</div><div className="xs muted">{r.area} • {inr(r.costForTwo)} for two</div><div className="row" style={{ marginTop: 4 }}><Rating v={r.rating} /><span className="xs muted">{r.tags.join(' • ')}</span></div></div></div>
      <div className="sec-t">Date</div>
      <div className="chips">{[0, 1, 2, 3, 4, 5, 6].map((i) => { const dt = addDays(base, i); return <button key={dt} className={`chip ${d.date === dt ? 'on' : ''}`} onClick={() => act.draft({ date: dt })}>{dayLabel(dt, i)}</button>; })}</div>
      <div className="sec-t between"><span>Time</span><Sim>get_available_slots • demo</Sim></div>
      <div className="slots" style={{ margin: '0 14px' }}>
        {slots.filter((x) => x.label === 'dinner').map((x) => <button key={x.id} className={`slot ${d.time === x.time ? 'on' : ''}`} disabled={x.left === 0} onClick={() => act.draft({ time: x.time })}>{to12(x.time).replace(' PM', '')}<small>{x.left ? `${x.left} left` : 'Full'}</small></button>)}
      </div>
      {d.time && !valid && <div className="toast warn">{to12(d.time)} isn’t available. Choose an open slot.</div>}
      <div className="sec-t">Guests</div>
      <div className="cardp between" style={{ margin: '0 14px' }}><span><span className="b">Number of guests</span><div className="xs muted">{guestsOf(getState()).map((p) => nameMap(guestsOf(getState()))[p.id]).join(', ')}</div></span>
        <div className="stepper"><button aria-label="Fewer guests" onClick={() => act.setGuestCount(d.guests - 1)}><Minus size={14} /></button><span>{d.guests}</span><button aria-label="More guests" onClick={() => act.setGuestCount(d.guests + 1)}><Plus size={14} /></button></div></div>
      <div className="xs" style={{ margin: '6px 14px 0' }}><button className="link" onClick={() => act.go('guests')}>Edit names or planning mode</button></div>
      <div className="sec-t">Offers</div>
      <div className="cardp" style={{ margin: '0 14px' }}>
        {r.offer ? <><div className="b" style={{ color: 'var(--green)' }}>{r.offer.label}</div><div className="xs muted">Up to {inr(r.offer.cap)} on the food bill when you pay via Dineout. Free reservation — no booking fee.</div><div className="xs" style={{ marginTop: 6 }}><Sim>Illustrative offer, not verified</Sim></div></> : <div className="muted small">No offers on this slot</div>}
      </div>
      <div style={{ margin: '12px 14px 0' }}><BudgetGuard surface="book" /></div>
      {err && <div className="toast critical">{err}</div>}
      <div className="sticky-cta">
        <div className="between small" style={{ marginBottom: 8 }}><span><b>{d.guests} guests</b> • {d.date === base ? 'Today' : new Date(d.date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' })} {d.time ? `• ${to12(d.time)}` : ''}</span><span className="muted">{r.offer?.label}</span></div>
        <button className="btn block" disabled={!valid || !isOrg} onClick={() => setConfirm(true)}>{isOrg ? 'Review & reserve' : 'Only the organiser can confirm the booking'}</button>
      </div>
      {confirm && (
        <div className="sheet-bg" onClick={() => !busy && setConfirm(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="b" style={{ fontSize: 17 }}>Confirm reservation</div>
            <div className="kv"><span>Restaurant</span><b>{r.name}</b></div>
            <div className="kv"><span>Date</span><b>{new Date(d.date + 'T00:00').toDateString()}</b></div>
            <div className="kv"><span>Time</span><b>{to12(d.time!)}</b></div>
            <div className="kv"><span>Guests</span><b>{d.guests}</b></div>
            <div className="toast info" style={{ margin: '10px 0' }}><ShieldCheck size={16} />Demo mode: this creates a simulated reservation. In live mode this step calls <code>book_table</code> once, only after you confirm.</div>
            <button className="btn block" disabled={busy} onClick={doBook}>{busy ? 'Reserving…' : 'Confirm demo reservation'}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Confirmed() {
  const res = useStore((s) => activeRes(s));
  if (!res) return null;
  const r = restaurantOf(res.restaurantId)!;
  return (
    <div className="screen">
      <div style={{ background: 'var(--green)', color: '#fff', padding: '28px 18px 22px', textAlign: 'center' }}>
        <div style={{ width: 56, height: 56, borderRadius: 99, background: 'rgba(255,255,255,.2)', display: 'grid', placeItems: 'center', margin: '0 auto 10px' }}><Check size={30} /></div>
        <div style={{ fontWeight: 900, fontSize: 20 }}>Table reserved</div>
        <div className="small" style={{ opacity: .9 }}>Demo reservation • not sent to the restaurant’s real system</div>
      </div>
      <div className="cardp" style={{ margin: 14 }}>
        <div className="between"><div className="b" style={{ fontSize: 16 }}>{r.name}</div><span className="sim">Demo reservation</span></div>
        <div className="xs muted">{r.area}</div>
        <div className="divider" />
        <div className="kv"><span>Booking reference</span><b className="tnum">{res.ref}</b></div>
        <div className="kv"><span>Date & time</span><b>{new Date(res.date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, {to12(res.time)}</b></div>
        <div className="kv"><span>Guests</span><b>{res.guests}</b></div>
        <div className="kv"><span>Offer</span><b style={{ color: 'var(--green)' }}>{res.offerLabel ?? '—'}</b></div>
      </div>
      <div className="sec-t">Your outing</div>
      <div className="cardp tl" style={{ margin: '0 14px', paddingLeft: 36 }}>
        {[['Reservation confirmed', 'done'], ['Choose how to travel', 'now'], ['Preorder food (optional)', ''], ['Journey + kitchen sync', ''], ['Arrive & dine', ''], ['Split Smart', '']].map(([t, c]) => <div key={t} className={`st ${c}`}><div className="w">{t}</div></div>)}
      </div>
      <div className="pad col" style={{ gap: 8 }}>
        <button className="btn block" onClick={() => act.go('rides')}>Plan your journey</button>
        {res.guests > 1 && <button className="btn block soft" onClick={() => act.go('split')}>Split Smart — who pays what</button>}
        {getState().group?.mode === 'organiser' && res.guests > 1 && <button className="btn block ghost" onClick={() => { act.setMode('together'); track('collaborative_mode_selected', { restaurantId: r.id, props: { after_booking: true } }); act.go('group'); }}>Invite friends to Plan Together (keeps everything)</button>}
      </div>
    </div>
  );
}

function TravelPick({ rid, party }: { rid: string; party: number }) {
  const pref = useStore((s) => s.group?.travelPref ?? null);
  const r = RESTAURANTS.find((x) => x.id === rid)!;
  const opts = rideOptions(r, Math.max(party, 1)).filter((o) => o.feasible);
  const pick = [...opts.filter((o) => o.mode === 'auto' || o.mode === 'cab').sort((a, b) => a.totalFare - b.totalFare).slice(0, 2), ...opts.filter((o) => o.mode === 'bus' || o.mode === 'walk')];
  return (
    <div className="cardp" style={{ padding: 12 }}>
      <div className="b small">Travel assumption for the budget</div>
      <div className="row wrap" style={{ marginTop: 6, gap: 6 }}>
        {pick.map((o) => <button key={o.id} className={`chip ${(pref ?? pick[0].id) === o.id ? 'on' : ''}`} onClick={() => act.group((g) => ({ ...g, travelPref: o.id }))}>{o.provider === 'Walk' ? 'Walk' : `${o.provider} ${o.label}`} • {o.totalFare ? `${inr(o.perPerson * 2)}/person return` : 'free'}</button>)}
      </div>
      <div className="xs muted" style={{ marginTop: 6 }}>Simulated fares. You choose the actual ride after booking.</div>
    </div>
  );
}
