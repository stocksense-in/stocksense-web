import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';

import { apiOrigin, securityHeaders } from './headers.ts';

test('pages may talk to our own API and nothing else', () => {
  assert.equal(apiOrigin('https://api.example.in/v1/'), 'https://api.example.in');
  assert.equal(apiOrigin(undefined), 'http://localhost:8000');
  assert.equal(apiOrigin(undefined, ''), '');
  assert.equal(apiOrigin('not an address'), '');
  const csp = securityHeaders(['https://api.example.in', ''])[0].value;
  assert.match(csp, /connect-src 'self' https:\/\/api\.example\.in;/);
  assert.match(csp, /frame-ancestors 'none'/);
});

test('no key but the public one is ever named in the site’s code', () => {
  const files = (dir: URL): URL[] => readdirSync(dir).flatMap(n => {
    const at = new URL(n, dir);
    return statSync(at).isDirectory() ? files(new URL(`${n}/`, dir)) : /\.tsx?$/.test(n) && !n.endsWith('.test.ts') ? [at] : [];
  });
  const found = ['../app/', '../components/', './'].flatMap(d => files(new URL(d, import.meta.url)))
    .filter(f => /SERVICE_KEY|SERVICE_ROLE|service_role|UPSTOX|API_SECRET/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(found.map(f => f.pathname), []);
});
