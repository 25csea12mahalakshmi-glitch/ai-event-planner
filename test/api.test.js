import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.DEMO_MODE = 'true';
process.env.DEMO_DELAY_MS = '0';
const { default: app } = await import('../src/server.js');

let server;
let base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const future = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

test('GET /api/health', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).mode, 'demo');
});

test('POST /api/plan rejects bad input with 400', async () => {
  const res = await fetch(`${base}/api/plan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(res.status, 400);
  assert.ok((await res.json()).errors.length > 0);
});

test('POST /api/plan streams agent events then the result', async () => {
  const res = await fetch(`${base}/api/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventType: 'Workshop', date: future, budget: 30000, guests: 50 }),
  });
  assert.equal(res.status, 200);
  const events = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(events.some((e) => e.type === 'agent' && e.agent === 'devil'));
  const result = events.at(-1);
  assert.equal(result.type, 'result');
  assert.ok(result.plan.schedule.items.length > 0);
});

test('POST /api/plan returns plain JSON when asked', async () => {
  const res = await fetch(`${base}/api/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ eventType: 'Birthday party', date: future, budget: 10000, guests: 20 }),
  });
  const plan = await res.json();
  assert.equal(plan.budget.lines.reduce((s, l) => s + l.amount, 0), 10000);
});

test('serves the web app', async () => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /AI Event Planner/);
});
