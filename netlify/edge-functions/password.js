// Netlify Edge Function: simple site-wide password gate.
// Set the SITE_PASSWORD environment variable in Netlify to turn it on.
// Visitors type the password once on a small page; a cookie then remembers
// the device for a year. Changing SITE_PASSWORD signs everyone out.
// If SITE_PASSWORD is not set, the site stays open.
const COOKIE = 'mhc_access';
const LOGIN_PATH = '/__unlock';
const ONE_YEAR = 60 * 60 * 24 * 365;

async function token(password) {
  const data = new TextEncoder().encode(`mahjong-hand-coach:${password}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

function safeNext(value) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

function page(next, failed) {
  const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mahjong Hand Coach</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
    font-family:system-ui,-apple-system,sans-serif;background:#0f3d2e;color:#1b1b1b}
  form{background:#fffdf7;padding:28px 24px;border-radius:14px;width:min(320px,86vw);
    box-shadow:0 10px 30px rgba(0,0,0,.25)}
  h1{font-size:1.25rem;margin:0 0 6px}
  p{margin:0 0 16px;color:#555;font-size:.95rem}
  input{width:100%;box-sizing:border-box;font-size:1rem;padding:10px 12px;border:1px solid #bbb;border-radius:8px}
  button{margin-top:12px;width:100%;font-size:1rem;padding:10px;border:0;border-radius:8px;background:#b3261e;color:#fff;cursor:pointer}
  .err{color:#b3261e;margin:10px 0 0;font-size:.9rem}
</style></head><body>
<form method="POST" action="${LOGIN_PATH}">
  <h1>Mahjong Hand Coach</h1>
  <p>Enter the password to continue. This device will remember it.</p>
  <input type="password" name="password" autocomplete="current-password" autofocus required aria-label="Password">
  <input type="hidden" name="next" value="${esc(next)}">
  <button type="submit">Enter</button>
  ${failed ? '<p class="err">That password didn’t match. Try again.</p>' : ''}
</form></body></html>`;
}

function html(body, status) {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export default async (request, context) => {
  const expected = Netlify.env.get('SITE_PASSWORD');
  if (!expected) return;

  const url = new URL(request.url);
  const good = await token(expected);

  if (url.pathname === LOGIN_PATH) {
    if (request.method !== 'POST') return html(page(safeNext(url.searchParams.get('next')), false), 200);
    const form = await request.formData();
    const next = safeNext(form.get('next'));
    if (form.get('password') === expected) {
      return new Response(null, {
        status: 303,
        headers: {
          location: next,
          'set-cookie': `${COOKIE}=${good}; Path=/; Max-Age=${ONE_YEAR}; HttpOnly; Secure; SameSite=Lax`,
          'cache-control': 'no-store',
        },
      });
    }
    return html(page(next, true), 401);
  }

  if (context.cookies.get(COOKIE) === good) return;

  if (url.pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ error: 'Password required. Reload the page.' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  }
  return html(page(url.pathname + url.search, false), 401);
};

export const config = { path: '/*' };
