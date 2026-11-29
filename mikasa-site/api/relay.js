// Render Relay (Vercel) : le site parle à CE relais, et le relais parle au bot hébergé sur Render (ou un panel).
// Variable d'environnement Vercel (optionnelle) : BOT_URL = https://ton-bot.onrender.com  (sans "/" final)
const DEFAULT_BOT = 'https://mikasa-minibot-v1.onrender.com';
const ALLOWED = ['/pair', '/qr', '/qr-status', '/health'];

export default async function handler(req, res) {
  const base = (process.env.BOT_URL || process.env.PANEL_URL || DEFAULT_BOT).replace(/\/+$/, '');

  const p = String(req.query.p || '');
  const pathOnly = p.split('?')[0];
  if (!p.startsWith('/') || !ALLOWED.includes(pathOnly))
    return res.status(400).json({ error: 'Path not allowed.' });

  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 55000);
    const r = await fetch(base + p, { signal: ctrl.signal });
    clearTimeout(t);
    const text = await r.text();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(r.status).send(text);
  } catch (e) {
    return res.status(502).json({ error: 'Bot unreachable (Render may be waking up, retry in 30 s).' });
  }
}
