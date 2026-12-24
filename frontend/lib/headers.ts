// What browsers are told about every page of the public site. Used by next.config.ts, tested in lib/headers.test.ts.

export function apiOrigin(url: string | undefined, fallback = 'http://localhost:8000'): string {
  try { return new URL(url || fallback).origin; } catch { return ''; }
}

/** `connects`: the only other servers a page may talk to. A script that got in could send nothing anywhere else. */
export function securityHeaders(connects: string[]) {
  const policy = {
    'default-src': ["'self'"],
    // Pages are built once and kept by the CDN, so their inline start-up scripts can't carry a one-time code.
    'script-src': ["'self'", "'unsafe-inline'"],
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'], // the classic look's typefaces
    'font-src': ["'self'", 'https://fonts.gstatic.com'],
    'img-src': ["'self'", 'data:', 'blob:'],
    'connect-src': ["'self'", ...new Set(connects.filter(Boolean))],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"], // nobody may show the site inside theirs, under another name
  };
  return [
    { key: 'Content-Security-Policy', value: Object.entries(policy).map(([k, v]) => `${k} ${v.join(' ')}`).join('; ') },
    { key: 'Strict-Transport-Security', value: 'max-age=31536000' }, // browsers ignore it over plain http
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  ];
}
