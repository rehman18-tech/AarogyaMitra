// Zero-dependency Server-Side Demo Access Gate for AarogyaMitra Hackathon HTTPS Demo.
// Never logs or exposes the access code or API credentials.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const CODE_FILE = path.join(__dirname, '.demo-code');
const COOKIE_NAME = 'mitra_demo_session';
const SECRET = crypto.randomBytes(32);
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const attempts = new Map(); // ip -> [timestamps]

function getOrCreateCode() {
  if (process.env.DEMO_ACCESS_CODE && process.env.DEMO_ACCESS_CODE.trim().length >= 8) {
    return process.env.DEMO_ACCESS_CODE.trim();
  }
  try {
    if (fs.existsSync(CODE_FILE)) {
      const existing = fs.readFileSync(CODE_FILE, 'utf8').trim();
      if (existing.length >= 8) return existing;
    }
  } catch {}
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = crypto.randomBytes(12);
  for (let i = 0; i < 12; i++) code += alphabet[bytes[i] % alphabet.length];
  const formatted = `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
  fs.writeFileSync(CODE_FILE, formatted + '\n', { encoding: 'utf8', mode: 0o600 });
  return formatted;
}

const ACCESS_CODE = getOrCreateCode();

function signToken(exp) {
  const payload = String(exp);
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(tok) {
  if (!tok || typeof tok !== 'string') return false;
  const parts = tok.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const exp = Number(payload);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) out[part.slice(0, eq).trim()] = decodeURIComponent(part.slice(eq + 1).trim());
  }
  return out;
}

function isAuthenticated(req) {
  return verifyToken(parseCookies(req)[COOKIE_NAME]);
}

function clientIp(req) {
  return String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
}

function isRateLimited(ip) {
  const now = Date.now();
  const list = (attempts.get(ip) || []).filter((t) => now - t < 60000);
  attempts.set(ip, list);
  return list.length >= 6;
}

function recordFailure(ip) {
  const now = Date.now();
  const list = (attempts.get(ip) || []).filter((t) => now - t < 60000);
  list.push(now);
  attempts.set(ip, list);
}

function isHttpsReq(req) {
  return req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket.encrypted);
}

function isPublicPath(pathname) {
  return (
    pathname === '/api/health' ||
    pathname === '/demo-login' ||
    pathname === '/api/demo-login' ||
    pathname === '/offline.html' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/sw.js' ||
    pathname.startsWith('/icons/')
  );
}

function isBlockedSecretPath(pathname) {
  const p = pathname.toLowerCase();
  return (
    p.includes('.env') ||
    p.includes('.demo-code') ||
    p.includes('..') ||
    p.startsWith('/data/') ||
    p.includes('backup') ||
    p.endsWith('.cjs') ||
    p.endsWith('.cmd') ||
    p.endsWith('.json')
  );
}

function loginHtml(errMsg = '') {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#006958">
<link rel="manifest" href="/manifest.webmanifest">
<title>AarogyaMitra • Demo Access</title>
<style>
  :root{color:#143e39;background:#fbfaf6;font:17px/1.5 "Segoe UI",Arial,"Noto Sans Telugu","Noto Sans Devanagari",sans-serif}
  *{box-sizing:border-box}
  body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:20px}
  .card{width:min(440px,100%);background:#fffefa;border:1px solid #e3e6df;border-radius:26px;padding:28px 24px;box-shadow:0 16px 40px #143e3916;text-align:center}
  h1{margin:8px 0 6px;font:600 28px/1.2 Georgia,serif}
  p{margin:8px 0 16px;color:#556863;font-size:15px}
  input{width:100%;min-height:52px;padding:12px 16px;border-radius:14px;border:1.5px solid #b8c7be;font:600 18px/1 monospace;text-align:center;letter-spacing:1.5px;text-transform:uppercase}
  button{width:100%;min-height:52px;margin-top:14px;border:0;border-radius:999px;background:#006958;color:#fff;font:700 16px/1 inherit;cursor:pointer}
  .err{background:#fdeceb;color:#ba302c;border-radius:12px;padding:10px 12px;font-size:14px;font-weight:600;margin-bottom:12px}
  .emg{margin-top:18px;padding-top:14px;border-top:1px solid #e3e6df;font-size:13px;color:#556863}
  .emg a{color:#ba302c;font-weight:700;text-decoration:none}
</style>
</head>
<body>
  <main class="card">
    <div style="font-size:34px">💚</div>
    <h1>AarogyaMitra Demo</h1>
    <p>Enter the temporary hackathon access code to view the fictional demonstration.</p>
    ${errMsg ? `<div class="err">${errMsg}</div>` : ''}
    <form method="POST" action="/api/demo-login">
      <input name="code" type="password" placeholder="XXXX-XXXX-XXXX" autocomplete="off" required>
      <button type="submit">Enter Demo</button>
    </form>
    <div class="emg">In a real emergency, call <a href="tel:112">112</a> or <a href="tel:108">108</a> directly.<br><a href="/offline.html" style="color:#006958">Offline emergency guide</a></div>
  </main>
</body>
</html>`;
}

function handleHttpGate(req, res, url) {
  const pathname = url.pathname;
  if (isBlockedSecretPath(pathname)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return true;
  }

  if (pathname === '/demo-login' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(loginHtml());
    return true;
  }

  if (pathname === '/api/demo-login' && req.method === 'POST') {
    const ip = clientIp(req);
    if (isRateLimited(ip)) {
      res.writeHead(429, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(loginHtml('Too many attempts. Please wait 1 minute and try again.'));
      return true;
    }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      let entered = '';
      if ((req.headers['content-type'] || '').includes('application/json')) {
        try { entered = String(JSON.parse(raw).code || '').trim(); } catch {}
      } else {
        const params = new URLSearchParams(raw);
        entered = String(params.get('code') || '').trim();
      }
      const norm = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const ok = norm(entered).length >= 8 && norm(entered) === norm(ACCESS_CODE);
      if (!ok) {
        recordFailure(ip);
        res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(loginHtml('Invalid access code. Please try again.'));
        return;
      }
      const exp = Date.now() + SESSION_TTL_MS;
      const tok = signToken(exp);
      const flags = `${COOKIE_NAME}=${encodeURIComponent(tok)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${isHttpsReq(req) ? '; Secure' : ''}`;
      if ((req.headers['content-type'] || '').includes('application/json')) {
        res.writeHead(200, { 'Set-Cookie': flags, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ ok: true }));
      } else {
        res.writeHead(303, { 'Set-Cookie': flags, Location: '/', 'Cache-Control': 'no-store' });
        res.end();
      }
    });
    return true;
  }

  if (pathname === '/api/demo-logout' && req.method === 'POST') {
    res.writeHead(200, { 'Set-Cookie': `${COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0`, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return true;
  }

  if (isPublicPath(pathname)) return false;

  if (!isAuthenticated(req)) {
    if (pathname.startsWith('/api/')) {
      res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ error: 'Demo authentication required.' }));
    } else {
      res.writeHead(302, { Location: '/demo-login', 'Cache-Control': 'no-store' });
      res.end();
    }
    return true;
  }
  return false;
}

function checkUpgradeAllowed(req) {
  if (!isAuthenticated(req)) return false;
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin && host) {
    try {
      const u = new URL(origin);
      if (u.host !== host) return false;
    } catch { return false; }
  }
  return true;
}

module.exports = { handleHttpGate, checkUpgradeAllowed, isAuthenticated };
