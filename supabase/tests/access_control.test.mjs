// Access-control + validation tests for supabase/migrations/0001_research.sql.
// Runs the real migration in an embedded Postgres (PGlite) with a small Supabase shim.
// Usage: node supabase/tests/access_control.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const db = new PGlite();
const here = new URL('.', import.meta.url);
await db.exec(await readFile(new URL('supabase_shim.sql', here), 'utf8'));
for (const f of ['0001_research.sql', '0002_v4_events.sql', '0003_plan_together.sql']) await db.exec(await readFile(new URL('../migrations/' + f, here), 'utf8'));

const ADMIN = randomUUID(), USER = randomUUID();
await db.exec(`insert into auth.users values ('${ADMIN}', 'admin@iitb.ac.in'), ('${USER}', 'someone@example.com');
               insert into research.admins (user_id, email) values ('${ADMIN}', 'admin@iitb.ac.in');`);

async function as(role, sub, sql, params = []) {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [sub ? JSON.stringify({ sub, role }) : '{}']);
  await db.exec(`set role ${role}`);
  try { return await db.query(sql, params); } finally { await db.exec('reset role'); }
}
let pass = 0, fail = 0;
async function expectOk(name, fn) { try { const r = await fn(); console.log('PASS', name); pass++; return r; } catch (e) { console.log('FAIL', name, '→', e.message); fail++; } }
async function expectErr(name, fn, re) { try { await fn(); console.log('FAIL', name, '→ no error'); fail++; } catch (e) { if (re && !re.test(e.message)) { console.log('FAIL', name, '→ wrong error:', e.message); fail++; } else { console.log('PASS', name, `(${e.message.slice(0, 60)})`); pass++; } } }

const S1 = randomUUID(), V1 = randomUUID();
const ev = (name, extra = {}) => ({ event_id: randomUUID(), session_id: S1, visitor_id: V1, event_name: name, client_ts: new Date().toISOString(), screen: 'home', scenario: 'challenge', props: {}, ...extra });
const ingest = (role, sub, batch) => as(role, sub, 'select public.ingest_events($1::jsonb) as n', [JSON.stringify(batch)]);

// --- anonymous visitor: no read access at all
await expectErr('anon cannot SELECT research.events', () => as('anon', null, 'select * from research.events'), /permission denied/);
await expectErr('anon cannot SELECT research.feedback', () => as('anon', null, 'select * from research.feedback'), /permission denied/);
await expectErr('anon cannot call admin_research_data', () => as('anon', null, 'select public.admin_research_data()'), /permission denied/);
await expectErr('anon cannot call is_research_admin', () => as('anon', null, 'select public.is_research_admin()'), /permission denied/);
await expectErr('anon cannot INSERT directly into events', () => as('anon', null, `insert into research.events (event_id, session_id, visitor_id, event_name, client_ts) values ('${randomUUID()}','${S1}','${V1}','test_started', now())`), /permission denied/);

// --- ingestion works and validates
const r1 = await expectOk('anon can ingest a valid batch', () => ingest('anon', null, [ev('prototype_opened'), ev('research_consent_granted'), ev('test_started', { attempt_id: randomUUID() })]));
if (r1 && r1.rows[0].n !== 3) { console.log('FAIL inserted count', r1.rows[0].n); fail++; }
await expectErr('rejects unknown event name', () => ingest('anon', null, [ev('drop_table')]), /event_name_allowed|check/);
await expectErr('rejects oversized prop value', () => ingest('anon', null, [ev('app_error', { props: { error: 'x'.repeat(500) } })]), /invalid prop/);
await expectErr('rejects nested prop objects', () => ingest('anon', null, [ev('app_error', { props: { error: { a: 1 } } })]), /invalid prop/);
// --- v4 events: accepted; money/budget keys are rejected by the database itself
await expectOk('v4 events accepted (split, organiser mode, private guard)', () => ingest('anon', null, ['organiser_mode_selected', 'collaborative_mode_selected', 'guest_added', 'dish_allocation_changed', 'split_mode_selected', 'bill_split_viewed', 'private_budget_guard_enabled', 'budget_warning_displayed', 'payment_summary_shared'].map((n) => ev(n, { props: { surface: 'split' } }))));
await expectErr('rejects a budget value in props', () => ingest('anon', null, [ev('budget_warning_displayed', { props: { budget: 450 } })]), /props_no_money|check/);
await expectErr('rejects an amount in props', () => ingest('anon', null, [ev('payment_summary_shared', { props: { amount: 200 } })]), /props_no_money|check/);
await expectErr('rejects batch > 50', () => ingest('anon', null, Array.from({ length: 51 }, () => ev('menu_item_added'))), /1-50/);
await expectErr('rejects mixed sessions in one batch', () => ingest('anon', null, [ev('menu_opened'), { ...ev('menu_opened'), session_id: randomUUID() }]), /mixed sessions/);
await expectErr('rejects stale timestamps', () => ingest('anon', null, [ev('menu_opened', { client_ts: '2020-01-01T00:00:00Z' })]), /out of range/);

