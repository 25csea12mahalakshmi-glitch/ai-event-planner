// Front-end for the AI Event Planner. No framework, no build step.

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const form = $('#plan-form');
const submitBtn = $('#submit-btn');
const log = $('#log');
const results = $('#results');
const AGENT_NAMES = { mastermind: 'Mastermind', workhorse: 'Workhorse', devil: "Devil's Advocate" };
const SYMBOL = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };

let currentPlan = null;

// ───────────────────────── helpers ─────────────────────────

/** Escape model/user text before it goes into HTML. */
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function money(n, currency) {
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return `${SYMBOL[currency] || ''}${Math.round(Number(n) || 0).toLocaleString(locale)}`;
}

function localIso(d = new Date()) {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return localIso(d);
}

function prettyDate(iso) {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function minutesBetween(a, b) {
  const [ah, am] = a.split(':').map(Number);
  const [bh, bm] = b.split(':').map(Number);
  return bh * 60 + bm - (ah * 60 + am);
}

const storage = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } },
};

// ───────────────────────── setup ─────────────────────────

const today = localIso();
form.date.min = today;

fetch('/api/health')
  .then((r) => r.json())
  .then((h) => {
    const badge = $('#mode-badge');
    badge.textContent = h.mode === 'live' ? `Live · ${h.model}` : 'Demo mode · add GEMINI_API_KEY for live AI';
    badge.classList.add(h.mode);
  })
  .catch(() => { $('#mode-badge').textContent = 'offline'; });

const EXAMPLES = {
  fest: { eventType: 'College fest', eventName: 'Techno Fiesta', date: addDays(today, 45), startTime: '09:30', budget: 150000, currency: 'INR', guests: 500, location: 'College auditorium & grounds', notes: 'Technical and cultural events, 2 chief guests, prizes for 10 events.' },
  workshop: { eventType: 'Workshop', eventName: 'Hands-on Python & AI', date: addDays(today, 21), startTime: '10:00', budget: 40000, currency: 'INR', guests: 60, location: 'CSE department lab', notes: 'Participants bring laptops. Need certificates.' },
  birthday: { eventType: 'Birthday party', eventName: "Anu's 10th birthday", date: addDays(today, 12), startTime: '17:30', budget: 20000, currency: 'INR', guests: 30, location: 'Home terrace', notes: 'Kids party with games and a magician if possible.' },
};

$$('[data-example]').forEach((btn) => btn.addEventListener('click', () => {
  const ex = EXAMPLES[btn.dataset.example];
  for (const [k, v] of Object.entries(ex)) if (form[k]) form[k].value = v;
  clearErrors();
}));

$$('.tabs button').forEach((btn) => btn.addEventListener('click', () => selectTab(btn.dataset.tab)));

function selectTab(name) {
  $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  $$('.tab-panel').forEach((p) => { p.hidden = p.dataset.panel !== name; });
}

// ───────────────────────── validation ─────────────────────────

function clearErrors() {
  $('#form-errors').hidden = true;
  $$('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'));
}

function showErrors(list) {
  const box = $('#form-errors');
  box.innerHTML = `<ul>${list.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`;
  box.hidden = false;
}

function readForm() {
  const data = Object.fromEntries(new FormData(form).entries());
  const errors = [];
  const mark = (name) => form[name].setAttribute('aria-invalid', 'true');

  if (!data.eventType.trim()) { errors.push('Tell us the event type.'); mark('eventType'); }
  if (!data.date) { errors.push('Pick a date.'); mark('date'); } else if (data.date < today) { errors.push('The date is in the past.'); mark('date'); }
  if (!(Number(data.budget) >= 100)) { errors.push('Budget must be at least 100.'); mark('budget'); }
  if (!(Number.isInteger(Number(data.guests)) && Number(data.guests) >= 1)) { errors.push('Guests must be a whole number of at least 1.'); mark('guests'); }

  return { data: { ...data, budget: Number(data.budget), guests: Number(data.guests) }, errors };
}

// ───────────────────────── run ─────────────────────────

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors();
  const { data, errors } = readForm();
  if (errors.length) return showErrors(errors);

  setBusy(true);
  resetAgents();
  log.innerHTML = '';
  results.hidden = true;

  try {
    const res = await fetch('/api/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error((body.errors || [`Server error ${res.status}`]).join(' '));
    }
    await readStream(res, handleEvent);
  } catch (err) {
    showErrors([err.message || 'Something went wrong.']);
    addSystemMessage(`⚠️ ${err.message || 'Something went wrong.'}`);
  } finally {
    setBusy(false);
  }
});

