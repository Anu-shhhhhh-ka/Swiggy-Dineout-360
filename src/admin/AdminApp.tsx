// Private research dashboard at /research-admin.
// Security is enforced by the database, not this UI: data is only returned by admin_research_data(),
// which checks the signed-in Supabase user against research.admins. This screen just reflects that.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { BarChart3, Download, FileText, Filter, Lightbulb, ListChecks, LogOut, MessageSquareText, RefreshCw, Send, ShieldAlert, Table2, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SUPABASE_ANON_KEY, SUPABASE_URL, researchConfigured } from '../research/track';
import { FEATURE_LABEL, FUTURE_LABEL, NEED_LABEL, PROBLEM_LABEL, compute, feedbackCsv, findings, metricsCsv, pct, qualifier, secs, summaryMarkdown, wilson, type Filters, type Metrics, type RawData } from '../research/metrics';
import { act } from '../store';

let sb: SupabaseClient | null = null;
const client = () => (sb ??= createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'd360-admin-auth' } }));

function download(name: string, text: string, type = 'text/plain') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function AdminApp() {
  useEffect(() => { document.title = 'Dineout 360 — Research admin'; }, []);
  if (!researchConfigured) return <NotConfigured />;
  return <Gate />;
}

function NotConfigured() {
  return (
    <div className="page doc admin-page">
      <h1>Research admin</h1>
      <div className="toast warn" style={{ margin: 0 }}><ShieldAlert size={16} /><span>This build isn’t connected to a research database, so there is nothing to show and nothing is being collected. No sample data is displayed.</span></div>
      <h2>Connect Supabase (≈10 minutes)</h2>
      <ol>
        <li>Create a Supabase project. In <b>SQL Editor</b>, run <code>supabase/migrations/0001_research.sql</code>.</li>
        <li>In <b>Authentication → Users</b>, invite yourself (your email). Then run:<pre>{`insert into research.admins (user_id, email)\n  select id, email from auth.users where email = 'you@iitb.ac.in';`}</pre></li>
        <li>Copy the project URL and the <b>anon / publishable</b> key into <code>.env</code> as <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (never the service-role key), rebuild and redeploy.</li>
        <li>In <b>Authentication → URL configuration</b>, add <code>https://your-site/research-admin</code> as a redirect URL.</li>
      </ol>
      <p className="small muted">Full steps: DEPLOY.md in the project.</p>
    </div>
  );
}

