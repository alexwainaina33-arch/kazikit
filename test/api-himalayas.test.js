import test from 'node:test';
import assert from 'node:assert/strict';
import process from 'node:process';
import handler from '../api/himalayas.js';

function makeResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this.headers[name] = value; return this; },
    end(value) { this.body = JSON.parse(value); },
  };
}

const originalFetch = globalThis.fetch;
const originalKey = process.env.HIMALAYAS_API_KEY;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.HIMALAYAS_API_KEY;
  else process.env.HIMALAYAS_API_KEY = originalKey;
});

test('rejects non-GET requests and advertises the allowed method', async () => {
  const res = makeResponse();
  await handler({ method: 'POST' }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET');
});

test('queries Kenya and worldwide listings, keeps credentials server-side and deduplicates', async () => {
  process.env.HIMALAYAS_API_KEY = 'test-secret';
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url: new URL(url), options });
    return {
      ok: true,
      json: async () => ({ jobs: [{ guid: 'one' }, { guid: 'shared' }] }),
    };
  };
  const res = makeResponse();
  await handler({ method: 'GET', query: { q: 'accountant' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(requests.length, 2);
  assert.ok(requests.some(request => request.url.searchParams.get('country') === 'Kenya'));
  assert.ok(requests.some(request => request.url.searchParams.get('worldwide') === 'true'));
  assert.ok(requests.every(request => request.url.searchParams.get('q') === 'accountant'));
  assert.ok(requests.every(request => request.options.headers.Authorization === 'Bearer test-secret'));
  assert.equal(res.body.jobs.length, 2);
  assert.equal(res.body.partial, false);
  assert.match(res.headers['Cache-Control'], /s-maxage=1800/);
});

test('returns available listings and marks the feed partial when one region fails', async () => {
  globalThis.fetch = async url => {
    if (new URL(url).searchParams.has('country')) throw new Error('provider timeout');
    return { ok: true, json: async () => ({ jobs: [{ guid: 'worldwide' }] }) };
  };
  const res = makeResponse();
  await handler({ method: 'GET', query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.partial, true);
  assert.equal(res.body.jobs.length, 1);
});

test('returns a controlled 502 response when both provider queries fail', async () => {
  globalThis.fetch = async () => { throw new Error('provider timeout'); };
  const res = makeResponse();
  await handler({ method: 'GET', query: {} }, res);
  assert.equal(res.statusCode, 502);
  assert.match(res.body.error, /temporarily unavailable/);
});
