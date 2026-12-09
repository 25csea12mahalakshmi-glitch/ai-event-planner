import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSchedule, checkBudget, checkChecklist, checkConsistency } from '../src/lib/validators.js';
import { fixSchedule, fixBudget, fixChecklist } from '../src/lib/autofix.js';
import { isValidDate, toMinutes } from '../src/lib/time.js';

const input = { eventType: 'Workshop', date: '2027-01-20', startTime: '10:00', budget: 50000, currency: 'INR', guests: 60 };
const errors = (issues) => issues.filter((i) => i.severity === 'error');

test('time helpers reject impossible values', () => {
  assert.equal(isValidDate('2027-02-31'), false);
  assert.equal(isValidDate('2027-02-28'), true);
  assert.ok(Number.isNaN(toMinutes('25:00')));
  assert.equal(toMinutes('09:30'), 570);
});

test('schedule: catches clashing timings', () => {
  const issues = checkSchedule({ items: [
    { start: '10:00', end: '11:00', activity: 'Talk', owner: 'A' },
    { start: '10:30', end: '11:30', activity: 'Lab', owner: 'B' },
  ] }, input);
  assert.equal(errors(issues).length, 1);
  assert.match(errors(issues)[0].message, /clash/i);
});

test('schedule: catches end before start', () => {
  const issues = checkSchedule({ items: [{ start: '12:00', end: '11:00', activity: 'Lunch', owner: 'A' }] }, input);
  assert.equal(errors(issues).length, 1);
});

test('budget: catches overspending', () => {
  const issues = checkBudget({ lines: [
    { category: 'Venue', amount: 40000 },
    { category: 'Food', amount: 15000 },
    { category: 'Contingency', amount: 5000 },
  ] }, input);
  assert.ok(errors(issues).some((i) => /overspending/i.test(i.message)));
});

test('budget: requires a contingency buffer', () => {
  const issues = checkBudget({ lines: [{ category: 'Venue', amount: 30000 }, { category: 'Food', amount: 20000 }] }, input);
  assert.ok(errors(issues).some((i) => /contingency/i.test(i.message)));
});

test('budget: a correct split passes', () => {
  const issues = checkBudget({ lines: [
    { category: 'Venue', amount: 20000 },
    { category: 'Food & refreshments', amount: 25000 },
    { category: 'Contingency', amount: 5000 },
  ] }, input);
  assert.equal(errors(issues).length, 0);
});

test('checklist: catches deadlines after the event', () => {
  const issues = checkChecklist({ items: [{ task: 'Pay vendors', owner: 'T', due: '2027-01-25', priority: 'high' }] }, input, '2026-12-09');
  assert.ok(errors(issues).some((i) => /after the event/i.test(i.message)));
});

test('consistency: meal in schedule needs food in budget', () => {
  const issues = checkConsistency({
    schedule: { items: [{ start: '13:00', end: '14:00', activity: 'Lunch' }] },
    budget: { lines: [{ category: 'Venue', amount: 50000 }] },
  });
  assert.equal(errors(issues).length, 1);
});

test('autofix: removes clashes, balances budget, clamps deadlines', () => {
  const s = fixSchedule({ items: [
    { start: '10:00', end: '11:00', activity: 'Talk', owner: 'A' },
    { start: '10:30', end: '11:30', activity: 'Lab', owner: 'B' },
  ] }).schedule;
  assert.equal(errors(checkSchedule(s, input)).length, 0);

  const b = fixBudget({ lines: [{ category: 'Venue', amount: 45000 }, { category: 'Food', amount: 30000 }] }, input).budget;
  assert.equal(b.lines.reduce((t, l) => t + l.amount, 0), input.budget);
  assert.equal(errors(checkBudget(b, input)).length, 0);

  const c = fixChecklist({ items: [{ task: 'Pay', owner: 'T', due: '2027-03-01', priority: 'high' }] }, input, '2026-12-09').checklist;
  assert.equal(c.items[0].due, input.date);
});
