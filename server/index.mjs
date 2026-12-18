// Dineout 360 local server: serves the built app (dist/) and the same /api routes as Vercel (api/).
//   GET  /api/health      → which live integrations are configured (never returns secrets)
//   POST /api/concierge   → live AI turn via free providers (Groq → Gemini → OpenRouter → Anthropic)
//   POST /api/mcp/dineout → Swiggy Dineout MCP tools/call proxy
// Env: see server/lib/core.mjs. Run:  npm run build && GROQ_API_KEY=... node server/index.mjs
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allow, concierge, health, mcpProxy } from './lib/core.mjs';

const PORT = Number(process.env.PORT || 8787);
const DIST = join(fileURLToPath(new URL('.', import.meta.url)), '..', process.env.DIST || 'dist');
const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
async function body(req, limit = 200_000) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw new Error('payload too large'); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '');
    if (url.pathname === '/api/health') return json(res, 200, health());
    if (url.pathname === '/api/concierge' && req.method === 'POST') {
      if (!allow(ip)) return json(res, 429, { error: 'Too many requests — try again in a minute' });
      try { return json(res, 200, await concierge(await body(req))); } catch (e) { return json(res, e.status || 502, { error: String(e.message || e) }); }
    }
    if (url.pathname === '/api/mcp/dineout' && req.method === 'POST') { const [c, b] = await mcpProxy(await body(req)); return json(res, c, b); }
    const path = normalize(url.pathname === '/' ? '/index.html' : url.pathname).replace(/^(\.\.[/\\])+/, '');
    try { const f = await readFile(join(DIST, path)); res.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream' }); return res.end(f); }
    catch { const f = await readFile(join(DIST, 'index.html')); res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(f); }
  } catch (e) { json(res, 500, { error: String(e.message || e) }); }
}).listen(PORT, () => { const h = health(); console.log(`Dineout 360 server on http://localhost:${PORT}  (live AI: ${h.llm ? `${h.provider} ${h.model}` : 'off'}, Dineout MCP: ${h.mcp ? 'on' : 'off'})`); });
