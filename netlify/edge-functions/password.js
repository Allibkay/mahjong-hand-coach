// Netlify Edge Function: simple site-wide password gate (HTTP Basic auth).
// Set the SITE_PASSWORD environment variable in Netlify to turn it on.
// Visitors can type any username; only the password is checked.
// If SITE_PASSWORD is not set, the site stays open.
export default async (request) => {
  const expected = Netlify.env.get('SITE_PASSWORD');
  if (!expected) return;

  const header = request.headers.get('authorization') || '';
  if (header.startsWith('Basic ')) {
    try {
      const decoded = atob(header.slice(6));
      const password = decoded.slice(decoded.indexOf(':') + 1);
      if (password === expected) return;
    } catch {
      // fall through to the 401 below
    }
  }

  return new Response('Password required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Mahjong Hand Coach", charset="UTF-8"' },
  });
};

export const config = { path: '/*' };
