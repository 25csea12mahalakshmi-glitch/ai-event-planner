// Deterministic checks used by the Devil's Advocate.
//
// An LLM reviewer is good at judgement ("is 30 minutes enough for lunch for
// 300 people?") but bad at arithmetic and clock maths. These rules catch the
// hard mistakes every time: overspending, clashing timings, deadlines after
// the event and missing safety buffers.

import { toMinutes, isValidDate, isValidTime, daysBetween } from './time.js';

export const CONTINGENCY_RE = /contingenc|buffer|emergenc|reserve|miscellaneous|misc\b/i;
const FOOD_RE = /food|cater|meal|lunch|dinner|snack|refresh|cake|beverage|drink/i;
const FOOD_ACTIVITY_RE = /lunch|dinner|breakfast|snack|tea|coffee|meal|cake|refreshment|buffet/i;

export const MIN_CONTINGENCY_PCT = 5;

let counter = 0;
function issue(deliverable, severity, message, fix) {
  counter += 1;
  return { id: `rule-${counter}`, source: 'rule', deliverable, severity, message, fix };
}

const money = (n, currency) =>
  `${currency || ''} ${Math.round(n).toLocaleString('en-IN')}`.trim();

// ---------------------------------------------------------------- schedule

export function checkSchedule(schedule, input) {
  const issues = [];
  const items = Array.isArray(schedule?.items) ? schedule.items : [];

  if (items.length === 0) {
    return [issue('schedule', 'error', 'The schedule is empty.', 'Create a timed run-of-show for the event day.')];
  }

  const timed = [];
  items.forEach((it, i) => {
    const label = `"${it?.activity || `item ${i + 1}`}"`;
    if (!isValidTime(it?.start) || !isValidTime(it?.end)) {
      issues.push(issue('schedule', 'error', `${label} has an invalid time (${it?.start} – ${it?.end}).`, 'Use 24-hour HH:MM times.'));
      return;
    }
    const s = toMinutes(it.start);
    const e = toMinutes(it.end);
    if (e <= s) {
      issues.push(issue('schedule', 'error', `${label} ends (${it.end}) before or when it starts (${it.start}).`, 'Give every slot a positive duration on the same day.'));
      return;
    }
    if (!it.owner || !String(it.owner).trim()) {
      issues.push(issue('schedule', 'warning', `${label} has no owner.`, 'Name the person or team responsible for this slot.'));
    }
    timed.push({ ...it, s, e, i });
  });

  const inOrder = timed.every((t, k) => k === 0 || timed[k - 1].s <= t.s);
  if (!inOrder) {
    issues.push(issue('schedule', 'warning', 'Schedule items are not in chronological order.', 'Sort the slots by start time.'));
  }

  const sorted = [...timed].sort((a, b) => a.s - b.s);
  for (let k = 1; k < sorted.length; k += 1) {
    const prev = sorted[k - 1];
    const cur = sorted[k];
    if (cur.s < prev.e) {
      issues.push(issue(
        'schedule',
        'error',
        `Timing clash: "${prev.activity}" (${prev.start}–${prev.end}) overlaps "${cur.activity}" (${cur.start}–${cur.end}).`,
        `Start "${cur.activity}" at ${prev.end} or later, or shorten "${prev.activity}".`,
      ));
    } else if (cur.s - prev.e > 90) {
      issues.push(issue('schedule', 'warning', `There is an unplanned gap of ${cur.s - prev.e} minutes before "${cur.activity}".`, 'Fill the gap or move the next slot earlier.'));
    }
  }

  if (sorted.length) {
    const span = sorted[sorted.length - 1].e - sorted[0].s;
    if (span > 16 * 60) {
      issues.push(issue('schedule', 'warning', `The event day runs ${(span / 60).toFixed(1)} hours, which is very long for guests and volunteers.`, 'Trim or split the programme.'));
    }
    const requested = toMinutes(input?.startTime);
    if (!Number.isNaN(requested)) {
      const firstGuestFacing = sorted.find((t) => !/setup|set-up|set up|prep|arrival of team|briefing/i.test(t.activity || '')) || sorted[0];
      if (Math.abs(firstGuestFacing.s - requested) > 60) {
        issues.push(issue('schedule', 'warning', `The programme starts at ${firstGuestFacing.start}, but the requested start time is ${input.startTime}.`, `Align the guest-facing start with ${input.startTime}.`));
      }
    }
  }

  return issues;
}

// ------------------------------------------------------------------ budget

export function budgetTotals(budget) {
  const lines = Array.isArray(budget?.lines) ? budget.lines : [];
  const total = lines.reduce((sum, l) => sum + (Number.isFinite(Number(l?.amount)) ? Number(l.amount) : 0), 0);
  const contingency = lines
    .filter((l) => CONTINGENCY_RE.test(l?.category || ''))
    .reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
  return { total, contingency };
}

