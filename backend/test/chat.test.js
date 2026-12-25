const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/api/index');

const campaignId = 'skyline_apartments_june2024';
const realFetch = globalThis.fetch;
const realToken = process.env.HF_API_TOKEN;
const realWarn = console.warn;

let server;
let baseUrl;
let sessionId;

before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', (err) => (err ? reject(err) : resolve()));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const res = await post('/session', { userId: 'realestateco', role: 'agent' });
  ({ sessionId } = await res.json());
});

after(() => new Promise((resolve) => {
  server.close(resolve);
  server.closeAllConnections?.();
}));

beforeEach(() => {
  process.env.HF_API_TOKEN = 'test-token';
  console.warn = () => {};
});

afterEach(() => {
  globalThis.fetch = realFetch;
  console.warn = realWarn;
  if (realToken === undefined) delete process.env.HF_API_TOKEN;
  else process.env.HF_API_TOKEN = realToken;
});

// Always uses the real fetch, so tests can replace the one the backend calls
function post(path, body) {
  return realFetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const chat = (message) => post('/chat', { sessionId, campaignId, message });

async function assertFallback() {
  const res = await chat('Tell me something else');
  assert.equal(res.status, 200);
  assert.match((await res.json()).reply, /^Hi, I'm calling from RealEstateCo/);
}

test('a missing, empty or non-text message is rejected', async () => {
  for (const message of [undefined, '', '  ', 42]) {
    const res = await chat(message);
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /Message/);
  }
});

test('a request without a body is rejected', async () => {
  const res = await realFetch(`${baseUrl}/chat`, { method: 'POST' });
  assert.equal(res.status, 400);
});

test('chat falls back to the campaign script when the embedding service is unreachable', async () => {
  globalThis.fetch = async () => { throw new Error('network down'); };
  await assertFallback();
});

test('chat falls back when the embedding service returns an error or an unexpected body', async () => {
  globalThis.fetch = async () => Response.json({ error: 'loading' }, { status: 503 });
  await assertFallback();
  globalThis.fetch = async () => Response.json({ unexpected: true });
  await assertFallback();
});

test('chat falls back without calling the embedding service when no token is set', async () => {
  delete process.env.HF_API_TOKEN;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json({ embedding: [1, 0] }); };
  await assertFallback();
  assert.equal(calls, 0);
});

test('chat answers with the closest FAQ when embeddings are available', async () => {
  globalThis.fetch = async (url, { body }) => {
    const { inputs } = JSON.parse(body);
    return Response.json({ embedding: /builder|built/i.test(inputs) ? [1, 0] : [0, 1] });
  };
  const res = await chat('Which company built it?');
  assert.equal(res.status, 200);
  const { reply, semanticScore } = await res.json();
  assert.match(reply, /developed by RealEstateCo/);
  assert.equal(semanticScore, 1);
});
