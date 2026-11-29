/*
  tunnel.js — lance Cloudflare Tunnel (cloudflared) automatiquement avec le bot.
  - Sans config  : "quick tunnel" -> lien https://xxxx.trycloudflare.com (change à chaque redémarrage)
  - Avec TUNNEL_TOKEN dans .env : tunnel nommé -> ton propre domaine, lien fixe
*/
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(__dirname, 'cloudflared');
const URL_FILE = path.join(__dirname, 'data', 'tunnel-url.txt');
const PORT = process.env.SERVER_PORT || process.env.PORT || 3000;

async function ensureBinary() {
  if (fs.existsSync(BIN)) return;
  const arch = process.arch === 'arm64' ? 'arm64' : 'amd64';
  const url = `https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${arch}`;
  console.log(`⬇️ Downloading cloudflared (${arch})...`);
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok) throw new Error(`download failed (${r.status})`);
  fs.writeFileSync(BIN, Buffer.from(await r.arrayBuffer()));
  fs.chmodSync(BIN, 0o755);
  console.log('✅ cloudflared ready.');
}

export async function startTunnel() {
  if (process.env.TUNNEL === 'off') return;
  try { await ensureBinary(); } catch (e) { console.log(`⚠️ Tunnel disabled: ${e.message}`); return; }

  const token = process.env.TUNNEL_TOKEN;
  const args = token
    ? ['tunnel', '--no-autoupdate', '--protocol', 'http2', 'run', '--token', token]
    : ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', `http://localhost:${PORT}`];

  const launch = () => {
    const p = spawn(BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const onData = (d) => {
      const s = d.toString();
      const m = s.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (m) {
        console.log(`🌍 PUBLIC LINK: ${m[0]}`);
        try { fs.mkdirSync(path.dirname(URL_FILE), { recursive: true }); fs.writeFileSync(URL_FILE, m[0]); } catch {}
      }
      if (token && /Registered tunnel connection/i.test(s)) console.log('🌍 Cloudflare tunnel connected (use your domain).');
      if (/error|failed/i.test(s)) console.log(`☁️ cloudflared: ${s.trim().slice(0, 200)}`);
    };
    p.stdout.on('data', onData);
    p.stderr.on('data', onData);
    p.on('exit', (code) => { console.log(`☁️ cloudflared exited (${code}), restarting in 10s...`); setTimeout(launch, 10000); });
  };
  launch();
}
