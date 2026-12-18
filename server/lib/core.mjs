// Shared server logic for both the local Node server (server/index.mjs) and Vercel functions (api/).
// Holds every secret server-side. The browser never sees an API key.
//
// Live AI — free providers first, tried in this order, skipping any without a key:
//   AI_BASE_URL + AI_API_KEY (+ AI_MODEL)  any OpenAI-compatible endpoint (also used by tests)
//   GROQ_API_KEY       Groq free plan, no card needed          (GROQ_MODEL,  default llama-3.3-70b-versatile)
//   GEMINI_API_KEY     Google AI Studio free tier             (GEMINI_MODEL, default gemini-2.5-flash)
//   OPENROUTER_API_KEY OpenRouter free models (~50 req/day)  (OPENROUTER_MODEL, default openrouter/free)
//   ANTHROPIC_API_KEY  paid, optional                         (ANTHROPIC_MODEL)
// If a provider fails or is rate-limited, the next one is tried; if all fail the app falls back to its
// offline planner and says so. Model names change — check the provider console and override if needed.
//
// Dineout MCP: SWIGGY_MCP_TOKEN (+ SWIGGY_MCP_URL). Read tools free; book_table needs confirmed: true.

const env = (k, d = '') => (globalThis.process?.env?.[k] ?? d);

export function providers() {
  const list = [];
  if (env('AI_BASE_URL') && env('AI_API_KEY')) list.push({ name: 'custom', kind: 'openai', base: env('AI_BASE_URL'), key: env('AI_API_KEY'), model: env('AI_MODEL', 'default') });
  if (env('GROQ_API_KEY')) list.push({ name: 'Groq', kind: 'openai', base: 'https://api.groq.com/openai/v1', key: env('GROQ_API_KEY'), model: env('GROQ_MODEL', 'llama-3.3-70b-versatile') });
  if (env('GEMINI_API_KEY')) list.push({ name: 'Gemini', kind: 'openai', base: 'https://generativelanguage.googleapis.com/v1beta/openai', key: env('GEMINI_API_KEY'), model: env('GEMINI_MODEL', 'gemini-2.5-flash') });
  if (env('OPENROUTER_API_KEY')) list.push({ name: 'OpenRouter', kind: 'openai', base: 'https://openrouter.ai/api/v1', key: env('OPENROUTER_API_KEY'), model: env('OPENROUTER_MODEL', 'openrouter/free') });
  if (env('ANTHROPIC_API_KEY')) list.push({ name: 'Anthropic', kind: 'anthropic', base: env('ANTHROPIC_BASE_URL', 'https://api.anthropic.com'), key: env('ANTHROPIC_API_KEY'), model: env('ANTHROPIC_MODEL', 'claude-sonnet-5-5') });
  return list;
}

export function health() {
  const p = providers();
  return { llm: p.length > 0, provider: p[0]?.name, model: p[0]?.model, fallbacks: p.slice(1).map((x) => x.name), mcp: !!env('SWIGGY_MCP_TOKEN') };
}

export const SYSTEM = `You are "Swiggy AI", the dining planner inside a Swiggy Dineout concept prototype for IIT Bombay students in Powai, Mumbai.
Rules:
- Use ONLY the restaurants, numbers, slots, opening hours and evidence in the CONTEXT JSON. Never invent restaurants, prices, offers, ratings, reviews or availability.
- Quote numbers as given (estimatePerPerson, openDinnerSlots, hours, womenPref). Say "estimate" for costs. Fares, offers, hours and review scores are simulated demo data.
- "Preferred by Women" is a community-preference badge from (demo) feedback, NOT a safety guarantee. Only call a venue women-preferred if its womenPref.badge is true, mention its evidence (rating, eligible reviews), and never call any place safe or unsafe. No badge only means not enough or mixed feedback.
- For late-night requests use hours (simulated) and say so. If nothing matches all the constraints, say that honestly instead of stretching them.
- Never say a table is booked or changed. To book or move a booking, return an action; the app asks the user to confirm.
- Friends' personal budgets are private and not in CONTEXT; only use budgets the user states.
- Ask at most one short follow-up question when something essential (party size, time) is missing.
- Keep "reply" under 90 words, friendly, plain English. You may answer small talk briefly, then steer back to planning.
Return ONLY a JSON object, no prose or code fences around it:
{"reply": string,
 "intentPatch": {"party"?: number, "budget"?: number, "tightestBudget"?: number, "cuisine"?: string, "time"?: "HH:MM", "diet"?: "veg"|"jain"|"vegan"|"any", "womenPref"?: boolean, "openAt"?: "HH:MM"},
 "restaurantIds": string[] (0-3 ids from CONTEXT, best first),
 "action": {"type": "none"|"propose_booking"|"propose_time_change"|"open_group"|"set_travel", "restaurantId"?: string, "time"?: "HH:MM", "rideId"?: string}}`;

