import { mcpProxy } from '../../server/lib/core.mjs';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const [code, body] = await mcpProxy(b); res.setHeader('Cache-Control', 'no-store'); return res.status(code).json(body);
}
