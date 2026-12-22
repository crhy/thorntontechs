// Run with: node --test test/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The Worker source is an ES module in a .js file without a package.json, so load it as a data URL.
const source = await readFile(new URL('../src/contact.js', import.meta.url), 'utf8');
const { handleContact } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

const URL_ = 'https://example.test/api/contact';
const post = (body) => new Request(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
const valid = { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.test', message: 'Hello there, world' };
const env = { RESEND_API_KEY: 'k', CONTACT_TO_EMAIL: 'to@example.test', TURNSTILE_SECRET_KEY: 's' };

function stubFetch(t, handler) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push([String(url), init]); return handler(String(url)); };
  t.after(() => { globalThis.fetch = real; });
  return calls;
}

for (const body of ['null', '[]', '1', '"text"', 'true', '{bad', JSON.stringify({ ...valid, message: { a: 1 } }),
  JSON.stringify({ ...valid, firstName: ['x'] }), JSON.stringify({ ...valid, email: 5 })]) {
  test(`rejects ${body.slice(0, 40)} with 400 and no outbound request`, async (t) => {
    const calls = stubFetch(t, () => { throw new Error('no network'); });
    const res = await handleContact(post(body), env);
    assert.equal(res.status, 400);
    assert.ok((await res.json()).error);
    assert.equal(calls.length, 0);
  });
}

test('missing required fields still return 422', async () => {
  assert.equal((await handleContact(post('{}'), env)).status, 422);
});

test('the honeypot still answers ok without sending', async (t) => {
  const calls = stubFetch(t, () => { throw new Error('no network'); });
  assert.equal((await handleContact(post(JSON.stringify({ ...valid, companyWebsite: 'spam' })), env)).status, 200);
  assert.equal(calls.length, 0);
});

test('valid JSON and form submissions are sent once', async (t) => {
  const calls = stubFetch(t, () => new Response(JSON.stringify({ success: true }), { status: 200 }));
  const full = { ...valid, 'cf-turnstile-response': 'token' };
  assert.equal((await handleContact(post(JSON.stringify(full)), env)).status, 200);
  const form = new FormData();
  for (const [k, v] of Object.entries(full)) form.append(k, v);
  assert.equal((await handleContact(new Request(URL_, { method: 'POST', body: form }), env)).status, 200);
  assert.equal(calls.filter(([url]) => url.includes('resend.com')).length, 2);
});