// --- dedupe
const dup = ev('menu_opened');
await ingest('anon', null, [dup]);
const again = await ingest('anon', null, [dup]);
console.log(again.rows[0].n === 0 ? 'PASS same event_id stored once' : 'FAIL dedupe by event_id'); again.rows[0].n === 0 ? pass++ : fail++;
const once = await ingest('anon', null, [ev('prototype_opened')]);
console.log(once.rows[0].n === 0 ? 'PASS once-per-session milestone deduplicated' : 'FAIL milestone dedupe'); once.rows[0].n === 0 ? pass++ : fail++;

// --- rate limit (120 events / session / minute)
const S2 = randomUUID(), V2 = randomUUID();
const ev2 = () => ({ ...ev('menu_item_added'), session_id: S2, visitor_id: V2 });
let limited = false;
for (let i = 0; i < 4; i++) { try { await ingest('anon', null, Array.from({ length: 40 }, ev2)); } catch (e) { if (/rate limit/.test(e.message)) limited = true; } }
console.log(limited ? 'PASS per-session rate limit enforced' : 'FAIL rate limit'); limited ? pass++ : fail++;

// --- feedback validation
const fb = (o) => as('anon', null, 'select public.submit_feedback($1::jsonb)', [JSON.stringify({ session_id: S1, visitor_id: V1, ...o })]);
await expectErr('feedback rejects usefulness 6', () => fb({ usefulness: 6 }), /check/);
await expectErr('feedback rejects unknown option', () => fb({ future_use: 'yes!!' }), /check/);
await expectOk('feedback accepts valid answers (all optional)', () => fb({ usefulness: 4, future_use: 'probably', improve: 'fewer steps\u0007' }));
await expectOk('feedback resubmission replaces the response, no duplicate', () => fb({ usefulness: 5, future_use: 'probably', improve: 'fewer steps\u0007' }));
await expectOk('v4: Split Smart is a valid most-valued feature', () => fb({ usefulness: 5, future_use: 'probably', valued_feature: 'split_smart', improve: 'fewer steps\u0007' }));
await expectOk('presurvey accepts a valid answer', () => as('anon', null, 'select public.submit_presurvey($1::jsonb)', [JSON.stringify({ session_id: S1, visitor_id: V1, inconvenience: 'agreeing_place' })]));
await expectErr('presurvey rejects unknown option', () => as('anon', null, 'select public.submit_presurvey($1::jsonb)', [JSON.stringify({ session_id: S1, visitor_id: V1, inconvenience: 'hack' })]), /check/);

// --- signed-in but not allowlisted
await expectErr('non-admin user: admin_research_data → not authorised', () => as('authenticated', USER, 'select public.admin_research_data()'), /not authorised/);
const na = await as('authenticated', USER, 'select public.is_research_admin() as a');
console.log(na.rows[0].a === false ? 'PASS non-admin is_research_admin = false' : 'FAIL non-admin flag'); na.rows[0].a === false ? pass++ : fail++;
await expectErr('non-admin user cannot SELECT research tables', () => as('authenticated', USER, 'select * from research.feedback'), /permission denied/);