async function readStream(res, onEvent) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line) onEvent(JSON.parse(line));
    }
  }
  if (buffer.trim()) onEvent(JSON.parse(buffer));
}

function handleEvent(ev) {
  if (ev.type === 'agent') {
    setAgentState(ev.agent, ev.state);
    addMessage(ev);
  } else if (ev.type === 'result') {
    currentPlan = ev.plan;
    $$('.agent').forEach((a) => { if (!a.classList.contains('is-done')) setAgentState(a.dataset.agent, 'done'); });
    renderPlan(ev.plan);
  } else if (ev.type === 'error') {
    throw new Error(ev.message);
  }
}

function setBusy(busy) {
  submitBtn.disabled = busy;
  submitBtn.innerHTML = busy
    ? '<span class="spinner" aria-hidden="true"></span><span class="btn-label">Agents at work…</span>'
    : '<span class="btn-label">Plan my event</span>';
}

function resetAgents() {
  $$('.agent').forEach((a) => {
    a.className = 'agent';
    const s = $('.state', a);
    s.textContent = 'idle';
  });
}

function setAgentState(agent, state) {
  const el = $(`.agent[data-agent="${agent}"]`);
  if (!el) return;
  if (state === 'working') {
    $$('.agent.is-working').forEach((a) => { if (a !== el) { a.classList.remove('is-working'); } });
  }
  el.classList.remove('is-working', 'is-done', 'is-rejected');
  el.classList.add(`is-${state}`);
  $('.state', el).textContent = { working: 'working', done: 'done', rejected: 'sent back' }[state] || state;
}

function addMessage(ev) {
  const li = document.createElement('li');
  li.className = `msg${ev.state === 'rejected' ? ' rejected' : ''}`;
  li.dataset.agent = ev.agent;
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  let extra = '';
  if (ev.data?.steps) {
    extra = `<ul>${ev.data.steps.map((s) => `<li>Step ${s.id}: ${esc(s.title)} → <strong>${esc(s.assignedTo)}</strong></li>`).join('')}</ul>`;
  }
  if (ev.data?.issues?.length) {
    const shown = ev.state === 'rejected' ? ev.data.issues.filter((i) => i.severity === 'error') : ev.data.issues;
    if (shown.length) extra = `<ul>${shown.map((i) => `<li>${i.severity === 'error' ? '❌' : '⚠️'} ${esc(i.message)}</li>`).join('')}</ul>`;
  }
  li.innerHTML = `<span class="time">${time}</span><span class="who">${AGENT_NAMES[ev.agent] || esc(ev.agent)}</span>${esc(ev.message)}${extra}`;
  log.appendChild(li);
  log.scrollTop = log.scrollHeight;
}

function addSystemMessage(text) {
  const li = document.createElement('li');
  li.className = 'msg rejected';
  li.textContent = text;
  log.appendChild(li);
}

// ───────────────────────── render ─────────────────────────

