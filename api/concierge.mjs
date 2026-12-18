import { allow, concierge } from '../server/lib/core.mjs';
export const config = { maxDuration: 30 };
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0];
  if (!allow(ip)) return res.status(429).json({ error: 'Too many requests — try again in a minute' });
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (JSON.stringify(b).length > 200_000) return res.status(413).json({ error: 'payload too large' });
    return res.status(200).json(await concierge(b));
  } catch (e) { return res.status(e.status || 502).json({ error: String(e.message || e) }); }
}
