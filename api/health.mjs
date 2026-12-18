import { health } from '../server/lib/core.mjs';
export default function handler(req, res) { res.setHeader('Cache-Control', 'no-store'); res.status(200).json(health()); }