function Gate() {
  const [stage, setStage] = useState<'loading' | 'signin' | 'code' | 'checking' | 'denied' | 'ok'>('loading');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const check = async () => {
    setStage('checking');
    const { data, error } = await client().rpc('is_research_admin');
    if (error) { setErr(error.message); setStage('denied'); return; }
    setStage(data === true ? 'ok' : 'denied');
  };
  useEffect(() => {
    client().auth.getSession().then(({ data }) => (data.session ? check() : setStage('signin')));
    const { data: sub } = client().auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN') check(); if (ev === 'SIGNED_OUT') setStage('signin'); });
    return () => sub.subscription.unsubscribe();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    setErr('');
    // shouldCreateUser:false — only accounts created/invited in Supabase can receive a code.
    const { error } = await client().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}/research-admin` } });
    if (error) setErr('If this email is registered as an admin, a sign-in code has been sent.'); // don't reveal which emails exist
    setStage('code');
  };
  const verify = async () => {
    setErr('');
    const { error } = await client().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    if (error) setErr('That code didn’t work. Request a new one.');
  };
  const signOut = async () => { await client().auth.signOut(); setStage('signin'); };

  if (stage === 'ok') return <Dashboard onSignOut={signOut} />;
  return (
    <div className="page admin-page" style={{ maxWidth: 460 }}>
      <div className="cardp" style={{ marginTop: 60, padding: 24 }}>
        <div className="row" style={{ gap: 10 }}><span className="spark"><BarChart3 size={16} /></span><div><div className="b" style={{ fontSize: 19 }}>Research admin</div><div className="small muted">Dineout 360 campus test • authorised researchers only</div></div></div>
        {stage === 'loading' || stage === 'checking' ? <p className="small muted" style={{ marginTop: 16 }}>{stage === 'checking' ? 'Checking access…' : 'Loading…'}</p> : null}
        {stage === 'signin' && <>
          <label className="field" style={{ marginTop: 16 }}>Admin email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="you@iitb.ac.in" autoComplete="email" /></label>
          <button className="btn block" style={{ marginTop: 12 }} disabled={!email.includes('@')} onClick={send}>Email me a sign-in code</button>
        </>}
        {stage === 'code' && <>
          <p className="small" style={{ marginTop: 14 }}>If <b>{email}</b> is an authorised account, we’ve sent a 6-digit code and a sign-in link.</p>
          <label className="field">Code<input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && verify()} /></label>
          <button className="btn block" style={{ marginTop: 12 }} disabled={code.trim().length < 6} onClick={verify}>Sign in</button>
          <button className="xs b" style={{ color: 'var(--or)', marginTop: 8 }} onClick={() => setStage('signin')}>Use a different email</button>
        </>}
        {stage === 'denied' && <>
          <div className="toast critical" style={{ margin: '16px 0 10px' }}><ShieldAlert size={16} />This account is not on the research-admin allowlist. No research data was returned.</div>
          <button className="btn soft block" onClick={signOut}>Sign out</button>
        </>}
        {err && <div className="xs muted" style={{ marginTop: 8 }}>{err}</div>}
        <div className="xs muted" style={{ marginTop: 16 }}>Access is enforced by the database: the research tables can’t be read with the public key, and only allowlisted accounts can run the analytics query.</div>
      </div>
    </div>
  );
}

type Tab = 'overview' | 'funnel' | 'engagement' | 'feedback' | 'sessions' | 'findings';

function Dashboard({ onSignOut }: { onSignOut: () => void }) {
  const [raw, setRaw] = useState<RawData | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('overview');
  const [f, setF] = useState<Filters & { internal: boolean }>({ cohort: 'all', completion: 'all', internal: false });
  const load = async () => {
    setLoading(true); setErr('');
    const { data, error } = await client().rpc('admin_research_data', { p_from: f.from ? new Date(f.from).toISOString() : null, p_to: f.to ? new Date(new Date(f.to).getTime() + 86_399_999).toISOString() : null, p_include_internal: f.internal });
    if (error) setErr(error.message); else setRaw(data as RawData);
    setLoading(false);
  };
  useEffect(() => { void load(); }, [f.from, f.to, f.internal]); // eslint-disable-line react-hooks/exhaustive-deps
  const m = useMemo(() => (raw ? compute(raw, f) : null), [raw, f]);

  const tabs: [Tab, string, typeof BarChart3][] = [['overview', 'Overview', BarChart3], ['funnel', 'Product funnel', ListChecks], ['engagement', 'Say vs do', Users], ['feedback', 'Need & feedback', MessageSquareText], ['sessions', 'Sessions', Table2], ['findings', 'Findings & export', Lightbulb]];
  return (
    <div className="admin">
      <aside className="admin-side">
        <div className="b" style={{ color: '#fff', padding: '4px 8px 2px' }}>Research admin</div>
        <div className="xs" style={{ color: '#9aa0aa', padding: '0 8px 14px' }}>Dineout 360 campus test • internal</div>
        {tabs.map(([k, l, I]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><I size={16} />{l}</button>)}
        <div style={{ flex: 1 }} />
        <button onClick={onSignOut}><LogOut size={15} />Sign out</button>
      </aside>
      <main className="admin-main">
        <div className="admin-filters">
          <Filter size={15} />
          <label>From <input type="date" value={f.from ?? ''} onChange={(e) => setF({ ...f, from: e.target.value || undefined })} /></label>
          <label>To <input type="date" value={f.to ?? ''} onChange={(e) => setF({ ...f, to: e.target.value || undefined })} /></label>
          <label>Cohort <select value={f.cohort} onChange={(e) => setF({ ...f, cohort: e.target.value })}><option value="all">All</option>{(m?.cohorts ?? []).map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label>Sessions <select value={f.completion} onChange={(e) => setF({ ...f, completion: e.target.value as Filters['completion'] })}><option value="all">All</option><option value="completed">Completed task</option><option value="incomplete">Started, not completed</option></select></label>
          <label title="Team/admin sessions are excluded from research metrics by default"><input type="checkbox" checked={f.internal} onChange={(e) => setF({ ...f, internal: e.target.checked })} /> include internal (team) traffic</label>
          <div style={{ flex: 1 }} />
          <span className="xs muted">{raw?.generated_at ? `Loaded ${new Date(raw.generated_at).toLocaleTimeString()}` : ''}</span>
          <button className="btn sm soft" onClick={load} disabled={loading}><RefreshCw size={13} />{loading ? 'Loading…' : 'Refresh'}</button>
        </div>
        {f.internal && <div className="toast warn" style={{ margin: '0 0 12px' }}>Showing internal team traffic. Turn this off before quoting any number.</div>}
        {err && <div className="toast critical" style={{ margin: '0 0 12px' }}>Couldn’t load research data: {err}</div>}
        {!m && !err && <div className="cardp muted">Loading research data…</div>}
        {m && m.empty && <Empty />}
        {m && !m.empty && (
          <>
            {tab === 'overview' && <Overview m={m} />}
            {tab === 'funnel' && <FunnelView m={m} />}
            {tab === 'engagement' && <Engagement m={m} />}
            {tab === 'feedback' && <FeedbackView m={m} />}
            {tab === 'sessions' && <Sessions m={m} />}
            {tab === 'findings' && <Findings m={m} raw={raw!} f={f} />}
          </>
        )}
      </main>
    </div>
  );
}

function Empty() {
  return (
    <div className="cardp" style={{ padding: 30, textAlign: 'center' }}>
      <div style={{ fontSize: 34 }}>📭</div>
      <div className="b" style={{ fontSize: 18, marginTop: 6 }}>No research data collected yet</div>
      <p className="small muted" style={{ maxWidth: 520, margin: '8px auto' }}>Share the public prototype link with students. Data appears here only after a visitor consents and interacts. Team traffic (opened with <code>?team=1</code> or while signed in as admin) is excluded.</p>
    </div>
  );
}

const Card = ({ title, sub, children, svgId }: { title: string; sub?: ReactNode; children: ReactNode; svgId?: string }) => (
  <section className="acard">
    <div className="between"><div><div className="b">{title}</div>{sub && <div className="xs muted">{sub}</div>}</div>
      {svgId && <button className="xs b row" style={{ gap: 4, color: 'var(--or-d)' }} onClick={() => { const el = document.getElementById(svgId); if (el) download(`${svgId}.svg`, new XMLSerializer().serializeToString(el), 'image/svg+xml'); }}><Download size={12} />SVG</button>}
    </div>
    <div style={{ marginTop: 10 }}>{children}</div>
  </section>
);

function Kpi({ label, value, sub, warn }: { label: string; value: ReactNode; sub?: ReactNode; warn?: string }) {
  return <div className="kpi"><div className="l">{label}</div><div className="v">{value}</div>{sub && <div className="xs muted">{sub}</div>}{warn && <div className="xs" style={{ color: 'var(--amber)' }}>{warn}</div>}</div>;
}

function Overview({ m }: { m: Metrics }) {
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="grid4">
        <Kpi label="Unique testers (approx.)" value={m.testers} sub={`${m.visitors} consented visitors • ${m.S} sessions`} />
        <Kpi label="Started tests" value={m.started} sub="challenge attempts" />
        <Kpi label="Completed tests" value={m.completed} sub="all four steps done" />
        <Kpi label="Completion rate" value={pct(m.completionRate.pct)} sub={`${m.completionRate.n} / ${m.completionRate.d} attempts`} warn={qualifier(m.completionRate.d)} />
        <Kpi label="Average usefulness" value={m.usefulness.mean !== null ? `${m.usefulness.mean.toFixed(2)} / 5` : '—'} sub={`n = ${m.usefulness.n} ratings`} warn={m.usefulness.n ? qualifier(m.usefulness.n) : ''} />
        <Kpi label="Likely to use" value={pct(m.futureUse.likely.pct)} sub={`Definitely + Probably • n = ${m.futureUse.n}`} />
        <Kpi label="Median completion time" value={secs(m.medianCompletionSec)} sub={`median session ${secs(m.medianSessionSec)}`} />
        <Kpi label="Feedback responses" value={m.feedbackN} sub={`need question: ${m.needs.n}`} />
      </div>
      <div className="grid2">
        <Card title="Usability metrics" sub="each with its numerator / denominator">
          <table className="t"><tbody>
            {([['Sessions using the AI', m.aiSessions], ['Restaurant selection conversion', m.selection], ['Demo booking conversion', m.booking], ['Ride comparison usage', m.rides], ['Preorder adoption (in prototype)', m.preorder]] as const).map(([l, r]) => (
              <tr key={l}><td>{l}<div className="xs muted">{r.def}</div></td><td className="b tnum" style={{ textAlign: 'right' }}>{pct(r.pct)}<div className="xs muted">{r.n} / {r.d}</div></td></tr>))}
            <tr><td>AI queries submitted<div className="xs muted">count of ai_query_submitted (text is never stored)</div></td><td className="b tnum" style={{ textAlign: 'right' }}>{m.aiQueries}</td></tr>
            <tr><td>Errors per session<div className="xs muted">app_error ÷ sessions</div></td><td className="b tnum" style={{ textAlign: 'right' }}>{m.errorsPerSession?.toFixed(2) ?? '—'}<div className="xs muted">{m.errors} errors • {m.sessionsWithErrors} sessions</div></td></tr>
          </tbody></table>
        </Card>
        <Card title="Feature abandonment" sub="opened the feature but didn’t finish it">
          <HBars id="abandon" rows={m.abandonment.map((a) => ({ label: a.label, value: a.abandonment ?? 0, note: `${a.started - a.finished} of ${a.started}` }))} color="#e43b4f" />
          <div className="xs muted" style={{ marginTop: 6 }}>{m.abandonment[0].def.replace('ai_assistant_opened', 'start event').replace('ai_query_submitted', 'finish event')}</div>
        </Card>
      </div>
      <Card title="Sessions per day" sub="consented sessions and completed tasks" svgId="daily"><Daily id="daily" rows={m.byDay} /></Card>
      <div className="xs muted">Visitor counts use anonymous browser IDs: one person on two devices counts twice. Bookings, rides and preorders are simulated; these numbers describe prototype behaviour, not real transactions.</div>
    </div>
  );
}

function FunnelView({ m }: { m: Metrics }) {
  const max = m.funnel[0].n || 1;
  return (
    <Card title="Product funnel (sessions)" sub="Strict: a session counts at a stage only if it reached every earlier stage. Percentages from database records." svgId="funnel">
      <svg id="funnel" viewBox={`0 0 760 ${m.funnel.length * 46 + 10}`} width="100%" role="img" aria-label="Product funnel" style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 820, display: 'block' }}>
        {m.funnel.map((s, i) => { const w = Math.max(4, (s.n / max) * 470); return (
          <g key={s.key} transform={`translate(0 ${i * 46 + 4})`}>
            <text x="0" y="24" fontSize="13" fill="#3d4152">{s.label}</text>
            <rect x="210" y="6" width={w} height="28" rx="6" fill={i === m.funnel.length - 1 ? '#1ba672' : '#fc8019'} opacity={1 - i * 0.06} />
            <text x={216 + w} y="25" fontSize="13" fontWeight="700" fill="#02060c">{s.n}</text>
            <text x="745" y="25" fontSize="12" textAnchor="end" fill="#686b78">{s.ofFirst !== null ? pct(s.ofFirst) : ''}{s.ofPrev !== null ? ` • ${pct(s.ofPrev)} of prev` : ''}</text>
          </g>); })}
      </svg>
      <table className="t" style={{ marginTop: 8 }}><thead><tr><th>Stage</th><th>Strict</th><th>Any order</th><th>% of opened</th><th>95% CI</th></tr></thead>
        <tbody>{m.funnel.map((s) => { const ci = wilson(s.n, m.funnel[0].n); return <tr key={s.key}><td>{s.label}</td><td className="tnum">{s.n}</td><td className="tnum muted">{s.loose}</td><td className="tnum">{pct(s.ofFirst)}</td><td className="tnum xs muted">{ci ? `${pct(ci[0])}–${pct(ci[1])}` : '—'}</td></tr>; })}</tbody></table>
      <div className="xs muted" style={{ marginTop: 6 }}>{qualifier(m.funnel[0].n)}</div>
    </Card>
  );
}

function Engagement({ m }: { m: Metrics }) {
  return (
    <div className="col" style={{ gap: 14 }}>
      <Card title="What students say vs what they do" sub="Blue: share of feedback respondents who named it the most valuable feature. Orange: share of those same respondents whose session actually used it." svgId="saydo">
        <svg id="saydo" viewBox={`0 0 760 ${m.sayDo.length * 54 + 30}`} width="100%" style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 820, display: 'block' }} role="img" aria-label="Say versus do">
          {m.sayDo.map((x, i) => (
            <g key={x.key} transform={`translate(0 ${i * 54 + 6})`}>
              <text x="0" y="22" fontSize="13" fill="#3d4152">{x.label}</text>
              <rect x="230" y="4" width={(x.say.pct ?? 0) * 440 + 2} height="16" rx="4" fill="#2c6ecb" />
              <text x={236 + (x.say.pct ?? 0) * 440} y="17" fontSize="11.5" fill="#02060c">said {pct(x.say.pct)} ({x.say.n}/{x.say.d})</text>
              <rect x="230" y="24" width={(x.doResp.pct ?? 0) * 440 + 2} height="16" rx="4" fill="#fc8019" />
              <text x={236 + (x.doResp.pct ?? 0) * 440} y="37" fontSize="11.5" fill="#02060c">did {pct(x.doResp.pct)} ({x.doResp.n}/{x.doResp.d})</text>
            </g>))}
        </svg>
        <div className="xs muted">“Did” uses the action that proves use (e.g. preorder submitted, not menu opened). Respondents n = {m.valued.n}. {qualifier(m.valued.n)}</div>
      </Card>
      <Card title="Feature engagement — all consented sessions" sub="share of sessions that actually used each feature" svgId="features">
        <HBars id="features" rows={m.featureUse.map((x) => ({ label: x.label, value: x.pct ?? 0, note: `${x.n} / ${x.d}` }))} color="#fc8019" />
      </Card>
    </div>
  );
}

function Dist({ id, rows, labels, n, color = '#fc8019' }: { id: string; rows: { key: string; n: number }[]; labels: Record<string, string>; n: number; color?: string }) {
  return <HBars id={id} rows={rows.map((r) => ({ label: labels[r.key] ?? r.key, value: n ? r.n / n : 0, note: `${r.n}` }))} color={color} />;
}

function FeedbackView({ m }: { m: Metrics }) {
  return (
    <div className="col" style={{ gap: 14 }}>
      <Card title="The original need — asked before using the prototype" sub={`“What’s the biggest inconvenience you face when planning dinner with friends?” • n = ${m.needs.n}`} svgId="needs">
        {m.needs.n ? <Dist id="needs" rows={[...m.needs.dist].sort((a, b) => b.n - a.n)} labels={NEED_LABEL} n={m.needs.n} color="#2c6ecb" /> : <div className="small muted">No answers yet.</div>}
        {m.needs.other.length > 0 && <div className="xs muted" style={{ marginTop: 6 }}>“Something else”: {m.needs.other.map((o) => `“${o}”`).join(' • ')}</div>}
      </Card>
      <div className="grid2">
        <Card title="How useful was this experience?" sub={`n = ${m.usefulness.n} • mean ${m.usefulness.mean?.toFixed(2) ?? '—'}`} svgId="useful"><Dist id="useful" rows={m.usefulness.dist} labels={{ 1: '1 — not useful', 2: '2', 3: '3', 4: '4', 5: '5 — very useful' }} n={m.usefulness.n} /></Card>
        <Card title="Would you use it for your next outing?" sub={`n = ${m.futureUse.n}`} svgId="future"><Dist id="future" rows={m.futureUse.dist} labels={FUTURE_LABEL} n={m.futureUse.n} /></Card>
        <Card title="Most valuable feature (stated)" sub={`n = ${m.valued.n}`} svgId="valued"><Dist id="valued" rows={[...m.valued.dist].sort((a, b) => b.n - a.n)} labels={FEATURE_LABEL} n={m.valued.n} color="#2c6ecb" /></Card>
        <Card title="Biggest problem or frustration" sub={`n = ${m.problems.n}`} svgId="problems"><Dist id="problems" rows={[...m.problems.dist].sort((a, b) => b.n - a.n)} labels={PROBLEM_LABEL} n={m.problems.n} color="#e43b4f" /></Card>
      </div>
      <Card title="Usefulness vs actual completion" sub="reported usefulness split by whether the session completed the task">
        <div className="grid2"><Kpi label="Completed the task" value={m.usefulCompleted.mean?.toFixed(2) ?? '—'} sub={`n = ${m.usefulCompleted.n}`} /><Kpi label="Did not complete" value={m.usefulIncomplete.mean?.toFixed(2) ?? '—'} sub={`n = ${m.usefulIncomplete.n}`} /></div>
      </Card>
      <Card title="Open-ended feedback" sub={`${m.openText.length} comments • shown as written`}>
        {m.openText.length ? m.openText.map((t, i) => <div key={i} className="quote">“{t.text}”<span className="xs muted"> — {t.completed ? 'completed task' : 'did not complete'} • {new Date(t.at).toLocaleDateString()}</span></div>) : <div className="small muted">No comments yet.</div>}
      </Card>
    </div>
  );
}

function Sessions({ m }: { m: Metrics }) {
  return (
    <Card title="Session summaries" sub="Anonymous, privacy-preserving: no inputs, chat text or identities are stored.">
      <div style={{ overflowX: 'auto' }}>
        <table className="t"><thead><tr><th>Session</th><th>Started</th><th>Duration</th><th>Mode</th><th>Steps</th><th>Last step</th><th>Completed</th><th>Feedback</th><th>Errors</th><th>Cohort</th><th>Device</th></tr></thead>
          <tbody>{m.sessionRows.map((r) => <tr key={r.id}><td><code>{r.id}</code></td><td>{new Date(r.start).toLocaleString()}</td><td>{secs(r.duration)}</td><td>{r.scenario}</td><td>{r.steps}/4</td><td className="xs">{r.lastStep?.replace(/_/g, ' ') ?? '—'}</td><td>{r.completed ? '✓' : ''}</td><td>{r.feedback ? '✓' : ''}</td><td>{r.errors || ''}</td><td>{r.cohort ?? '—'}</td><td>{r.device ?? '—'}</td></tr>)}</tbody></table>
      </div>
    </Card>
  );
}

function Findings({ m, raw, f }: { m: Metrics; raw: RawData; f: Filters }) {
  const list = findings(m);
  const [sent, setSent] = useState(false);
  const stamp = new Date().toISOString().slice(0, 10);
  const toDeck = () => {
    const topNeed = [...m.needs.dist].sort((a, b) => b.n - a.n)[0];
    const topValued = [...m.valued.dist].sort((a, b) => b.n - a.n)[0];
    act.research({
      sampleSize: String(m.S), testers: String(m.testers), started: String(m.started), completed: String(m.completed),
      completionRate: m.completionRate.pct !== null ? (m.completionRate.pct * 100).toFixed(0) : '',
      bookingConversion: m.bookingOfStarters.pct !== null ? (m.bookingOfStarters.pct * 100).toFixed(0) : '',
      preorderAdoption: m.preorder.pct !== null ? (m.preorder.pct * 100).toFixed(0) : '',
      usefulnessAvg: m.usefulness.mean !== null ? m.usefulness.mean.toFixed(1) : '', feedbackN: String(m.feedbackN),
      pctWillingToUse: m.futureUse.likely.pct !== null ? (m.futureUse.likely.pct * 100).toFixed(0) : '',
      topNeed: m.needs.n && topNeed.n ? `${NEED_LABEL[topNeed.key]} (${Math.round((topNeed.n / m.needs.n) * 100)}% of ${m.needs.n})` : '',
      topValued: m.valued.n && topValued.n ? `${FEATURE_LABEL[topValued.key]} (${Math.round((topValued.n / m.valued.n) * 100)}% of ${m.valued.n})` : '',
      sayDo: m.sayDo.filter((x) => x.say.d).map((x) => `${x.label}: said ${pct(x.say.pct)} / did ${pct(x.doResp.pct)}`).join('; '),
      funnel: m.funnel.map((x) => `${x.label}:${x.n}`).join('|'),
      quotes: m.openText.slice(0, 3).map((t) => t.text).join('\n'),
      researchStamp: `${stamp} • n=${m.S} sessions`,
    });
    setSent(true);
  };
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className="col" style={{ gap: 14 }}>
      <Card title="Research findings" sub="calculated from the data — with sample sizes, 95% intervals and confidence qualifiers">
        <div ref={ref} className="col" style={{ gap: 8 }}>
          {list.length ? list.map((x, i) => <div key={i} className="finding"><div>{x.text}</div><div className="xs muted">{x.ci ? `95% CI ${pct(x.ci[0])}–${pct(x.ci[1])} • ` : ''}n = {x.n}{x.note ? ` • ${x.note}` : ''}</div></div>) : <div className="small muted">Not enough data for findings yet.</div>}
        </div>
      </Card>
      <Card title="Export">
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn sm" onClick={() => download(`dineout360-research-summary-${stamp}.md`, summaryMarkdown(m, f), 'text/markdown')}><FileText size={14} />Research summary (.md)</button>
          <button className="btn sm ghost" onClick={() => download(`dineout360-metrics-${stamp}.csv`, metricsCsv(m), 'text/csv')}><Download size={14} />Aggregated metrics (.csv)</button>
          <button className="btn sm ghost" onClick={() => download(`dineout360-feedback-${stamp}.csv`, feedbackCsv(raw, m), 'text/csv')}><Download size={14} />Feedback responses (.csv)</button>
          <button className="btn sm dark" onClick={toDeck}><Send size={14} />{sent ? 'Sent to deck ✓' : 'Send numbers to the pitch deck'}</button>
        </div>
        <div className="xs muted" style={{ marginTop: 8 }}>Feedback CSV contains only what students chose to submit, keyed by an 8-character anonymous session prefix. “Send to deck” fills the deck’s research fields in this browser (open /studio#/deck). Charts on other tabs have SVG download buttons.</div>
      </Card>
    </div>
  );
}

function HBars({ id, rows, color }: { id: string; rows: { label: string; value: number; note: string }[]; color: string }) {
  return (
    <svg id={id} viewBox={`0 0 600 ${rows.length * 30 + 6}`} width="100%" style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 640, display: 'block' }} role="img">
      {rows.map((r, i) => (
        <g key={r.label} transform={`translate(0 ${i * 30 + 3})`}>
          <text x="0" y="17" fontSize="12.5" fill="#3d4152">{r.label}</text>
          <rect x="200" y="4" width="330" height="18" rx="4" fill="#f2f2f4" />
          <rect x="200" y="4" width={Math.max(2, r.value * 330)} height="18" rx="4" fill={color} />
          <text x="538" y="17" fontSize="12" fill="#02060c" fontWeight="700">{pct(r.value)}</text>
          <text x="598" y="17" fontSize="11" fill="#93959f" textAnchor="end">{r.note}</text>
        </g>))}
    </svg>
  );
}

function Daily({ id, rows }: { id: string; rows: { day: string; sessions: number; completed: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.sessions));
  const w = Math.max(24, Math.min(60, 700 / Math.max(rows.length, 1)));
  return (
    <svg id={id} viewBox={`0 0 ${Math.max(rows.length * w + 20, 300)} 160`} width="100%" height="160" style={{ fontFamily: 'system-ui, sans-serif' }}>
      {rows.map((r, i) => (
        <g key={r.day} transform={`translate(${i * w + 10} 0)`}>
          <rect x="2" y={130 - (r.sessions / max) * 110} width={w - 8} height={(r.sessions / max) * 110} rx="3" fill="#ffe3cc" />
          <rect x="2" y={130 - (r.completed / max) * 110} width={w - 8} height={(r.completed / max) * 110} rx="3" fill="#fc8019" />
          <text x={w / 2 - 2} y="146" fontSize="10" textAnchor="middle" fill="#686b78">{r.day.slice(5)}</text>
          <text x={w / 2 - 2} y={124 - (r.sessions / max) * 110} fontSize="10" textAnchor="middle" fill="#02060c">{r.sessions}</text>
        </g>))}
    </svg>
  );
}