export function checkBudget(budget, input) {
  const issues = [];
  const lines = Array.isArray(budget?.lines) ? budget.lines : [];
  const limit = Number(input.budget);
  const cur = input.currency;

  if (lines.length === 0) {
    return [issue('budget', 'error', 'The budget split is empty.', 'Split the full budget into categories.')];
  }

  const seen = new Set();
  for (const l of lines) {
    const amt = Number(l?.amount);
    if (!Number.isFinite(amt) || amt < 0) {
      issues.push(issue('budget', 'error', `"${l?.category || 'Unnamed line'}" has an invalid amount (${l?.amount}).`, 'Use a positive number.'));
    }
    const key = String(l?.category || '').trim().toLowerCase();
    if (seen.has(key)) {
      issues.push(issue('budget', 'warning', `"${l.category}" appears more than once.`, 'Merge duplicate categories.'));
    }
    seen.add(key);
    if (Number.isFinite(amt) && amt > limit * 0.6 && !CONTINGENCY_RE.test(l?.category || '')) {
      issues.push(issue('budget', 'warning', `"${l.category}" takes ${Math.round((amt / limit) * 100)}% of the whole budget.`, 'Check that one category really needs this much.'));
    }
  }

  const { total, contingency } = budgetTotals(budget);
  const tolerance = Math.max(1, limit * 0.005);

  if (total > limit + tolerance) {
    issues.push(issue(
      'budget',
      'error',
      `Overspending: the lines add up to ${money(total, cur)}, which is ${money(total - limit, cur)} over the ${money(limit, cur)} budget.`,
      `Cut lines so the total is exactly ${money(limit, cur)}.`,
    ));
  } else if (limit - total > tolerance) {
    issues.push(issue(
      'budget',
      'error',
      `The split only adds up to ${money(total, cur)}: ${money(limit - total, cur)} (${(((limit - total) / limit) * 100).toFixed(1)}%) of the budget is not allocated to anything.`,
      'Allocate the remainder or add it to contingency so the split covers the whole budget.',
    ));
  }

  const contPct = limit > 0 ? (contingency / limit) * 100 : 0;
  if (contingency <= 0) {
    issues.push(issue('budget', 'error', 'There is no contingency buffer for surprises.', `Reserve at least ${MIN_CONTINGENCY_PCT}% of the budget as contingency.`));
  } else if (contPct < MIN_CONTINGENCY_PCT - 0.01) {
    issues.push(issue('budget', 'error', `Contingency is only ${contPct.toFixed(1)}% of the budget.`, `Raise contingency to at least ${MIN_CONTINGENCY_PCT}%.`));
  } else if (contPct > 25) {
    issues.push(issue('budget', 'warning', `Contingency is ${contPct.toFixed(0)}% of the budget, which leaves less for the event itself.`, 'Move some of it into planned categories.'));
  }

  const guests = Number(input.guests);
  const food = lines.filter((l) => FOOD_RE.test(l?.category || '')).reduce((s, l) => s + (Number(l.amount) || 0), 0);
  if (guests >= 10 && food === 0) {
    issues.push(issue('budget', 'warning', `No money is set aside for food or refreshments for ${guests} guests.`, 'Add a food/refreshments line, or confirm food is not needed.'));
  } else if (food > 0 && guests > 0 && cur === 'INR' && food / guests < 40) {
    issues.push(issue('budget', 'warning', `Food works out to only ${money(food / guests, cur)} per guest.`, 'Check this covers at least snacks and water for everyone.'));
  }

  return issues;
}

// --------------------------------------------------------------- checklist

export function checkChecklist(checklist, input, today) {
  const issues = [];
  const items = Array.isArray(checklist?.items) ? checklist.items : [];

  if (items.length === 0) {
    return [issue('checklist', 'error', 'The checklist is empty.', 'List the tasks needed before and on the event day.')];
  }
  if (items.length < 5) {
    issues.push(issue('checklist', 'warning', `Only ${items.length} checklist tasks — small items are likely to be forgotten.`, 'Add bookings, confirmations, purchases and day-of tasks.'));
  }

  const seen = new Set();
  for (const it of items) {
    const label = `"${it?.task || 'Unnamed task'}"`;
    if (!isValidDate(it?.due)) {
      issues.push(issue('checklist', 'error', `${label} has an invalid due date (${it?.due}).`, 'Use YYYY-MM-DD.'));
      continue;
    }
    if (daysBetween(input.date, it.due) > 0) {
      issues.push(issue('checklist', 'error', `${label} is due ${it.due}, after the event on ${input.date}.`, 'Move the deadline to on or before the event date.'));
    } else if (today && daysBetween(today, it.due) < 0) {
      issues.push(issue('checklist', 'warning', `${label} was due ${it.due}, which has already passed.`, 'Do it today or move the deadline.'));
    }
    if (!it.owner || !String(it.owner).trim()) {
      issues.push(issue('checklist', 'warning', `${label} has no owner.`, 'Assign someone to it.'));
    }
    const key = String(it.task || '').trim().toLowerCase();
    if (key && seen.has(key)) {
      issues.push(issue('checklist', 'warning', `${label} is listed twice.`, 'Remove the duplicate.'));
    }
    seen.add(key);
  }
  return issues;
}

// ------------------------------------------------------------ cross-checks

export function checkConsistency(plan) {
  const issues = [];
  const scheduleHasFood = (plan.schedule?.items || []).some((i) => FOOD_ACTIVITY_RE.test(i?.activity || ''));
  const budgetHasFood = (plan.budget?.lines || []).some((l) => FOOD_RE.test(l?.category || '') && Number(l.amount) > 0);
  if (scheduleHasFood && !budgetHasFood) {
    issues.push(issue('budget', 'error', 'The schedule includes a meal or refreshments, but the budget has no money for food.', 'Add a food/refreshments line to the budget.'));
  }
  return issues;
}

/** Run every rule. Returns a flat list of issues. */
export function runAllChecks(plan, input, today) {
  return [
    ...checkSchedule(plan.schedule, input),
    ...checkBudget(plan.budget, input),
    ...checkChecklist(plan.checklist, input, today),
    ...checkConsistency(plan),
  ];
}
