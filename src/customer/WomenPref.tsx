import { Car, ChevronDown, ChevronUp, Clock, Copy, Flag, Info, MessageCircle, Share2 } from 'lucide-react';
import { useState } from 'react';
import { RULE, hasReviewed, reportReview, submitReview, useFeedbackVersion, womenPref } from '../engine/womenPref';
import { rideOptions } from '../engine/rides';
import { fmtTime } from '../engine/scheduler';
import { guestsOf } from '../plan';
import { getState, useNow } from '../store';
import type { Restaurant } from '../types';
import { inr } from './ui';

type CpMeta = { h?: { open: string; close: string; h24?: boolean }; lit?: boolean; publicSpot?: boolean; women?: number; acc?: string[] };
const meta = (r: Restaurant): CpMeta => (r as unknown as { cp?: CpMeta }).cp ?? {};
const hhmm12 = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h >= 12 && h < 24 ? 'PM' : 'AM'}`; };
export const hoursText = (r: Restaurant) => { const h = meta(r).h; return !h ? `Open till ${r.closesAt}` : h.h24 ? 'Open 24 hours' : `${hhmm12(h.open)} – ${hhmm12(h.close)}`; };

export function WomenRuleText() {
  return (
    <div className="xs wrule">
      <b>How “Preferred by Women” is decided</b> (a proposed product rule, not a safety standard): at least {RULE.MIN_REVIEWS} reviews in the last {RULE.RECENT_DAYS} days from people who chose to add their review to this category, an average comfort rating of {RULE.MIN_COMFORT}/5 or more, and at least {RULE.MIN_RECOMMEND * 100}% recommending the place for an evening out.
      {' '}Anyone can use the filter — nobody is asked their gender to book or browse, and gender is never guessed from names or photos. Reviews are shown without names.
      {' '}<b>No badge only means there isn’t enough or consistent feedback yet — never that a place is unsafe.</b> In this prototype all scores are <b>demo feedback</b>, not real reviews.
    </div>
  );
}

/** Evidence behind the badge, one tap away on every restaurant page. */
export function WomenPrefCard({ r }: { r: Restaurant }) {
  const now = useNow(); useFeedbackVersion();
  const m = meta(r);
  const w = womenPref(r.id, now, m.women);
  const [open, setOpen] = useState(() => (window as unknown as { __womenOpen?: string }).__womenOpen === r.id);
  const [reported, setReported] = useState<string | null>(null);
  return (
    <div className={`wcard ${w.badge ? 'yes' : 'no'}`} data-testid="women-card">
      <button className="between" style={{ width: '100%', textAlign: 'left' }} onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>
          {w.badge ? <span className="b">👩 Preferred by Women</span> : <span className="b">👩 Preferred by Women — no badge</span>}
          <div className="xs muted" style={{ marginTop: 2 }}>{w.badge ? `${w.avgComfort}/5 from ${w.eligible} eligible reviews` : w.reason}{w.demo ? ' • Demo feedback' : ''}</div>
        </span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {open && (
        <div style={{ marginTop: 8 }}>
          {w.eligible > 0 ? (
            <div className="wgrid">
              <div><span>Overall experience</span><b>{w.overall}/5</b></div>
              <div><span>Comfort</span><b>{w.avgComfort}/5</b></div>
              <div><span>Ambience & staff</span><b>{w.avgAmbience}/5</b></div>
              <div><span>Location convenience</span><b>{w.avgLocation}/5</b></div>
              <div><span>Transport afterwards</span><b>{w.avgTransport}/5</b></div>
              <div><span>Recommend for an evening</span><b>{w.recommendPct}%</b></div>
              <div><span>Eligible reviews</span><b>{w.eligible} • {w.confidence} confidence</b></div>
            </div>
          ) : <div className="small muted">No reviews in this category yet.</div>}
          <div className="xs" style={{ marginTop: 8, lineHeight: 1.5 }}>
            {m.lit != null && <div>💡 Lighting outside: {m.lit ? 'reported well-lit' : 'no reports yet'} <span className="sim">demo</span></div>}
            {m.publicSpot != null && <div>🛣️ Surroundings: {m.publicSpot ? 'on a public, busy road' : 'no reports yet'} <span className="sim">demo</span></div>}
            {m.acc?.length ? <div>♿ {m.acc.join(', ')} <span className="sim">demo</span></div> : null}
            <div><Clock size={11} /> Hours: {hoursText(r)} <span className="sim">simulated hours — not verified with the restaurant</span></div>
          </div>
          {w.recent.length > 0 && <div style={{ marginTop: 8 }}>
            <div className="xs b">Recent comments (no names shown)</div>
            {w.recent.map((x, i) => (
              <div key={i} className="wrev"><span>“{x.text}”</span><span className="xs muted">{x.when}{x.demo ? ' • Demo feedback' : ''}</span>
                <button className="link xs" onClick={() => { setReported(x.text); reportReview(x.id); }} aria-label="Report this comment"><Flag size={10} /> Report</button></div>))}
            {reported && <div className="xs muted">Thanks — reported for moderation. In a live product it would be hidden until reviewed.</div>}
          </div>}
          <WomenRuleText />
        </div>
      )}
    </div>
  );
}

/** Late-night travel context, built on the existing ride comparison (estimates + hand-off, no booking). */
export function LateNightTravel({ r }: { r: Restaurant }) {
  const now = useNow();
  const [copied, setCopied] = useState(false);
  const party = Math.max(guestsOf(getState()).length, 1);
  const opts = rideOptions(r, party).filter((o) => o.feasible && o.totalFare > 0).sort((a, b) => a.totalFare - b.totalFare).slice(0, 3);
  const late = new Date(now).getHours() >= 20 || new Date(now).getHours() < 5;
  const msg = `Heading to ${r.name} (${r.area}), ${r.distanceKm} km from IIT Bombay. Hours: ${hoursText(r)}. Shared at ${fmtTime(now)} via Dineout 360 — I’ll message when I’m back.`;
  return (
    <div className="cardp" style={{ margin: '12px 14px 0' }} data-testid="late-travel">
      <div className="row b small"><Car size={14} />Getting there {late ? '& back tonight' : '& back'}</div>
      <div className="xs muted" style={{ margin: '4px 0 6px' }}>{r.distanceKm} km from IIT Bombay main gate • {hoursText(r)} <span className="sim">simulated hours</span></div>
      {opts.map((o) => <div key={o.id} className="kv small"><span>{o.provider} {o.label}{o.vehicles > 1 ? ` ×${o.vehicles}` : ''} <span className="xs muted">~{o.pickupMin} min pickup</span></span><span className="row">{inr(o.totalFare)}{o.handoffUrl && <a className="link xs" href={o.handoffUrl} target="_blank" rel="noreferrer" style={{ marginLeft: 6 }}>open app</a>}</span></div>)}
      <div className="xs muted">Fares and pickup times are estimates, not live availability. Booking happens in the provider’s app.</div>
      <div className="row" style={{ gap: 6, marginTop: 8 }}>
        <button className="btn sm soft" onClick={() => { navigator.clipboard?.writeText(msg).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Copy size={13} /> : <Share2 size={13} />}{copied ? 'Copied' : 'Share plan with a trusted friend'}</button>
        <a className="btn sm ghost" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" aria-label="Share plan on WhatsApp"><MessageCircle size={13} /></a>
      </div>
      <div className="xs muted" style={{ marginTop: 6 }}><Info size={10} /> This shares your plan text only. It is not live tracking or an emergency service.</div>
    </div>
  );
}

/** Optional post-outing venue questionnaire. One review per booking; the women-preference category is
 *  opt-in and never shown with the reviewer's identity. */
export function VenueReviewForm({ r, bookingId }: { r: Restaurant; bookingId: string }) {
  const now = useNow(); useFeedbackVersion();
  const [v, setV] = useState({ comfort: 0, ambience: 0, location: 0, transport: 0 });
  const [rec, setRec] = useState<boolean | null>(null);
  const [women, setWomen] = useState(false);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  if (hasReviewed(bookingId)) return <div className="cardp" style={{ margin: 14 }} data-testid="venue-review"><div className="b small">Thanks — your review of {r.name} is in.</div><div className="xs muted">One review per visit. You can’t submit it twice.</div></div>;
  const Q: [keyof typeof v, string][] = [['comfort', 'How comfortable did you feel here?'], ['ambience', 'Ambience and staff'], ['location', 'How convenient was the location?'], ['transport', 'Was transport easy to arrange afterwards?']];
  const ok = Object.values(v).every((x) => x > 0) && rec !== null;
  return (
    <div className="cardp" style={{ margin: 14 }} data-testid="venue-review">
      <div className="b">Rate your visit to {r.name} <span className="xs muted">(optional)</span></div>
      {Q.map(([k, l]) => (
        <div key={k} className="between" style={{ padding: '5px 0' }}><span className="small">{l}</span>
          <span className="row" style={{ gap: 3 }}>{[1, 2, 3, 4, 5].map((n) => <button key={n} className={`rate5 ${v[k] >= n ? 'on' : ''}`} aria-label={`${l} ${n} of 5`} onClick={() => setV({ ...v, [k]: n })}>{n}</button>)}</span></div>
      ))}
      <div className="between" style={{ padding: '5px 0' }}><span className="small">Would you recommend it for an evening out?</span>
        <span className="row" style={{ gap: 4 }}><button className={`chip ${rec === true ? 'on' : ''}`} onClick={() => setRec(true)}>Yes</button><button className={`chip ${rec === false ? 'on' : ''}`} onClick={() => setRec(false)}>No</button></span></div>
      <textarea className="field" rows={2} style={{ width: '100%', padding: 8, borderRadius: 10, border: '1px solid var(--line)' }} placeholder="Anything others should know? (optional, no names or phone numbers)" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} />
      <label className="row xs" style={{ gap: 6, marginTop: 6, alignItems: 'flex-start' }}><input type="checkbox" checked={women} onChange={(e) => setWomen(e.target.checked)} /><span>Count my review towards <b>Preferred by Women</b>. Optional — tick only if it applies to you. Your answer is never shown to other people, and nothing changes about your booking either way.</span></label>
      <button className="btn block" style={{ marginTop: 8 }} disabled={!ok} onClick={() => { const done = submitReview(bookingId, { rid: r.id, at: now, ...v, recommendEvening: !!rec, womenCategory: women, text: text.trim() || undefined }); setMsg(done ? 'Saved' : 'Already submitted for this visit'); }}>Submit review</button>
      {msg && <div className="xs muted" style={{ marginTop: 4 }}>{msg}</div>}
      <div className="xs muted" style={{ marginTop: 6 }}>Prototype: saved on this device only and mixed with demo feedback. A live product would check the visit was real, moderate comments and let you edit or delete your review.</div>
    </div>
  );
}
