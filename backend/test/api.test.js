const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/api/index');

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', (err) => (err ? reject(err) : resolve()));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => {
  server.close(resolve);
  server.closeAllConnections?.();
}));

function post(path, body) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('GET /health reports ok', async () => {
  const res = await fetch(`${baseUrl}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('a session can ask an exact FAQ question', async () => {
  const session = await post('/session', { userId: 'realestateco', role: 'agent' });
  const { sessionId } = await session.json();
  assert.ok(sessionId);

  const res = await post('/chat', {
    sessionId,
    campaignId: 'skyline_apartments_june2024',
    message: 'where is skyline apartments located?',
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { reply: "It's in Andheri West, Mumbai." });
});

test('POST /chat rejects an unknown session', async () => {
  const res = await post('/chat', { sessionId: 'missing', message: 'hello' });
  assert.equal(res.status, 400);
});
