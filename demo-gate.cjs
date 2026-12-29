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
    pathname === '/lakshmi.png' ||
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
  const esc = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const errBlock = errMsg
    ? `<div role="alert" style="background:#fdeceb;color:#a52f24;border-radius:14px;padding:12px 14px;font-size:15px;font-weight:bold;margin:18px 0 0">${esc(errMsg)}</div>`
    : '';
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>AarogyaMitra • Demo access</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#faf8f1;color:#103f39;font:17px/1.5 Arial,sans-serif;min-height:100svh;display:grid;place-items:center;padding:4vw}main{width:min(1110px,100%);display:grid;grid-template-columns:1fr 1fr;border-radius:34px;overflow:hidden;background:white;box-shadow:0 24px 75px #20463915,0 0 0 1px #194c3810;animation:enter .65s ease-out}
aside{background:#ffe9d4;display:flex;flex-direction:column;justify-content:space-between;padding-top:40px;position:relative}header,h1{margin:0 9%}header{display:flex;align-items:center;gap:10px;font:bold 26px Georgia}header svg{width:41px;height:41px}h1{font:normal clamp(42px,4.5vw,60px)/1.01 Georgia;letter-spacing:-2px;margin-top:40px;margin-bottom:12px}em{color:#00725f}img{display:block;width:100%;mask-image:linear-gradient(transparent,#000 15%)}figure{margin:0;position:relative}.sound{position:absolute;left:10.6%;top:18.9%;width:22.5%;height:25%;background:white;border-radius:50%;display:flex;align-items:center;justify-content:center;gap:4%}.sound i{background:#f07820;width:5.5%;border-radius:20px;height:16%;animation:beat .92s ease-in-out 4 alternate}.sound i:nth-child(even){height:34%;animation-delay:-.4s}.sound i:nth-child(3n){height:47%;animation-delay:-.7s}.sound i:nth-child(5){height:67%}
section{padding:52px 12%;align-self:center}.badge{display:inline-flex;align-items:center;gap:9px;color:#006451;background:#e6f6ef;border-radius:30px;padding:7px 14px;font:bold 12px Arial;letter-spacing:1.5px}.badge:before{content:'';background:#009770;border-radius:100%;width:8px;height:8px}h2{font:normal 46px Georgia;letter-spacing:-1.5px;margin:25px 0 10px}p{color:#536962;margin:0}form{margin:32px 0}label{font-weight:bold;display:block;margin-bottom:9px}div{position:relative}input,button{font:inherit;color:inherit;border-radius:16px}input{width:100%;padding:17px 64px 17px 18px;border:1.5px solid #96b6aa;background:#fcfdfa}button{border:none;background:none;cursor:pointer;font-weight:bold}div button{position:absolute;right:3px;top:3px;bottom:3px;width:55px;display:grid;place-items:center}svg{width:24px;height:24px}button[type=submit]{display:flex;align-items:center;justify-content:center;gap:14px;width:100%;background:#006956;color:white;padding:18px;margin-top:17px;transition:.25s}button[type=submit]:hover{background:#005244;transform:translateY(-2px)}button[type=submit] svg{transition:.25s}button:hover svg{transform:translateX(4px)}:focus-visible{outline:3px solid #d77827;outline-offset:3px}footer{border-top:1px solid #dee6de;padding-top:24px;text-align:center;font-size:16px}a{color:#006956;font-weight:bold;text-underline-offset:4px}footer p{display:flex;justify-content:center;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}p a{display:inline-flex;align-items:center;justify-content:center;color:#a52f24;background:#fff0eb;border-radius:14px;text-decoration:none;min-width:64px;height:46px;font-size:18px}
@keyframes enter{from{opacity:0;transform:translateY(14px)}}@keyframes beat{to{transform:scaleY(.42)}}
@media(max-width:800px){body{padding:14px}main{display:block;max-width:490px;border-radius:24px}aside{padding:24px 0 30px;overflow:hidden}header,h1{margin-left:6%;z-index:1}header{font-size:21px}header svg{width:32px;height:32px}h1{font-size:clamp(26px,7vw,36px);margin-top:22px;letter-spacing:-1px}em{display:block;max-width:145px}figure{position:absolute;width:77%;right:-14%;bottom:0;mask-image:linear-gradient(90deg,transparent,#000 28%)}.sound{display:none}section{padding:26px 6%}h2{font-size:36px;margin:14px 0 6px}form{margin:21px 0}footer{padding-top:16px}footer p{gap:6px}}@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;transform:none!important}}
</style>
<main><aside><header><svg viewBox="0 0 44 44" fill="none"><rect width="44" height="44" rx="15" fill="#007260"/><path d="M22 34C-5 16 14 4 22 15C30 4 49 16 22 34" fill="#fff4dc"/><path d="M9 22H17L20 17L23 27L26 22H35" stroke="#007260" stroke-width="2"/></svg>AarogyaMitra</header><h1>Care begins<br><em>with your voice.</em></h1><figure><img src="/lakshmi.png" alt="Smiling grandmother speaking to Mitra"><span class="sound" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></figure></aside>
<section><span class="badge">AGENTRON DEMO</span><h2>Welcome to Mitra</h2><p>Enter your access code to explore the demo with fictional patient records.</p>${errBlock}
<form method="POST" action="/api/demo-login"><label for="code">Access code</label><div><input id="code" name="code" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" required placeholder="Enter access code"><button type="button" aria-label="Show access code" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path id="slash" visibility="hidden" d="M3 3L21 21"/></svg></button></div>
<button type="submit">Enter demo <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12H21M14 5L21 12L14 19"/></svg></button></form>
<footer><p>Emergency? Call <a href="tel:112">112</a> or <a href="tel:108">108</a></p><a href="/offline.html">Offline emergency guide</a></footer></section></main>
<script>
const field=document.querySelector('#code'),toggle=document.querySelector('div button');
toggle.onclick=()=>{const show=field.type==='password';field.type=show?'text':'password';toggle.setAttribute('aria-pressed',String(show));document.querySelector('#slash').setAttribute('visibility',show?'visible':'hidden')}
</script></html>`;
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
