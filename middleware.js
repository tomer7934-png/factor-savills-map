// Shared-password gate for the whole site (Vercel Routing Middleware).
// The password itself is not stored here, only its SHA-256 hash.
// To change the password: compute sha256('factor-map-v1:' + NEW_PASSWORD) and replace PASS_HASH.
// Changing it also logs everyone out, because the cookie holds the same hash.

export const config = { matcher: '/:path*' };

const PASS_HASH = '79000448c0b6b1b242cf658746130185aa9b8471cf5e021f160b69b5d10dca8e';
const COOKIE = 'fs_map_auth';
const MAX_AGE = 60 * 60 * 24 * 180; // 180 days

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function readCookie(req, name) {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

function loginPage(error) {
  const html = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>כניסה · מפת היצע Factor Savills</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#1d1d1f;font:16px/1.5 system-ui,sans-serif;color:#1d1d1f}
form{background:#fff;padding:28px 24px;border-radius:14px;width:min(340px,92vw);display:grid;gap:14px}
.logo{font-weight:800;font-size:20px}.logo b{background:#d6001c;color:#fff;padding:2px 8px;border-radius:3px}.logo span{color:#c8a800}
p{margin:0;color:#6b6b70;font-size:14px}
input{height:46px;border:1px solid #e6e6ea;border-radius:8px;padding:0 12px;font-size:18px;text-align:center;letter-spacing:4px}
button{height:46px;border:0;border-radius:8px;background:#d6001c;color:#fff;font-size:16px;font-weight:700;cursor:pointer}
.err{color:#d6001c;font-size:14px}
</style></head><body>
<form method="POST" action="/__login">
<div class="logo"><b>Factor</b> <span>Savills</span></div>
<p>מפת היצע משרדים · לשימוש פנימי</p>
<input name="password" type="password" inputmode="numeric" autocomplete="current-password" placeholder="סיסמה" autofocus required>
${error ? '<div class="err">סיסמה שגויה</div>' : ''}
<button type="submit">כניסה</button>
</form></body></html>`;
  return new Response(html, {
    status: error ? 401 : 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export default async function middleware(req) {
  const url = new URL(req.url);

  if (url.pathname === '/__login' && req.method === 'POST') {
    const form = await req.formData();
    const hash = await sha256('factor-map-v1:' + String(form.get('password') || ''));
    if (hash !== PASS_HASH) return loginPage(true);
    return new Response(null, {
      status: 303,
      headers: {
        location: '/',
        'set-cookie': `${COOKIE}=${PASS_HASH}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
      },
    });
  }

  if (url.pathname === '/__logout') {
    return new Response(null, {
      status: 303,
      headers: { location: '/', 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` },
    });
  }

  if (readCookie(req, COOKIE) === PASS_HASH) return; // logged in: continue to the site

  if (url.pathname === '/' || url.pathname.endsWith('.html')) return loginPage(false);
  return new Response('Unauthorized', { status: 401, headers: { 'cache-control': 'no-store' } });
}