function buildMessages(payload) {
  const messages = (payload.messages || []).slice(-12).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: String(m.text || '').slice(0, 2000) }));
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length) throw Object.assign(new Error('no user message'), { status: 400 });
  const last = messages[messages.length - 1];
  last.content = `CONTEXT:\n${JSON.stringify(payload.context ?? {}).slice(0, 60_000)}\n\nUSER: ${last.content}`;
  return messages;
}

function parseJson(text) {
  const t = String(text || '').replace(/```(?:json)?/g, '');
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('model returned no JSON');
  return JSON.parse(m[0]);
}

async function callOne(p, messages, timeoutMs) {
  const ctl = new AbortController(); const id = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    if (p.kind === 'anthropic') {
      const r = await fetch(`${p.base}/v1/messages`, { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', 'x-api-key': p.key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: p.model, max_tokens: 700, system: SYSTEM, messages }) });
      if (!r.ok) throw Object.assign(new Error(`${p.name} HTTP ${r.status}`), { status: r.status });
      const d = await r.json();
      return parseJson((d.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(''));
    }
    const r = await fetch(`${p.base.replace(/\/$/, '')}/chat/completions`, { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` },
      body: JSON.stringify({ model: p.model, temperature: 0.3, max_tokens: 700, messages: [{ role: 'system', content: SYSTEM }, ...messages] }) });
    if (!r.ok) throw Object.assign(new Error(`${p.name} HTTP ${r.status}`), { status: r.status });
    const d = await r.json();
    return parseJson(d.choices?.[0]?.message?.content);
  } finally { clearTimeout(id); }
}

/** One concierge turn: try each configured provider in order. Returns { turn, provider, model }. */
export async function concierge(payload, { timeoutMs = 15000 } = {}) {
  const list = providers();
  if (!list.length) throw Object.assign(new Error('Live AI not configured'), { status: 503 });
  const messages = buildMessages(payload);
  const errors = [];
  for (const p of list) {
    try { const turn = await callOne(p, structuredClone(messages), timeoutMs); return { ...turn, _provider: p.name, _model: p.model }; }
    catch (e) { errors.push(String(e.message || e)); }
  }
  throw Object.assign(new Error('All AI providers failed: ' + errors.join(' | ')), { status: 502 });
}

// --- simple per-IP limiter (best effort; serverless instances each keep their own window) ---
const hits = new Map();
export function allow(ip, max = 20) {
  const now = Date.now(), w = Math.floor(now / 60000), k = `${ip}:${w}`;
  const n = (hits.get(k) ?? 0) + 1; hits.set(k, n);
  if (hits.size > 5000) for (const key of hits.keys()) if (!key.endsWith(`:${w}`)) hits.delete(key);
  return n <= max;
}

// --- Swiggy Dineout MCP proxy ---
const READ_TOOLS = new Set(['search_restaurants_dineout', 'get_restaurant_details', 'get_available_slots', 'get_booking_status', 'get_payment_options', 'check_payment_status']);
const CONFIRM_TOOLS = new Set(['book_table', 'create_cart', 'confirm_order']);
let rpcId = 1; let initialised = false;
async function rpc(method, params) {
  const r = await fetch(env('SWIGGY_MCP_URL', 'https://mcp.swiggy.com/dineout'), { method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${env('SWIGGY_MCP_TOKEN')}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: rpcId++, method, params }) });
  const data = await r.json();
  if (data.error) throw Object.assign(new Error(data.error.message || 'MCP error'), { code: data.error.code });
  return data.result;
}
const safeParse = (t) => { try { return JSON.parse(t); } catch { return { text: t }; } };
export async function mcpProxy(b) {
  if (!env('SWIGGY_MCP_TOKEN')) return [503, { error: 'Dineout MCP not configured' }];
  if (!READ_TOOLS.has(b.tool) && !CONFIRM_TOOLS.has(b.tool)) return [400, { error: 'tool not allowed' }];
  if (CONFIRM_TOOLS.has(b.tool) && b.confirmed !== true) return [409, { error: 'explicit user confirmation required' }];
  try {
    if (!initialised) { await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'dineout360-proxy', version: '0.3.0' } }); initialised = true; }
    const result = await rpc('tools/call', { name: b.tool, arguments: b.arguments || {} }); // never retried: book_table is not idempotent
    return [200, { ok: true, data: result?.structuredContent ?? (result?.content?.[0]?.text ? safeParse(result.content[0].text) : result) }];
  } catch (e) { return [e.code === -32001 ? 401 : e.code === -32000 ? 429 : 502, { ok: false, error: String(e.message || e), code: e.code }]; }
}
