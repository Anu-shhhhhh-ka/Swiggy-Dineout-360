import { FastForward, Pause, Play, RotateCcw, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import Phone from './customer/Phone';
import Deck from './deck/Deck';
import Guide from './pages/Guide';
import Research from './pages/Research';
import { HERO_STEPS, SCENARIO_3, STEPS, WOMEN_STEPS } from './pages/story';
import { CPConsole } from './campus/campus';
import { fmtTime } from './engine/scheduler';
import { act, clock, useNow, useStore } from './store';

const ROUTES = [['demo', 'Demo (split view)'], ['customer', 'Customer app'], ['restaurant', 'Restaurant console'], ['deck', 'View Business Case'], ['research', 'Research inputs'], ['guide', 'Guide & limitations']] as const;
type Route = (typeof ROUTES)[number][0];

function useRoute(): Route {
  const h = useSyncExternalStore((l) => { window.addEventListener('hashchange', l); return () => window.removeEventListener('hashchange', l); }, () => location.hash);
  const r = h.replace('#/', '') as Route;
  return ROUTES.some(([k]) => k === r) ? r : 'demo';
}

function Clock() {
  const now = useNow();
  const c = useStore((s) => s.clock);
  return (
    <div className="clockbar">
      <span>Sim clock</span><span className="t tnum">{fmtTime(now)}</span>
      <button onClick={() => (c.running ? clock.pause() : clock.play())} aria-label={c.running ? 'Pause' : 'Play'}>{c.running ? <Pause size={12} /> : <Play size={12} />}</button>
      {[1, 10, 30, 60].map((x) => <button key={x} className={c.running && c.speed === x ? 'on' : ''} onClick={() => clock.setSpeed(x)}>×{x}</button>)}
      <button onClick={() => clock.jump(5)}><FastForward size={12} /> +5m</button>
      <button onClick={() => { if (confirm('Reset all demo data?')) { act.reset(); location.hash = '#/demo'; } }}><RotateCcw size={12} /> Reset demo</button>
    </div>
  );
}

function Story() {
  const step = useStore((s) => s.demoStep);
  const mode = useStore((s) => s.storyMode);
  const [open, setOpen] = useState(true);
  const [list, setList] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!open) return <div className="storybar"><button className="btn sm soft" onClick={() => setOpen(true)}>Show demo story</button></div>;
  const steps = mode === 'hero' ? HERO_STEPS : mode === 'women' ? WOMEN_STEPS : STEPS;
  const go = async (i: number) => { setBusy(true); try { await steps[i].run(); act.set({ demoStep: i + 1 }); } finally { setTimeout(() => setBusy(false), 600); } };
  const start = (m: 'hero' | 'full' | 'women') => { act.reset(); act.set({ storyMode: m }); setTimeout(async () => { setBusy(true); const ss = m === 'hero' ? HERO_STEPS : m === 'women' ? WOMEN_STEPS : STEPS; await ss[0].run(); act.set({ demoStep: 1 }); setBusy(false); }, 50); };
  const done = step >= steps.length;
  const last = steps[Math.max(0, step - 1)];
  const delayIdx = steps.findIndex((s) => s.title === 'Simulate 12-minute traffic delay');
  return (
    <div className="storybar">
      <div className="sb-step">{step === 0 ? 'Demo story' : <>{mode === 'hero' ? '2-min hero' : mode === 'women' ? 'Late night' : 'Full journey'}<div className="xs muted">Step {Math.min(step, steps.length)}/{steps.length}</div></>}</div>
      <div className="sb-say">{step === 0 ? <><b>Two ways to demo.</b> The 2-minute walkthrough jumps to the strongest idea — a kitchen timed to the group’s live ETA, with a before/after traffic delay. The full journey clicks through all 15 steps from discovery to split.</> : <><b>{last.title}.</b> {last.say}</>}
        {list && <ol className="sb-list">{steps.map((s, i) => <li key={s.title} className={i < step ? 'done' : i === step ? 'on' : ''}>{s.title}</li>)}</ol>}</div>
      <div className="row wrap" style={{ gap: 6, justifyContent: 'flex-end' }}>
        {step === 0 ? <>
          <button className="btn sm" disabled={busy} onClick={() => start('hero')}>Start 2-min walkthrough</button>
          <button className="btn sm ghost" disabled={busy} onClick={() => start('full')}>Full 15-step journey</button>
          <button className="btn sm ghost" disabled={busy} onClick={() => start('women')}>Late night: Preferred by Women</button>
        </> : <>
          <button className="btn sm soft" onClick={() => setList(!list)}>{list ? 'Hide steps' : 'All steps'}</button>
          {!done && <button className={`btn sm ${steps[step].title.startsWith('Simulate') ? 'delay' : ''}`} disabled={busy} onClick={() => go(step)}>{busy ? 'Working…' : `Next: ${steps[step].title}`}</button>}
          {step > 0 && step <= delayIdx + 1 && step >= delayIdx - 1 && SCENARIO_3.map((s) => <button key={s.title} className="btn sm ghost" onClick={() => s.run()} title={s.say}>{s.title.replace('Scenario 3a: ', '3a · ').replace('Scenario 3b: ', '3b · ')}</button>)}
          <button className="btn sm soft" onClick={() => act.reset()}>Restart</button>
        </>}
        <button className="btn sm soft" onClick={() => setOpen(false)} aria-label="Hide story"><X size={14} /></button>
      </div>
    </div>
  );
}

export default function App() {
  const route = useRoute();
  // Studio = team recording tool: never tracked; stories drive the partner side manually.
  useEffect(() => { act.set({ autoPartner: false }); }, []);
  useEffect(() => { document.title = `Dineout 360 — ${ROUTES.find(([k]) => k === route)?.[1]}`; }, [route]);
  return (
    <>
      <div className="topbar">
        <div className="brand"><span className="logo">🍽</span>Dineout 360 <span className="xs" style={{ color: '#9aa0aa', fontWeight: 600 }}>concept prototype</span></div>
        <nav className="tabs">{ROUTES.map(([k, l]) => <a key={k} href={`#/${k}`} className={route === k ? 'on' : ''}>{l}</a>)}</nav>
        <div className="grow" />
        <span className="mode" title="All integrations are simulated. No real bookings, rides or payments.">DEMO MODE</span>
        <Clock />
      </div>
      {route === 'demo' && <><Story /><div className="split"><Phone /><div className="dash-wrap"><CPConsole /></div></div></>}
      {route === 'customer' && <div className="solo"><Phone /></div>}
      {route === 'restaurant' && <div style={{ padding: 20, maxWidth: 1440, margin: '0 auto' }}><CPConsole /></div>}
      {route === 'deck' && <Deck />}
      {route === 'research' && <Research />}
      {route === 'guide' && <Guide />}
    </>
  );
}

declare global { interface Window { __dashTab?: string } }
