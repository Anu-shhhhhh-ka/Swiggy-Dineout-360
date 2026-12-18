import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { act, useStore } from '../store';
import { DEFAULTS, GROUPS, LABELS, SCENARIOS, evidence, run, withResearch, type Inputs } from './model';

const L = (n: number) => (n < 0 ? '−' : '') + '₹' + (Math.abs(n) >= 1e5 ? (Math.abs(n) / 1e5).toFixed(1) + 'L' : Math.round(Math.abs(n)).toLocaleString('en-IN'));
const KEY = 'dineout360.model.v2';

export default function Deck() {
  const [i, setI] = useState(0);
  const [inputs, setInputs] = useState<Inputs>(() => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULTS; } });
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(inputs)); } catch { /* */ } }, [inputs]);
  useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.target as HTMLElement).tagName === 'INPUT') return; if (e.key === 'ArrowRight') setI((x) => Math.min(4, x + 1)); if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1)); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);
  const slides = [<S1 key={1} />, <S2 key={2} />, <S3 key={3} />, <S4 key={4} inputs={inputs} setInputs={setInputs} />, <S5 key={5} />];
  return (
    <div className="deck-wrap">
      <div className="slide"><div className="slide-in">{slides[i]}<div className="foot"><span>Swiggy Food for Thought 2.0 • Dineout 360 — concept proposal, not a Swiggy product</span><span>{i + 1} / 5</span></div></div></div>
      <div className="row" style={{ gap: 14 }}>
        <button className="btn sm soft" disabled={i === 0} onClick={() => setI(i - 1)}><ChevronLeft size={16} />Prev</button>
        <div className="dots">{[0, 1, 2, 3, 4].map((k) => <button key={k} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Slide ${k + 1}`} />)}</div>
        <button className="btn sm" disabled={i === 4} onClick={() => setI(i + 1)}>Next<ChevronRight size={16} /></button>
      </div>
      <div className="xs muted">Use ← → keys. Slide 4 numbers are editable; values entered on the Research tab override assumptions.</div>
    </div>
  );
}

function Val({ v, unit = '' }: { v: string; unit?: string }) {
  return v ? <b style={{ color: 'var(--ink)' }}>{v}{unit}</b> : <span className="sim">Awaiting campus validation</span>;
}

function S1() {
  const r = useStore((s) => s.research);
  const steps = [['WhatsApp', 'Debate place, budget, time'], ['Dineout / Zomato', 'Compare offers, book'], ['Uber · Ola · Rapido', 'Compare fares, coordinate'], ['Arrive', 'Order, then wait for food'], ['Splitwise / UPI', 'Work out who owes what']];
  const num = (x: string) => parseFloat(x) || 0;
  const prio = [['Group coordination', num(r.pctCoordination)], ['Ride comparison', num(r.pctCompareFares)], ['Preorder / waiting', num(r.pctPreorderInterest)]].sort((a, b) => (b[1] as number) - (a[1] as number));
  const hasData = prio.some((p) => (p[1] as number) > 0);
  return (
    <>
      <div className="kick">01 · Campus insight</div>
      <h1>Booking is only one step. Planning the entire outing is the real friction.</h1>
      <div className="row" style={{ gap: '1cqw', alignItems: 'stretch' }}>
        {steps.map(([a, b], k) => (
          <div key={a} className="row" style={{ gap: '1cqw', flex: 1 }}>
            <div className="box" style={{ flex: 1, background: k === 1 ? 'var(--or-50)' : '#fafafb' }}><div className="b" style={{ fontSize: '1.3cqw' }}>{a}</div><div className="note">{b}</div></div>
            {k < steps.length - 1 && <ArrowRight size={18} color="var(--ink-4)" />}
          </div>
        ))}
      </div>
      <div className="note" style={{ margin: '.8cqw 0 1.6cqw' }}>Hypothesis: 5 apps, 1 group chat, no shared view of total cost or timing. Only the highlighted step is in Dineout today.</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '1.6cqw', alignItems: 'start' }}>
        <div className="ph-box">
          <div className="b" style={{ marginBottom: '.8cqw' }}>Primary research — IIT Bombay {r.sampleSize ? `(n = ${r.sampleSize})` : ''}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1cqw 1.6cqw', fontSize: '1.2cqw' }}>
            <div>Struggle to coordinate group plans: <Val v={r.pctCoordination} unit="%" /></div>
            <div>Compare ride fares across apps: <Val v={r.pctCompareFares} unit="%" /></div>
            <div>Typical outing budget: <Val v={r.typicalBudget ? '₹' + r.typicalBudget : ''} /></div>
            <div>Reported wait after ordering: <Val v={r.avgWaitMin} unit=" min" /></div>
            <div>Interested in preordering: <Val v={r.pctPreorderInterest} unit="%" /></div>
            <div>Would use Dineout 360: <Val v={r.pctWillingToUse} unit="%" /></div>
          </div>
          <div className="note" style={{ marginTop: '.8cqw' }}>{r.quotes ? `“${r.quotes.split('\n')[0]}”` : 'Student quotes: awaiting interviews'}</div>
        </div>
        <div className="box">
          <div className="b" style={{ marginBottom: '.4cqw' }}>Need, asked before showing the product</div>
          <div style={{ marginBottom: '.8cqw' }}>{r.topNeed ? <><b>{r.topNeed}</b><div className="note">Top answer to “biggest inconvenience planning dinner with friends” • {r.researchStamp}</div></> : <span className="sim">Awaiting campus test</span>}</div>
          <div className="b" style={{ marginBottom: '.6cqw' }}>How research sets priorities</div>
          {hasData ? prio.map(([k, v], n) => <div key={k as string} style={{ padding: '.3cqw 0' }}>{n + 1}. {k} — {v}%</div>) : <div className="note">Once results are entered, pillars are ranked by the share of students reporting each pain. Today’s order is a hypothesis: coordination → total cost → waiting.</div>}
        </div>
      </div>
    </>
  );
}

function S2() {
  const r2 = useStore((s) => s.research);
  const P = [['AI planning — one organiser, or Plan Together', 'One sentence becomes a shortlist with an all-in cost per person. One student can book and order for everyone — friends don’t need the app — or invite them to vote and keep a private budget.'], ['Transparent travel & total cost', 'Ride estimates side by side with hand-off to the provider app; food + travel per person before anyone commits. (Ride booking is a later partnership.)'], ['ETA-synchronised preordering', 'Dishes fire so they finish as the group arrives. The restaurant approves, controls the start and sees the live ETA — delays re-time unfired dishes.'], ['Split Smart', 'Tag each dish to who ate it (just me, any combination, everyone), split cabs only among riders, record who paid, and share the fewest repayments on WhatsApp.']];
  return (
    <>
      <div className="kick">02 · Proposed solution</div>
      <h1>Swiggy Dineout 360 — from plans to plates.</h1>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: '1cqw' }}>
        {P.map(([t, d], k) => <div key={t} className="box" style={{ borderTop: '0.4cqw solid var(--or)', padding: '.9cqw 1cqw' }}><div style={{ fontSize: '1.9cqw', fontWeight: 900, color: 'var(--or)' }}>{k + 1}</div><div className="b" style={{ fontSize: '1.3cqw', margin: '.3cqw 0' }}>{t}</div><div className="note" style={{ fontSize: '.95cqw' }}>{d}</div></div>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: '1.4cqw', marginTop: '1.6cqw' }}>
        <div className="box" style={{ background: 'var(--or-50)', borderColor: 'var(--or)' }}>
          <div className="b" style={{ fontSize: '1.35cqw', marginBottom: '.5cqw' }}>Why Swiggy, not another app</div>
          <ul style={{ margin: 0, paddingLeft: '1.3cqw', lineHeight: 1.5, fontSize: '1.05cqw' }}>
            <li><b>Supply already exists:</b> Dineout restaurants, slots and deals are reachable through Swiggy’s own MCP tools — a startup would have to sign each restaurant.</li>
            <li><b>Demand already exists:</b> students already order food on Swiggy; Dineout 360 adds an evening-out use case to an app they open daily.</li>
            <li><b>Restaurant trust and payments:</b> partners already settle with Swiggy, so a small preorder fee and approval workflow is an add-on, not a new vendor.</li>
            <li><b>ETA know-how:</b> timing food to a moving person is Swiggy’s core delivery skill, applied in reverse — the customer travels, the kitchen waits.</li>
          </ul>
        </div>
        <div className="col" style={{ gap: '.6cqw' }}>
          <div className="b" style={{ fontSize: '1.2cqw' }}>MVP scope for the pilot</div>
          {[['Core pilot (IIT Bombay / Powai)', 'Group dining: AI discovery, Dineout booking (MCP), one-organiser or optional Plan Together, ETA-timed preorder at 8–10 partners, Split Smart', true], ['Hand-off only', 'Ride comparison with deep links — no ride booking; Split Smart shares amounts, no money moves', false], ['Ecosystem, not launch', 'Campus food, tiffin, food-budget tracker, late-night + “Preferred by Women” (tested in the pilot only if the survey shows demand), Instamart, Scenes → “dinner after the event”: engagement opportunities, built later', false], ['Later', 'Ride booking, automated multi-party payments, real multi-device editing', false]].map(([a, b, on]) => (
            <div key={a as string} className="box" style={{ padding: '.7cqw 1cqw', background: on ? '#fff' : '#fafafb', borderStyle: on ? 'solid' : 'dashed' }}><b>{a}:</b> <span className="note" style={{ fontSize: '1cqw' }}>{b}</span></div>))}
          <div className="box" style={{ padding: '.6cqw 1cqw', background: r2.topValued ? '#fff' : '#fffaf0', borderStyle: r2.topValued ? 'solid' : 'dashed' }}><b>Students’ priority:</b> {r2.topValued ? <>{r2.topValued}<div className="note" style={{ fontSize: '.85cqw' }}>Say vs do — {r2.sayDo || '—'}</div></> : <span className="sim">Awaiting campus test</span>}</div>
          <div className="note">Dineout MCP is a booking API — not a kitchen or ride API. Preorder timing is a new partner service.</div>
        </div>
      </div>
    </>
  );
}

function S3() {
  const r = useStore((s) => s.research);
  const steps = ['Discover', 'Who’s joining', 'Reserve', 'Compare travel', 'Preorder', 'Sync kitchen', 'Dine', 'Split Smart'];
  const lanes: [string, number[]][] = [['Student', [0, 1, 2, 3, 4, 6, 7]], ['Swiggy platform', [0, 1, 2, 3, 4, 5, 7]], ['Mobility provider', [3, 5]], ['Restaurant', [2, 4, 5, 6]]];
  return (
    <>
      <div className="kick">03 · User journey</div>
      <h1>One shared itinerary from first message to final split.</h1>
      <div style={{ display: 'grid', gridTemplateColumns: '12cqw repeat(8,1fr)', gap: '.4cqw', alignItems: 'center' }}>
        <div />{steps.map((s, k) => <div key={s} className="b" style={{ textAlign: 'center', fontSize: '1.05cqw', background: 'var(--ink)', color: '#fff', borderRadius: '.5cqw', padding: '.5cqw .2cqw' }}>{k + 1}. {s}</div>)}
        {lanes.map(([l, on]) => [<div key={l} className="b" style={{ fontSize: '1.1cqw' }}>{l}</div>, ...steps.map((_, k) => <div key={l + k} style={{ height: '2.4cqw', borderRadius: '.5cqw', background: on.includes(k) ? 'var(--or-100)' : '#f5f5f7', border: on.includes(k) ? '1px solid var(--or)' : '1px solid transparent' }} />)])}
      </div>
      <TestedFunnel funnel={r.funnel} stamp={r.researchStamp} />
      <div className="grid2" style={{ gap: '1.6cqw', marginTop: '1.2cqw' }}>
        <div className="box" style={{ background: '#fafafb' }}><div className="b" style={{ fontSize: '1.4cqw' }}>Before</div>
          <ul style={{ margin: '.6cqw 0', paddingLeft: '1.4cqw', lineHeight: 1.6 }}><li>4–5 apps and a long group chat</li><li>Total cost unknown until the end</li><li>Food ordered after seating: wait {r.avgWaitMin ? <b>{r.avgWaitMin} min (survey)</b> : <span className="sim">awaiting validation</span>}</li><li>Manual bill maths</li></ul></div>
        <div className="box" style={{ background: 'var(--or-50)', borderColor: 'var(--or)' }}><div className="b" style={{ fontSize: '1.4cqw' }}>After (hypothesis to test)</div>
          <ul style={{ margin: '.6cqw 0', paddingLeft: '1.4cqw', lineHeight: 1.6 }}><li>One flow — one organiser can do it all</li><li>All-in cost per person before booking; budgets stay private</li><li>First dish within ~5 min of seating — <i>target, unverified</i></li><li>Split Smart: dishes by who ate them, cabs by who rode</li></ul></div>
      </div>
    </>
  );
}

function TestedFunnel({ funnel, stamp }: { funnel: string; stamp: string }) {
  const rows = funnel ? funnel.split('|').map((x) => { const i = x.lastIndexOf(':'); return { label: x.slice(0, i), n: Number(x.slice(i + 1)) }; }) : [];
  const max = rows[0]?.n || 1;
  if (!rows.length) return <div className="ph-box" style={{ marginTop: '1.2cqw', padding: '.7cqw 1cqw' }}><b>Tested journey:</b> <span className="sim">Awaiting campus test</span> <span className="note">— funnel from the hosted prototype appears here once students have used it.</span></div>;
  return (
    <div className="box" style={{ marginTop: '1.2cqw', padding: '.7cqw 1cqw' }}>
      <div className="between"><b>Tested with students — where they got to</b><span className="note">{stamp} • prototype behaviour, not real bookings</span></div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${rows.length}, 1fr)`, gap: '.5cqw', alignItems: 'end', height: '6.5cqw', marginTop: '.4cqw' }}>
        {rows.map((x) => <div key={x.label} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}><div className="b" style={{ textAlign: 'center', fontSize: '.95cqw' }}>{x.n}</div><div style={{ height: `${(x.n / max) * 4.5}cqw`, background: 'var(--or)', borderRadius: '.3cqw', minHeight: 2 }} /></div>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${rows.length}, 1fr)`, gap: '.5cqw' }}>{rows.map((x) => <div key={x.label} className="note" style={{ textAlign: 'center', fontSize: '.72cqw', lineHeight: 1.15 }}>{x.label}</div>)}</div>
    </div>
  );
}

function S4({ inputs, setInputs }: { inputs: Inputs; setInputs: (i: Inputs) => void }) {
  const research = useStore((s) => s.research);
  const { inputs: eff, sourced } = withResearch(inputs, research);
  const ev = evidence(research);
  const res = SCENARIOS.map((sc) => ({ k: sc.k, o: run(sc.adj(eff)) }));
  const base = res[1].o;
  const f1 = (n: number) => (isFinite(n) ? n.toFixed(1) : '—');
  const rows: [string, (o: ReturnType<typeof run>) => string, string?][] = [
    ['Completed incremental bookings / mo', (o) => Math.round(o.completed).toLocaleString('en-IN')],
    ['Contribution per completed booking', (o) => L(o.unit)],
    ['Campus contribution — pilot ops', (o) => L(o.campusPilot)],
    ['Campus contribution — at-scale ops', (o) => L(o.campusScale)],
    ['Break-even bookings / campus (scale)', (o) => isFinite(o.beBookingsScale) ? Math.round(o.beBookingsScale).toLocaleString('en-IN') : '—'],
    ['Campuses to cover shared platform', (o) => isFinite(o.campusesForPlatform) ? f1(o.campusesForPlatform) : 'not covered'],
  ];
  return (
    <>
      <div className="kick">04 · Business impact — per pilot campus, per month</div>
      <h1 style={{ marginBottom: '.8cqw', fontSize: '2.25cqw', maxWidth: '100%' }}>Each completed booking earns ~{L(base.unit)}. The pilot must prove ~{f1(base.upliftNeededScale)} pp uplift.</h1>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.08fr', gap: '1.2cqw', alignItems: 'start', fontSize: '.88cqw' }}>
        <div className="col" style={{ gap: '.7cqw' }}>
          <div className="ph-box" style={{ padding: '.7cqw .9cqw' }}>
            <div className="b" style={{ fontSize: '1.02cqw', marginBottom: '.3cqw' }}>Campus evidence (survey) — kept separate from assumptions</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.15cqw 1cqw' }}>
              {ev.map((e) => <div key={e.label} className="between" style={{ fontSize: '.8cqw' }}><span>{e.label}</span>{e.value ? <b>{e.value}</b> : <span className="sim" style={{ fontSize: '.62cqw' }}>Not yet collected</span>}</div>)}
            </div>
          </div>
          <div className="box" style={{ padding: '.6cqw .9cqw', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 1.2cqw' }}>
            {[1, 2].map((c) => (
              <div key={c}>{GROUPS.filter((g) => g.col === c).map((g) => (
                <div key={g.title}>
                  <div className="b" style={{ color: 'var(--or-d)', fontSize: '.8cqw', margin: '.35cqw 0 .1cqw' }}>{g.title}</div>
                  {g.keys.map((k) => (
                    <label key={k} className="between" title={sourced[k]} style={{ gap: '.4cqw', fontSize: '.8cqw', lineHeight: 1.15, padding: '.06cqw 0' }}>
                      <span>{LABELS[k]}{sourced[k] && <span className="pill green" style={{ fontSize: '.6cqw', marginLeft: 3, padding: '0 4px' }}>survey</span>}</span>
                      <input className="ed" style={{ fontSize: '.8cqw', padding: '.05cqw .3cqw', width: '5.6cqw' }} type="number" value={sourced[k] ? eff[k] : inputs[k]} disabled={!!sourced[k]} onChange={(e) => setInputs({ ...inputs, [k]: Number(e.target.value) })} />
                    </label>))}
                </div>))}
              </div>))}
            <div className="note" style={{ gridColumn: '1 / -1', fontSize: '.75cqw', marginTop: '.3cqw' }}>All assumptions, not Swiggy data. Incentives paid only on completed bookings. <button className="b" style={{ color: 'var(--or)' }} onClick={() => setInputs(DEFAULTS)}>Reset</button></div>
          </div>
        </div>
        <div className="col" style={{ gap: '.8cqw' }}>
          <div className="box" style={{ padding: '.8cqw 1cqw' }}>
            <div className="b" style={{ fontSize: '1.02cqw', marginBottom: '.4cqw' }}>Contribution per completed incremental reservation (base)</div>
            <div className="row" style={{ gap: '.5cqw', alignItems: 'stretch' }}>
              {[['Platform revenue', base.revPerBooking, 'var(--green)'], ['Preorder fee × attach', base.preorderPerBooking, 'var(--green)'], ['Student incentive', -eff.incentive, 'var(--red)'], ['= Contribution', base.unit, 'var(--ink)']].map(([l, v, c]) => (
                <div key={l as string} style={{ flex: 1, background: '#fafafb', borderRadius: '.5cqw', padding: '.45cqw .6cqw' }}><div className="note" style={{ fontSize: '.78cqw' }}>{l}</div><div className="b" style={{ color: c as string, fontSize: '1.25cqw' }}>{(v as number) >= 0 ? '+' : ''}{L(v as number)}</div></div>))}
            </div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.92cqw' }}>
            <thead><tr><th style={{ textAlign: 'left', padding: '.3cqw' }} />{res.map((r) => <th key={r.k} style={{ padding: '.35cqw', background: r.k === 'Base' ? 'var(--or-50)' : '#fafafb', borderRadius: '.4cqw' }}>{r.k}</th>)}</tr></thead>
            <tbody>{rows.map(([l, fn]) => <tr key={l}><td style={{ padding: '.32cqw', borderBottom: '1px solid var(--line)' }}>{l}</td>{res.map((r) => { const v = fn(r.o); return <td key={r.k} className="b tnum" style={{ textAlign: 'center', padding: '.32cqw', borderBottom: '1px solid var(--line)', color: v.startsWith('−') ? 'var(--red)' : undefined, background: r.k === 'Base' ? '#fffaf5' : undefined }}>{v}</td>; })}</tr>)}</tbody>
          </table>
          <div className="box" style={{ padding: '.6cqw 1cqw', borderStyle: research.completionRate ? 'solid' : 'dashed' }}>
            <b>Behavioural evidence (prototype test{research.researchStamp ? `, ${research.researchStamp}` : ''}):</b>{' '}
            {research.completionRate || research.usefulnessAvg || research.pctWillingToUse ? <>{[research.completionRate && <>task completion <b>{research.completionRate}%</b></>, research.bookingConversion && <>booking step <b>{research.bookingConversion}%</b></>, research.preorderAdoption && <>preorder after booking <b>{research.preorderAdoption}%</b></>, research.usefulnessAvg && <>usefulness <b>{research.usefulnessAvg}/5</b></>, research.pctWillingToUse && <>would use <b>{research.pctWillingToUse}%</b></>].filter(Boolean).map((x, i) => <span key={i}>{i ? ' • ' : ''}{x}</span>)}{research.feedbackN ? ` (n=${research.feedbackN})` : ''}<div className="note">Concept-test evidence, not commercial adoption. Financial rows below remain scenarios.</div></> : <span className="sim">Awaiting campus test</span>}
          </div>
          <div className="box" style={{ padding: '.7cqw 1cqw', background: '#fafafb', lineHeight: 1.45 }}>
            <b>Reading it honestly:</b> at base assumptions a campus does not yet pay for its pilot operations ({L(base.campusPilot)}/mo). With lean at-scale ops it breaks even at <b>~{Math.round(base.beBookingsScale)} completed incremental bookings/month ≈ {f1(base.upliftNeededScale)} pp</b> of campus group outings. That number is the pilot’s pass/fail line — not a forecast. Cannibalised bookings and no-shows earn nothing in this model.
          </div>
        </div>
      </div>
    </>
  );
}

function S5() {
  const research = useStore((s) => s.research);
  const inputs = (() => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULTS; } })();
  const base = run(withResearch(inputs, research).inputs);
  const phases = [['Weeks 0–4', 'Build & sign partners', 'Dineout MCP via server proxy (OAuth), one-organiser booking + optional Plan Together, Split Smart, partner preorder console on tablets; sign 8–10 Powai restaurants'], ['Weeks 5–12', 'IIT Bombay × Powai pilot', 'Launch via 2 student societies + ambassadors; weekly KPI review; A/B: AI planner vs. normal Dineout search'], ['Months 4–6', 'Scale only if the gates pass', 'Add 3 campus clusters with at-scale ops; then test ecosystem hooks (Scenes → “dinner after the event”, campus food budget) and ride/settlement partnerships']];
  const gates: [string, string][] = [
    ['Demand', `Incremental completed bookings ≥ ${Math.round(base.beBookingsScale)}/month by week 12 (≈ ${isFinite(base.upliftNeededScale) ? base.upliftNeededScale.toFixed(1) : '—'} pp uplift)`],
    ['Kitchen timing', 'Arrival → first dish ≤ 5 min for ≥ 70% of preorders; restaurant accepts within 5 min'],
    ['Restaurants', '≥ 6 of 10 partners keep using preorder after week 8; no rise in food waste reported'],
    ['Students', 'Split Smart opened in ≥ 50% of group bookings; repeat group within 30 days ≥ 25%; organiser-only bookings complete without friends signing up'],
    ['Risk', 'Preorder no-show ≤ 10% (with a small refundable hold if exceeded)'],
  ];
  return (
    <>
      <div className="kick">05 · Execution roadmap</div>
      <h1>A 12-week IIT Bombay pilot with clear go/no-go gates.</h1>
      <div className="grid3" style={{ gap: '1cqw' }}>{phases.map(([w, t, d]) => <div key={w} className="box" style={{ padding: '.9cqw 1.1cqw' }}><div className="xs b" style={{ color: 'var(--or)' }}>{w}</div><div className="b" style={{ fontSize: '1.3cqw' }}>{t}</div><div className="note" style={{ fontSize: '.98cqw' }}>{d}</div></div>)}</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: '1.2cqw', marginTop: '1.2cqw', fontSize: '.98cqw' }}>
        <div className="box" style={{ background: 'var(--or-50)', borderColor: 'var(--or)' }}>
          <div className="b" style={{ fontSize: '1.15cqw', marginBottom: '.4cqw' }}>Pilot gates (targets to test, not results)</div>
          {gates.map(([k, v]) => <div key={k} style={{ display: 'grid', gridTemplateColumns: '7.5cqw 1fr', gap: '.6cqw', padding: '.28cqw 0', borderTop: '1px solid var(--or-100)' }}><b>{k}</b><span>{v}</span></div>)}
        </div>
        <div className="col" style={{ gap: '.8cqw' }}>
          <div className="box"><div className="b">Pilot cost (12 weeks) <span className="sim">assumption</span></div><div style={{ marginTop: '.3cqw', lineHeight: 1.5 }}>Campus ops {L(inputs.opsPilot * 3)} • partner onboarding {L(inputs.partners * inputs.onboardPerPartner)} • incentives ~{L(base.completed * 3 * inputs.incentive)} • engineering from existing Dineout team</div></div>
          <div className="box"><div className="b">Partner requirements</div><div className="note" style={{ fontSize: '.95cqw' }}>Dine-in menu with prep times and stations; tablet or POS/KDS link; accept within 5 min; agreed no-show policy.</div></div>
          <div className="box"><div className="b">Dependencies & risks</div><div className="note" style={{ fontSize: '.95cqw' }}>Dineout MCP credentials + server proxy • mobility deep-link terms • kitchens ignoring timing → chef-controlled start + alerts • fare drift → always labelled estimates.</div></div>
        </div>
      </div>
    </>
  );
}

export function useDeckResearch() { return useStore((s) => s.research); }
export { act };
