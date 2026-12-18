// LOCAL TEST BACKEND — NOT FOR PRODUCTION.
// A tiny stand-in for the slice of Supabase this app uses (PostgREST RPC + email-OTP auth), backed by an
// embedded Postgres (PGlite) running the REAL migration in supabase/migrations. It lets you run the full
// student → database → admin dashboard workflow on one laptop before you create a Supabase project,
// and it is what the automated acceptance tests use.
//
//   node supabase/dev/local-supabase.mjs        → http://localhost:54321
//   Build the app against it:  VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_ANON_KEY=local-anon-key npm run build
//   Admin login: admin@iitb.ac.in   Non-admin: member@example.com   OTP code (local only): 123456
//
// Env: PORT (54321), DB_DIR (persist data to this folder; default in-memory), ADMIN_EMAIL.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const PORT = Number(process.env.PORT || 54321);
const ANON = 'local-anon-key';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@iitb.ac.in';
const OTP = '123456';
const here = new URL('.', import.meta.url);

const db = new PGlite(process.env.DB_DIR || 'memory://');
const fresh = (await db.query(`select to_regnamespace('research') is null as fresh`)).rows[0].fresh;
if (fresh) {
  await db.exec(await readFile(new URL('../tests/supabase_shim.sql', here), 'utf8'));
  for (const f of ['0001_research.sql', '0002_v4_events.sql', '0003_plan_together.sql']) await db.exec(await readFile(new URL('../migrations/' + f, here), 'utf8'));
  const admin = randomUUID(), member = randomUUID();
  await db.query('insert into auth.users (id, email) values ($1, $2), ($3, $4)', [admin, ADMIN_EMAIL, member, 'member@example.com']);
  await db.query('insert into research.admins (user_id, email) values ($1, $2)', [admin, ADMIN_EMAIL]);
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (user) => { const now = Math.floor(Date.now() / 1000); return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 3600 })}.local-unsigned`; };
const claims = (token) => { try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()); } catch { return null; } };
const userJson = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: new Date().toISOString(), app_metadata: { provider: 'email' }, user_metadata: {}, created_at: new Date().toISOString() });
const session = (u) => ({ access_token: jwt(u), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r-' + u.id, user: userJson(u) });

const RPC = { plan_create: ['p_state'], plan_update: ['p_code', 'p_key', 'p_state', 'p_base_version'], plan_get: ['p_code'], plan_version: ['p_code'], plan_join: ['p_code', 'p_participant', 'p_name'], plan_member_op: ['p_code', 'p_participant', 'p_key', 'p_op'], ingest_events: ['p_events'], submit_feedback: ['p'], submit_presurvey: ['p'], is_research_admin: [], admin_research_data: ['p_from', 'p_to', 'p_include_internal'] };
let chain = Promise.resolve();
const serial = (fn) => (chain = chain.then(fn, fn));

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, accept-profile, content-profile, prefer, x-supabase-api-version', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const send = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', ...cors }); res.end(body === undefined ? '' : JSON.stringify(body)); };
async function readBody(req) { let s = ''; for await (const c of req) s += c; return s ? JSON.parse(s) : {}; }
async function userByEmail(email) { return (await db.query('select id::text, email from auth.users where lower(email) = lower($1)', [email])).rows[0]; }

http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204);
  const url = new URL(req.url, 'http://x');
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  try {
    // ---- auth (GoTrue subset) ----
    if (url.pathname === '/auth/v1/otp') { const b = await readBody(req); const u = await userByEmail(b.email || ''); if (u) console.log(`[otp] code for ${u.email}: ${OTP}`); return send(res, 200, {}); }
    if (url.pathname === '/auth/v1/verify') { const b = await readBody(req); const u = await userByEmail(b.email || ''); if (!u || b.token !== OTP) return send(res, 403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' }); return send(res, 200, session(u)); }
    if (url.pathname === '/auth/v1/user') { const c = claims(bearer); if (!c?.sub) return send(res, 401, { msg: 'invalid token' }); return send(res, 200, userJson({ id: c.sub, email: c.email })); }
    if (url.pathname === '/auth/v1/token') { const b = await readBody(req); const id = String(b.refresh_token || '').replace(/^r-/, ''); const u = (await db.query('select id::text, email from auth.users where id::text = $1', [id])).rows[0]; return u ? send(res, 200, session(u)) : send(res, 401, { msg: 'invalid refresh token' }); }
    if (url.pathname === '/auth/v1/logout') return send(res, 204);
    // ---- PostgREST RPC subset ----
    const m = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/);
    if (m && req.method === 'POST') {
      if (req.headers.apikey !== ANON) return send(res, 401, { message: 'Invalid API key' });
      const fn = m[1]; if (!(fn in RPC)) return send(res, 404, { code: 'PGRST202', message: `Could not find the function public.${fn}` });
      const args = await readBody(req);
      const c = bearer && bearer !== ANON ? claims(bearer) : null;
      const role = c?.sub ? 'authenticated' : 'anon';
      const names = RPC[fn].filter((k) => k in args);
      const params = names.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
      const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString();
      const out = await serial(async () => {
        await db.exec('reset role');
        await db.query(`select set_config('request.jwt.claims', $1, false), set_config('request.headers', $2, false)`, [c ? JSON.stringify(c) : '{}', JSON.stringify({ 'x-forwarded-for': ip })]);
        await db.exec(`set role ${role}`);
        try { return await db.query(`select public.${fn}(${names.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, params); }
        finally { await db.exec('reset role'); }
      });
      return send(res, 200, out.rows[0].r);
    }
    return send(res, 404, { message: 'not found' });
  } catch (e) {
    const code = e.code || '';
    const status = code === '42501' ? (bearer && bearer !== ANON ? 403 : 401) : code === 'P0429' ? 429 : code === 'P0002' ? 404 : code === '23505' ? 409 : 400;
    return send(res, status, { code, message: e.message });
  }
}).listen(PORT, () => console.log(`Local research backend on http://localhost:${PORT}  (admin: ${ADMIN_EMAIL}, OTP ${OTP})`));
