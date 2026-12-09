import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.DEMO_MODE = 'true';
process.env.DEMO_DELAY_MS = '0';
const { runPlanner } = await import('../src/agents/orchestrator.js');
const { validateInput } = await import('../src/lib/input.js');
const { runAllChecks } = await import('../src/lib/validators.js');

const TODAY = '2026-12-09';
const cases = [
  { eventType: 'College fest', date: '2027-01-20', budget: 100000, guests: 400, startTime: '09:30' },
  { eventType: 'Workshop', date: '2026-12-20', budget: 15000, guests: 80 },
  { eventType: 'Birthday party', date: '2026-12-11', budget: 8000, guests: 25, startTime: '18:00' },
  { eventType: 'Wedding reception', date: '2027-06-01', budget: 1500000, guests: 600, startTime: '18:30' },
  { eventType: 'Hackathon', date: '2027-02-14', budget: 3000, guests: 120, currency: 'USD' },
  { eventType: 'Farewell', date: '2026-12-09', budget: 5000, guests: 40 },
];

for (const c of cases) {
  test(`team produces a checked plan: ${c.eventType}, ${c.guests} guests, ${c.budget}`, async () => {
    const v = validateInput(c, TODAY);
    assert.ok(v.ok, JSON.stringify(v.errors));
    const events = [];
    const plan = await runPlanner(v.value, (e) => events.push(e), { today: TODAY });

    // All three agents took part, and the result was streamed last.
    for (const a of ['mastermind', 'workhorse', 'devil']) assert.ok(events.some((e) => e.agent === a), `${a} did not act`);
    assert.equal(events.at(-1).type, 'result');

    // Hard guarantees.
    const total = plan.budget.lines.reduce((s, l) => s + l.amount, 0);
    assert.equal(total, v.value.budget, 'budget must add up exactly');
    assert.equal(runAllChecks(plan, v.value, TODAY).filter((i) => i.severity === 'error').length, 0);
    assert.ok(plan.review.approved);
    assert.ok(plan.checklist.items.every((t) => t.due >= TODAY && t.due <= v.value.date));
  });
}

test('input validation rejects past dates and bad numbers', () => {
  const r = validateInput({ eventType: 'Party', date: '2026-01-01', budget: -5, guests: 0 }, TODAY);
  assert.equal(r.ok, false);
  assert.ok(r.errors.length >= 3);
});
