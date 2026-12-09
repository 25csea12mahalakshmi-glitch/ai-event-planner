// Last-resort repairs. If the Workhorse still has hard errors after the
// maximum number of review rounds, these deterministic fixes guarantee the
// plan the user receives never overspends, never has clashing timings and
// never has deadlines after the event. Every change is reported.

import { toMinutes, fromMinutes, isValidDate, daysBetween, addDays } from './time.js';
import { CONTINGENCY_RE, MIN_CONTINGENCY_PCT } from './validators.js';

export function fixSchedule(schedule) {
  const changes = [];
  const items = (schedule?.items || [])
    .map((it) => ({ ...it, s: toMinutes(it.start), e: toMinutes(it.end) }))
    .filter((it) => {
      const ok = !Number.isNaN(it.s) && !Number.isNaN(it.e) && it.e > it.s;
      if (!ok) changes.push(`Removed schedule item "${it.activity}" with invalid times.`);
      return ok;
    })
    .sort((a, b) => a.s - b.s);

  for (let k = 1; k < items.length; k += 1) {
    const prev = items[k - 1];
    const cur = items[k];
    if (cur.s < prev.e) {
      const duration = cur.e - cur.s;
      cur.s = prev.e;
      cur.e = Math.min(cur.s + duration, 23 * 60 + 59);
      changes.push(`Moved "${cur.activity}" to ${fromMinutes(cur.s)} to remove a timing clash.`);
    }
  }

  return {
    schedule: {
      ...schedule,
      items: items
        .filter((it) => it.e > it.s)
        .map(({ s, e, ...rest }) => ({ ...rest, start: fromMinutes(s), end: fromMinutes(e) })),
    },
    changes,
  };
}

export function fixBudget(budget, input) {
  const changes = [];
  const limit = Math.round(Number(input.budget));
  let lines = (budget?.lines || [])
    .map((l) => ({ ...l, amount: Math.max(0, Number(l.amount) || 0) }))
    .filter((l) => l.category);

  let contIdx = lines.findIndex((l) => CONTINGENCY_RE.test(l.category));
  if (contIdx === -1) {
    lines.push({ category: 'Contingency', amount: 0, notes: 'Buffer for surprises' });
    contIdx = lines.length - 1;
    changes.push('Added a contingency line.');
  }

  const minCont = Math.ceil((limit * MIN_CONTINGENCY_PCT) / 100);
  const contingency = Math.max(lines[contIdx].amount, minCont);
  const others = lines.filter((_, i) => i !== contIdx);
  const othersTotal = others.reduce((s, l) => s + l.amount, 0);
  const available = Math.max(0, limit - contingency);

  if (othersTotal > available && othersTotal > 0) {
    const factor = available / othersTotal;
    changes.push(`Scaled every planned line by ${(factor * 100).toFixed(0)}% to stay within the budget.`);
    others.forEach((l) => { l.amount = Math.floor(l.amount * factor); });
  }

  const used = others.reduce((s, l) => s + l.amount, 0);
  const finalCont = limit - used;
  if (finalCont !== lines[contIdx].amount) {
    changes.push(`Set contingency to ${finalCont.toLocaleString('en-IN')} so the split adds up to exactly ${limit.toLocaleString('en-IN')}.`);
  }
  lines = [...others, { ...lines[contIdx], amount: finalCont }];

  return { budget: { ...budget, currency: input.currency, lines }, changes };
}

export function fixChecklist(checklist, input, today) {
  const changes = [];
  const items = (checklist?.items || []).map((it) => {
    const next = { ...it };
    if (!isValidDate(next.due)) {
      next.due = addDays(input.date, -1);
      changes.push(`Gave "${next.task}" a valid due date (${next.due}).`);
    }
    if (daysBetween(input.date, next.due) > 0) {
      next.due = input.date;
      changes.push(`Moved "${next.task}" to the event date.`);
    }
    if (today && daysBetween(today, next.due) < 0 && daysBetween(today, input.date) >= 0) {
      next.due = today;
      changes.push(`"${next.task}" was overdue, so it is now due today.`);
    }
    return next;
  });
  items.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
  return { checklist: { ...checklist, items }, changes };
}
