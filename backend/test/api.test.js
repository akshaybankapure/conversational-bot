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

function send(method, path, body) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const post = (path, body) => send('POST', path, body);

async function listFaqs(tenantId, campaignId = '') {
  const params = new URLSearchParams({ tenantId, roleId: 'admin', campaignId });
  const res = await fetch(`${baseUrl}/faq?${params}`);
  assert.equal(res.status, 200);
  return res.json();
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

test('an added FAQ is listed and answered in chat', async () => {
  const campaignId = 'healthplus_july2024';
  const res = await post('/faq', {
    tenantId: 'insuremax', roleId: 'admin', campaignId, question: 'Is dental covered?', answer: 'No.',
  });
  assert.equal(res.status, 200);
  const faq = await res.json();
  assert.deepEqual((await listFaqs('insuremax', campaignId)).find(f => f.id === faq.id), faq);

  const { sessionId } = await (await post('/session', { userId: 'insuremax', role: 'agent' })).json();
  const chat = await post('/chat', { sessionId, campaignId, message: 'is dental covered?' });
  assert.deepEqual(await chat.json(), { reply: 'No.' });
});

test('an FAQ without a campaign is listed for every campaign of that tenant only', async () => {
  const res = await post('/faq', { tenantId: 'edutech', roleId: 'admin', question: 'Who are you?', answer: 'EduTech.' });
  const { id, campaignId } = await res.json();
  assert.equal(campaignId, null);
  const has = (faqs) => faqs.some(f => f.id === id);
  assert.ok(has(await listFaqs('edutech')));
  assert.ok(has(await listFaqs('edutech', 'learnplus_oct2024')));
  assert.ok(!has(await listFaqs('cloudsuite')));
});

test('PUT /faq/:id changes the given fields and can move the FAQ to another campaign', async () => {
  const [before] = await listFaqs('autodealer');
  const edited = await send('PUT', `/faq/${before.id}`, { tenantId: 'autodealer', answer: 'New answer' });
  assert.deepEqual(await edited.json(), { ...before, answer: 'New answer' });

  const moved = await send('PUT', `/faq/${before.id}`, { tenantId: 'autodealer', campaignId: 'other' });
  assert.equal((await moved.json()).campaignId, 'other');
  const matches = (await listFaqs('autodealer')).filter(f => f.id === before.id);
  assert.deepEqual(matches, [{ ...before, answer: 'New answer', campaignId: 'other' }]);
});

test('DELETE /faq/:id removes the FAQ once', async () => {
  const [faq] = await listFaqs('cloudsuite');
  const path = `/faq/${faq.id}?tenantId=cloudsuite`;
  assert.equal((await send('DELETE', path)).status, 200);
  assert.ok(!(await listFaqs('cloudsuite')).some(f => f.id === faq.id));
  assert.equal((await send('DELETE', path)).status, 404);
});

test('a tenant cannot change or delete the FAQ of another tenant', async () => {
  const [faq] = await listFaqs('realestateco');
  const put = await send('PUT', `/faq/${faq.id}`, { tenantId: 'insuremax', answer: 'x' });
  assert.equal(put.status, 404);
  assert.equal((await send('DELETE', `/faq/${faq.id}?tenantId=insuremax`)).status, 404);
  assert.deepEqual((await listFaqs('realestateco'))[0], faq);
});

test('FAQ changes with missing or invalid fields are rejected', async () => {
  const [faq] = await listFaqs('realestateco');
  const base = { tenantId: 'realestateco', roleId: 'admin' };
  assert.equal((await post('/faq', { ...base, question: 'No answer?' })).status, 400);
  assert.equal((await post('/faq', { ...base, question: 42, answer: 'x' })).status, 400);
  assert.equal((await send('PUT', `/faq/${faq.id}`, { ...base, question: ' ' })).status, 400);
  assert.equal((await send('PUT', `/faq/${faq.id}`, { answer: 'x' })).status, 400);
  assert.equal((await send('DELETE', `/faq/${faq.id}`)).status, 400);
});
