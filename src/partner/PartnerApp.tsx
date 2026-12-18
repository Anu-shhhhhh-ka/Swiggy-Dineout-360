// Restaurant partner console entry. Demo partner accounts: each one sees ONLY its own restaurant's
// bookings, kitchen tickets, preparation rules and ETA alerts — and never any research data
// (this bundle path doesn't load research results at all).
// NOTE: the demo sign-in is a convenience for judges, not security. Production partner access would use
// Supabase Auth with a partner role scoped by restaurant_id — kept separate from research admins.

import { LogOut, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RESTAURANTS } from '../data/seed';
import Dashboard from '../restaurant/Dashboard';
import { act, clock, getState } from '../store';

// Every listed Dineout restaurant has a console (computed at call time, after the campus module has
// added its restaurants). The original four keep their codes; others get NAME-DEMO.
const FIXED: Record<string, string> = { r1: 'TRATTORIA-DEMO', r2: 'PASTA-DEMO', r6: 'TANDOOR-DEMO', r4: 'BASIL-DEMO' };
export function partners() {
  return RESTAURANTS.map((r) => ({ rid: r.id, code: FIXED[r.id] ?? (r.name.replace(/[^A-Za-z ]/g, '').split(' ').find((w) => w.length > 2 && !/^the$/i.test(w)) ?? 'CAFE').toUpperCase() + '-DEMO' }));
}
const KEY = 'd360.partner';

export default function PartnerApp() {
  const fromUrl = location.pathname.match(/\/partner\/(r\d+)/)?.[1] ?? location.hash.match(/#\/partner\/(r\d+)/)?.[1] ?? null;
  const [rid, setRid] = useState<string | null>(() => sessionStorage.getItem(KEY));
  const [pick, setPick] = useState(fromUrl ?? 'r1');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { if (!getState().clock.running) clock.play(); }, []);
  const PARTNERS = partners();
  const p = PARTNERS.find((x) => x.rid === pick) ?? PARTNERS[0];
  const login = () => {
    if (code.trim().toUpperCase() !== p.code) { setErr('That demo code doesn’t match this restaurant.'); return; }
    sessionStorage.setItem(KEY, pick); setRid(pick); setErr('');
  };
  if (rid) {
    const r = RESTAURANTS.find((x) => x.id === rid)!;
    return (
      <div style={{ minHeight: '100vh', background: '#ececf1' }}>
        <div className="student-bar"><span className="row" style={{ gap: 8 }}><Store size={16} /><b>{r.name}</b><span className="xs muted">Dineout 360 partner console • demo account</span></span>
          <button className="xs b row" style={{ gap: 4 }} onClick={() => { sessionStorage.removeItem(KEY); setRid(null); }}><LogOut size={13} />Sign out</button></div>
        <div style={{ padding: 16, maxWidth: 1440, margin: '0 auto' }}><Dashboard rid={rid} partnerView /></div>
      </div>
    );
  }
  return (
    <div className="page" style={{ maxWidth: 520 }}>
      <div className="cardp" style={{ marginTop: 40, padding: 22 }}>
        <div className="row" style={{ gap: 10 }}><span className="spark"><Store size={16} /></span><div><div className="b" style={{ fontSize: 19 }}>Partner console</div><div className="small muted">Dineout 360 restaurant partners • Powai pilot (demo)</div></div></div>
        <div className="toast warn" style={{ margin: '14px 0' }}>Demo partner accounts for judges. Codes are shown below on purpose — this is not real authentication, and consoles only hold simulated restaurant data.</div>
        <label className="field">Restaurant<select value={pick} onChange={(e) => { setPick(e.target.value); setCode(''); setErr(''); }}>{PARTNERS.map((x) => <option key={x.rid} value={x.rid}>{RESTAURANTS.find((r) => r.id === x.rid)!.name}</option>)}</select></label>
        <label className="field" style={{ marginTop: 10 }}>Demo access code<input value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && login()} placeholder={p.code} /></label>
        {err && <div className="xs" style={{ color: 'var(--red)', marginTop: 6 }}>{err}</div>}
        <button className="btn block" style={{ marginTop: 14 }} onClick={login}>Open console</button>
        <table className="t" style={{ marginTop: 16 }}><thead><tr><th>Demo account</th><th>Code</th></tr></thead><tbody>{PARTNERS.map((x) => <tr key={x.rid}><td>{RESTAURANTS.find((r) => r.id === x.rid)!.name}</td><td><code>{x.code}</code></td></tr>)}</tbody></table>
        <div className="xs muted" style={{ marginTop: 10 }}>Tip: open the student app in another tab of this browser, book one of these restaurants and send a preorder — it appears only in that restaurant’s console. Untick “Simulated staff auto-accept” in the console to accept it yourself.</div>
        <button className="xs b" style={{ color: 'var(--or)', marginTop: 8 }} onClick={() => act.set({ autoPartner: false })}>Turn off simulated auto-accept now</button>
      </div>
    </div>
  );
}