// --- admin traffic is flagged internal and excluded by default
const S3 = randomUUID(), V3 = randomUUID();
await ingest('authenticated', ADMIN, [{ ...ev('test_started', { attempt_id: randomUUID() }), session_id: S3, visitor_id: V3 }]);
const d = await expectOk('admin can read research data', () => as('authenticated', ADMIN, 'select public.admin_research_data() as d'));
if (d) {
  const data = d.rows[0].d;
  const adminSeen = data.sessions.some((s) => s.session_id === S3);
  console.log(!adminSeen ? 'PASS admin testing session excluded from research data' : 'FAIL admin session leaked into metrics'); !adminSeen ? pass++ : fail++;
  const fbRows = data.feedback.filter((f) => f.session_id === S1);
  console.log(fbRows.length === 1 && fbRows[0].usefulness === 5 && fbRows[0].improve === 'fewer steps' ? 'PASS feedback stored once, updated, control chars stripped' : 'FAIL feedback row ' + JSON.stringify(fbRows)); fbRows.length === 1 && fbRows[0].usefulness === 5 && fbRows[0].improve === 'fewer steps' ? pass++ : fail++;
  const withInternal = await as('authenticated', ADMIN, 'select public.admin_research_data(null, null, true) as d');
  const ok = withInternal.rows[0].d.sessions.some((s) => s.session_id === S3); console.log(ok ? 'PASS internal sessions visible only when explicitly included' : 'FAIL include_internal'); ok ? pass++ : fail++;
}
const rl = await db.query('select count(*)::int as c from research.rate_limits');
console.log(`(rate-limit buckets: ${rl.rows[0].c})`);
// --- v4.1 Plan Together: private tables, function-only access
await expectErr('anon cannot SELECT dine.plans', () => as('anon', null, 'select * from dine.plans'), /permission denied/);
await expectErr('anon cannot SELECT dine.members', () => as('anon', null, 'select * from dine.members'), /permission denied/);
const pst = JSON.stringify({ group: { participants: [{ id: 'p1', name: 'A', isOrganiser: true, joined: true, diet: 'any', vote: null, arrival: '20:00' }, { id: 'p2', name: 'R', isOrganiser: false, joined: false, diet: 'any', vote: null, arrival: '20:00' }] }, cart: [], split: { alloc: {}, allocQty: {} }, draft: { guests: 2 } });
const pc = await expectOk('anon can create a plan', () => as('anon', null, 'select public.plan_create($1::jsonb) as r', [pst]));
const plan = pc?.rows[0].r;
const pj = await expectOk('friend can join as an unclaimed guest', () => as('anon', null, 'select public.plan_join($1, $2, $3) as r', [plan.code, 'p2', null]));
const mem = pj?.rows[0].r;
await expectErr('the same guest cannot be claimed twice', () => as('anon', null, 'select public.plan_join($1, $2, $3) as r', [plan.code, 'p2', null]), /already joined/);
await expectErr('nobody can claim the organiser', () => as('anon', null, 'select public.plan_join($1, $2, $3) as r', [plan.code, 'p1', null]), /organiser/);
await expectOk('member can vote', () => as('anon', null, 'select public.plan_member_op($1, $2, $3, $4::jsonb)', [plan.code, 'p2', mem.member_key, JSON.stringify({ type: 'vote', restaurantId: 'r1' })]));
await expectErr('member key cannot rewrite the plan', () => as('anon', null, 'select public.plan_update($1, $2, $3::jsonb, 1)', [plan.code, mem.member_key, pst]), /not the organiser/);
await expectErr('wrong member key is refused', () => as('anon', null, 'select public.plan_member_op($1, $2, $3, $4::jsonb)', [plan.code, 'p2', 'nope', JSON.stringify({ type: 'vote', restaurantId: 'r2' })]), /not a member/);
const conflict = await expectOk('stale organiser write returns a conflict, not an overwrite', () => as('anon', null, 'select public.plan_update($1, $2, $3::jsonb, 1) as r', [plan.code, plan.organiser_key, pst]));
if (conflict && conflict.rows[0].r.conflict !== true) { console.log('FAIL conflict flag missing'); fail++; }
const got = await as('anon', null, 'select public.plan_get($1) as r', [plan.code]);
if (got.rows[0].r.state.group.participants[1].vote !== 'r1') { console.log('FAIL vote not stored'); fail++; } else { console.log('PASS vote stored server-side'); pass++; }
if (JSON.stringify(got.rows[0].r).includes('key')) { console.log('FAIL plan_get leaks a key'); fail++; } else { console.log('PASS plan_get never returns keys'); pass++; }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