function renderPlan(plan) {
  const { input, review } = plan;
  const title = input.eventName ? `${input.eventName} · ${input.eventType}` : input.eventType;
  $('#results-title').textContent = title;
  $('#plan-summary').textContent = plan.overview.summary;

  const totalSpent = plan.budget.lines.reduce((s, l) => s + Number(l.amount), 0);
  const days = Math.round((new Date(`${input.date}T00:00:00`) - new Date(`${plan.today}T00:00:00`)) / 86400000);
  $('#stats').innerHTML = [
    stat('Date', prettyDate(input.date), `${days} day(s) to go`),
    stat('Budget', money(input.budget, input.currency), `${money(input.budget / input.guests, input.currency)} per guest`),
    stat('Guests', input.guests.toLocaleString()),
    stat('Allocated', money(totalSpent, input.currency), totalSpent <= input.budget ? 'within budget' : 'over budget', totalSpent <= input.budget ? 'good' : 'bad'),
    stat('Review rounds', review.rounds, `${review.fixedCount} problem(s) fixed`),
    stat('Status', review.approved ? 'Approved ✓' : 'Needs attention', `${review.openWarnings.length} warning(s)`, review.approved ? 'good' : 'bad'),
  ].join('');

  renderSchedule(plan);
  renderBudget(plan);
  renderChecklist(plan);
  renderReview(plan);
  selectTab('schedule');
  results.hidden = false;
  results.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function stat(k, v, sub = '', cls = '') {
  return `<div class="stat ${cls}"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div>${sub ? `<div class="muted" style="font-size:.78rem">${esc(sub)}</div>` : ''}</div>`;
}

function renderSchedule(plan) {
  const items = plan.schedule.items;
  $('[data-panel="schedule"]').innerHTML = `
    <ol class="timeline">
      ${items.map((i) => `
        <li>
          <div class="t">${esc(i.start)} – ${esc(i.end)}<small>${minutesBetween(i.start, i.end)} min</small></div>
          <div><div class="a">${esc(i.activity)}</div>${i.notes ? `<div class="n">${esc(i.notes)}</div>` : ''}</div>
          <span class="o">${esc(i.owner || '—')}</span>
        </li>`).join('')}
    </ol>`;
}

function renderBudget(plan) {
  const { input } = plan;
  const lines = [...plan.budget.lines].sort((a, b) => b.amount - a.amount);
  const total = lines.reduce((s, l) => s + Number(l.amount), 0);
  const max = Math.max(...lines.map((l) => l.amount), 1);
  $('[data-panel="budget"]').innerHTML = `
    <div class="bars">
      ${lines.map((l) => {
        const pct = (l.amount / input.budget) * 100;
        const cont = /contingenc|buffer|reserve|emergenc|misc/i.test(l.category);
        return `
        <div class="bar${cont ? ' cont' : ''}">
          <div class="label">${esc(l.category)}${l.notes ? `<small>${esc(l.notes)}</small>` : ''}</div>
          <div class="track"><div class="fill" style="width:${((l.amount / max) * 100).toFixed(1)}%"></div></div>
          <div class="amt">${money(l.amount, input.currency)}<small>${pct.toFixed(1)}%</small></div>
        </div>`;
      }).join('')}
    </div>
    <div class="total-row"><span>Total allocated</span><span>${money(total, input.currency)} of ${money(input.budget, input.currency)}</span></div>`;
}

function checklistKey(plan) {
  return `checklist:${plan.meta.generatedAt}`;
}

function renderChecklist(plan) {
  const key = checklistKey(plan);
  const saved = storage.get(key) || {};
  const groups = new Map();
  plan.checklist.items.forEach((item, idx) => {
    if (!groups.has(item.due)) groups.set(item.due, []);
    groups.get(item.due).push({ ...item, idx, done: Boolean(saved[idx]) });
  });
  const panel = $('[data-panel="checklist"]');
  panel.innerHTML = `
    <div class="progress"><span id="cl-count"></span><div class="track"><div class="fill" id="cl-fill"></div></div></div>
    ${[...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([due, items]) => `
      <div class="due-group">
        <h4>${due === plan.input.date ? 'Event day · ' : ''}${esc(prettyDate(due))}</h4>
        ${items.map((t) => `
          <label class="task${t.done ? ' done' : ''}">
            <input type="checkbox" data-idx="${t.idx}" ${t.done ? 'checked' : ''} />
            <div><div class="name">${esc(t.task)}</div><div class="meta">${esc(t.owner || 'Unassigned')}${t.category ? ` · ${esc(t.category)}` : ''}</div></div>
            <span class="pill ${esc(t.priority)}">${esc(t.priority)}</span>
          </label>`).join('')}
      </div>`).join('')}`;

  const update = () => {
    const boxes = $$('input[type="checkbox"]', panel);
    const done = boxes.filter((b) => b.checked).length;
    $('#cl-count').textContent = `${done} of ${boxes.length} done`;
    $('#cl-fill').style.width = `${(done / boxes.length) * 100}%`;
  };
  panel.addEventListener('change', (e) => {
    if (e.target.type !== 'checkbox') return;
    e.target.closest('.task').classList.toggle('done', e.target.checked);
    const state = storage.get(key) || {};
    state[e.target.dataset.idx] = e.target.checked;
    storage.set(key, state);
    plan.checklist.items[e.target.dataset.idx].done = e.target.checked;
    update();
  });
  update();
}

function issueHtml(i) {
  return `
    <div class="issue">
      <span class="sev ${i.severity}">${i.severity}</span>
      <div>
        ${esc(i.message)}<span class="tag">${esc(i.deliverable)}</span><span class="tag">${i.source === 'rule' ? 'rule check' : 'AI review'}</span>
        ${i.fix ? `<div class="fix">Fix: ${esc(i.fix)}</div>` : ''}
      </div>
    </div>`;
}

function renderReview(plan) {
  const { review, overview, meta } = plan;
  $('[data-panel="review"]').innerHTML = `
    <div class="review-intro">
      <p>${review.approved
        ? `<span class="badge ok">Approved</span> Devil's Advocate signed off after ${review.rounds} round(s), with ${review.fixedCount} problem(s) caught and fixed along the way.`
        : `<span class="badge no">Needs attention</span> Some problems could not be fixed automatically — see below.`}</p>
      ${review.summary ? `<p class="muted" style="margin-top:6px">${esc(review.summary)}</p>` : ''}
    </div>

    <div class="round">
      <h4>🧠 Mastermind's breakdown</h4>
      <ol class="steps-list">${overview.steps.map((s) => `<li><strong>${esc(s.title)}</strong> → ${esc(s.assignedTo)}${s.instructions ? `<div class="muted">${esc(s.instructions)}</div>` : ''}</li>`).join('')}</ol>
      ${overview.assumptions.length ? `<p class="muted" style="margin-top:8px">Assumptions: ${overview.assumptions.map(esc).join(' · ')}</p>` : ''}
    </div>

    ${review.history.map((h) => `
      <div class="round">
        <h4>😈 Review round ${h.round} <span class="badge ${h.verdict === 'approve' ? 'ok' : 'no'}">${h.verdict === 'approve' ? 'approved' : 'sent back'}</span></h4>
        ${h.issues.length ? h.issues.map(issueHtml).join('') : '<p class="muted">No issues found.</p>'}
      </div>`).join('')}

    ${review.autoFixes.length ? `
      <div class="round">
        <h4>🔧 Automatic safety fixes</h4>
        <ul>${review.autoFixes.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
      </div>` : ''}

    <p class="muted" style="font-size:.8rem">Mode: ${esc(meta.mode)} · Model: ${esc(meta.model)} · Took ${(meta.durationMs / 1000).toFixed(1)}s</p>`;
}

// ───────────────────────── export ─────────────────────────

function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function slug(plan) {
  return `${(plan.input.eventName || plan.input.eventType).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${plan.input.date}`;
}

function toMarkdown(plan) {
  const { input } = plan;
  const m = (n) => money(n, input.currency);
  const lines = [
    `# ${input.eventName || input.eventType}`,
    '',
    `**Type:** ${input.eventType}  `,
    `**Date:** ${prettyDate(input.date)} · starts ${input.startTime}  `,
    `**Guests:** ${input.guests}  `,
    `**Budget:** ${m(input.budget)}${input.location ? `  \n**Location:** ${input.location}` : ''}`,
    '',
    plan.overview.summary,
    '',
    '## Schedule',
    '',
    '| Time | Activity | Owner | Notes |',
    '|---|---|---|---|',
    ...plan.schedule.items.map((i) => `| ${i.start}–${i.end} | ${i.activity} | ${i.owner} | ${i.notes || ''} |`),
    '',
    '## Budget split',
    '',
    '| Category | Amount | % | Notes |',
    '|---|---:|---:|---|',
    ...plan.budget.lines.map((l) => `| ${l.category} | ${m(l.amount)} | ${((l.amount / input.budget) * 100).toFixed(1)}% | ${l.notes || ''} |`),
    `| **Total** | **${m(plan.budget.lines.reduce((s, l) => s + l.amount, 0))}** | | |`,
    '',
    '## Checklist',
    '',
    ...plan.checklist.items.map((t) => `- [${t.done ? 'x' : ' '}] **${t.due}** — ${t.task} _(${t.owner}, ${t.priority})_`),
    '',
    "## Devil's Advocate review",
    '',
    `${plan.review.approved ? 'Approved' : 'Needs attention'} after ${plan.review.rounds} round(s); ${plan.review.fixedCount} problem(s) fixed.`,
    '',
    ...plan.review.history.flatMap((h) => [
      `### Round ${h.round} — ${h.verdict === 'approve' ? 'approved' : 'sent back'}`,
      ...(h.issues.length ? h.issues.map((i) => `- **${i.severity}** (${i.deliverable}): ${i.message}${i.fix ? ` → ${i.fix}` : ''}`) : ['- No issues.']),
      '',
    ]),
    `_Generated by AI Event Planner (${plan.meta.mode}, ${plan.meta.model}) on ${new Date(plan.meta.generatedAt).toLocaleString()}._`,
  ];
  return lines.join('\n');
}

$('#dl-json').addEventListener('click', () => currentPlan && download(`${slug(currentPlan)}.json`, JSON.stringify(currentPlan, null, 2), 'application/json'));
$('#dl-md').addEventListener('click', () => currentPlan && download(`${slug(currentPlan)}.md`, toMarkdown(currentPlan), 'text/markdown'));
$('#print').addEventListener('click', () => window.print());
