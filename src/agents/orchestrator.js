// The team loop:
//
//   Mastermind ──plan──▶ Workhorse ──draft──▶ Devil's Advocate
//                            ▲                      │
//                            └──── send back ◀──────┘  (until approved or MAX_ROUNDS)
//
// Every step is reported through `emit` so the UI can show the agents working live.

import * as mastermind from './mastermind.js';
import * as workhorse from './workhorse.js';
import * as devil from './devilsAdvocate.js';
import { fixSchedule, fixBudget, fixChecklist } from '../lib/autofix.js';
import { runAllChecks } from '../lib/validators.js';
import { todayIso } from '../lib/time.js';
import { isLive, modelName } from '../lib/llm.js';

export const MAX_ROUNDS = Number(process.env.MAX_REVIEW_ROUNDS) || 3;

const LABEL = { schedule: 'schedule', budget: 'budget split', checklist: 'checklist' };

export async function runPlanner(input, emit = () => {}, { today = todayIso() } = {}) {
  const started = Date.now();
  // In demo mode the rule-based agents answer instantly; a short pause keeps the live team room readable.
  const delay = isLive() ? 0 : Number(process.env.DEMO_DELAY_MS ?? 450);
  const say = async (agent, message, extra = {}) => {
    emit({ type: 'agent', agent, message, ...extra });
    if (delay && extra.state === 'working') await new Promise((r) => setTimeout(r, delay));
  };

  // 1. MASTERMIND breaks the job into steps.
  await say('mastermind', 'Reading the brief and breaking it into steps…', { state: 'working' });
  const brief = await mastermind.plan(input, today);
  await say('mastermind', `Split the job into ${brief.steps.length} steps and assigned them to Workhorse.`, {
    state: 'done',
    data: { summary: brief.summary, steps: brief.steps.map(({ id, title, deliverable, assignedTo }) => ({ id, title, deliverable, assignedTo })) },
  });

  // 2. WORKHORSE completes each step in order (later steps see earlier ones).
  const plan = {};
  for (const step of brief.steps) {
    await say('workhorse', `Step ${step.id}: ${step.title}…`, { state: 'working' });
    plan[step.deliverable] = await workhorse.doStep(step, input, today, plan);
    await say('workhorse', `Finished the ${LABEL[step.deliverable]}.`, { state: 'done' });
  }

  // 3. DEVIL'S ADVOCATE reviews; errors go back to Workhorse.
  const history = [];
  let verdict;
  for (let round = 1; round <= MAX_ROUNDS; round += 1) {
    await say('devil', round === 1 ? 'Checking the whole plan for mistakes and risks…' : `Re-checking after revision ${round - 1}…`, { state: 'working' });
    verdict = await devil.review(plan, input, today);
    history.push({ round, issues: verdict.issues, verdict: verdict.verdict });

    if (verdict.verdict === 'approve') {
      await say('devil', verdict.warnings.length
        ? `Approved. No blocking problems; ${verdict.warnings.length} thing(s) to keep an eye on.`
        : 'Approved. No problems found.', { state: 'done', data: { round, issues: verdict.issues } });
      break;
    }

    const byDeliverable = {};
    for (const e of verdict.errors) (byDeliverable[e.deliverable] ||= []).push(e);
    const targets = Object.keys(byDeliverable);

    if (round === MAX_ROUNDS) {
      await say('devil', `Still ${verdict.errors.length} blocking problem(s) after ${MAX_ROUNDS} rounds — applying safe automatic fixes.`, { state: 'done', data: { round, issues: verdict.issues } });
      break;
    }

    await say('devil', `Found ${verdict.errors.length} problem(s) — sending the ${targets.map((t) => LABEL[t]).join(', ')} back to Workhorse.`, {
      state: 'rejected',
      data: { round, issues: verdict.issues },
    });

    for (const deliverable of targets) {
      const step = brief.steps.find((s) => s.deliverable === deliverable);
      await say('workhorse', `Fixing the ${LABEL[deliverable]} (${byDeliverable[deliverable].length} problem(s))…`, { state: 'working' });
      plan[deliverable] = await workhorse.revise(step, plan[deliverable], byDeliverable[deliverable], input, today, plan);
      await say('workhorse', `Revised the ${LABEL[deliverable]}.`, { state: 'done' });
    }
  }

  // 4. Safety net: guarantee hard constraints even if the model kept failing.
  const autoFixes = [];
  if (runAllChecks(plan, input, today).some((i) => i.severity === 'error')) {
    const s = fixSchedule(plan.schedule);
    const b = fixBudget(plan.budget, input);
    const c = fixChecklist(plan.checklist, input, today);
    plan.schedule = s.schedule;
    plan.budget = b.budget;
    plan.checklist = c.checklist;
    autoFixes.push(...s.changes, ...b.changes, ...c.changes);
    verdict = await devil.review(plan, input, today, { useJudgement: false });
    await say('devil', `Applied ${autoFixes.length} automatic fix(es). Final check: ${verdict.errors.length ? `${verdict.errors.length} problem(s) remain` : 'passed'}.`, { state: 'done' });
  }

  const result = {
    input,
    today,
    overview: { summary: brief.summary, assumptions: brief.assumptions, steps: brief.steps },
    schedule: plan.schedule,
    budget: plan.budget,
    checklist: plan.checklist,
    review: {
      rounds: history.length,
      history,
      fixedCount: countFixed(history),
      openWarnings: verdict.warnings,
      remainingErrors: verdict.errors,
      autoFixes,
      summary: verdict.summary || '',
      approved: verdict.errors.length === 0,
    },
    meta: {
      mode: isLive() ? 'live' : 'demo',
      model: modelName(),
      generatedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
    },
  };
  emit({ type: 'result', plan: result });
  return result;
}

/** Errors raised in earlier rounds that no longer appear in the final round. */
function countFixed(history) {
  if (history.length < 2) return 0;
  const last = new Set(history[history.length - 1].issues.filter((i) => i.severity === 'error').map((i) => i.message));
  const earlier = new Set(history.slice(0, -1)
    .flatMap((h) => h.issues.filter((i) => i.severity === 'error'))
    .map((i) => i.message));
  return [...earlier].filter((m) => !last.has(m)).length;
}
