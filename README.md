# 🗓️ AI Event Planner — The Agent Trio

> **PromptWars × Syntax Squad** · Problem statement: *The Agent Trio (AI Event Planner)*

Enter an **event type, date, budget and number of guests**, and three AI agents work as a team to produce a **schedule, budget split and checklist** that is practical, checked and ready to use.

| Agent | Role |
|---|---|
| 🧠 **Mastermind** | Reads the brief, breaks the job into steps and assigns each one to Workhorse with event-specific instructions. |
| 🛠️ **Workhorse** | Completes each step (schedule → budget → checklist), and reworks anything Devil's Advocate sends back. |
| 😈 **Devil's Advocate** | Checks the whole plan for mistakes and risks, and sends work back to be fixed until it passes. |

You can watch the agents talk to each other live in the **Team room** while the plan is built.

![Agents working in the team room](docs/screenshot-team.png)

![The finished, checked plan](docs/screenshot-plan.png)

---

## Why three agents?

A single AI can draft a plan quickly, but it often can't catch its own mistakes: budgets that don't add up, overlapping time slots, deadlines after the event. This project separates **doing** from **checking**:

```mermaid
flowchart LR
    U[User input<br/>type · date · budget · guests] --> M[🧠 Mastermind<br/>break into steps]
    M -->|step 1: schedule<br/>step 2: budget<br/>step 3: checklist| W[🛠️ Workhorse<br/>complete each step]
    W --> D{😈 Devil's Advocate<br/>rule checks + AI review}
    D -->|errors found:<br/>send back with feedback| W
    D -->|approved| P[✅ Final plan]
    D -->|still failing after 3 rounds| F[🔧 Safe auto-fixes] --> P
```

### Devil's Advocate uses two layers

1. **Hard rule checks** (`src/lib/validators.js`) — exact maths an LLM can get wrong:
   - **Overspending** — budget lines must add up to exactly the total
   - **Unallocated money** — the split must cover the whole budget
   - **No safety buffer** — at least 5% contingency is required
   - **Clashing timings** — no overlapping schedule slots, no slot ending before it starts
   - **Late deadlines** — no checklist task due after the event date
   - **Consistency** — if the schedule has lunch, the budget must have food
   - Warnings for missing owners, overdue tasks, tiny food budgets per guest, long gaps, duplicates
2. **AI judgement review** (Gemini) — practicality and risks: missing permissions, safety, weather backup, under-funded categories, unrealistic timings.

Any **error** sends that part of the plan back to Workhorse with the exact problems and suggested fixes. The loop runs up to `MAX_REVIEW_ROUNDS` (default 3). If something is *still* wrong after that, deterministic **safety fixes** (`src/lib/autofix.js`) guarantee the user never receives a plan that overspends, has clashing times or has deadlines after the event — and every automatic change is shown in the review report.

---

## Features

- ⚡ **Live agent feed** — results stream from the server (NDJSON) so you see each agent's turn as it happens
- 📅 **Schedule** — timed run-of-show with owners, setup and cleanup
- 💰 **Budget split** — bar chart with amounts, percentages and a contingency buffer
- ✅ **Checklist** — tasks grouped by due date with owners and priorities; tick them off (saved in your browser)
- 🔍 **Review report** — every round, every issue found, what was fixed
- 📤 **Export** — download as Markdown or JSON, or print
- 🧪 **Demo mode** — runs fully without an API key using built-in rule-based planners (great for testing and CI)
- 🔒 Input validation, prompt-injection-safe handling of user notes, rate limiting, security headers, HTML escaping

## Tech stack

- **Backend:** Node.js 20+, Express 5
- **AI:** Google Gemini via the official [`@google/genai`](https://www.npmjs.com/package/@google/genai) SDK (JSON output mode)
- **Frontend:** plain HTML, CSS and JavaScript — no build step
- **Tests:** Node's built-in test runner (`node --test`)
- **Deploy:** Docker → Google Cloud Run

---

## Quick start

```bash
git clone https://github.com/<your-username>/ai-event-planner.git
cd ai-event-planner
npm install
cp .env.example .env        # then paste your key into GEMINI_API_KEY
npm start
```

Open **http://localhost:8080**.

Get a free Gemini API key at **https://aistudio.google.com/apikey**.
No key? The app still works in **demo mode** (the badge in the top-right tells you which mode is running).

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | — | Your Gemini API key. Without it the app runs in demo mode. |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Any Gemini model that supports JSON output. |
| `PORT` | `8080` | HTTP port (Cloud Run sets this automatically). |
| `MAX_REVIEW_ROUNDS` | `3` | Max Devil's Advocate rounds before safe auto-fixes. |
| `RATE_LIMIT_PER_MIN` | `8` | Plans allowed per IP per minute. |
| `TZ` | `Asia/Kolkata` | Time zone used for "today" when checking deadlines. |
| `DEMO_MODE` | `false` | `true` forces rule-based agents even if a key is set. |

---

## Deploy to Google Cloud Run

```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

gcloud run deploy ai-event-planner \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY=YOUR_KEY,TZ=Asia/Kolkata
```

Cloud Run builds the included `Dockerfile` and gives you a public URL.
For production, store the key in Secret Manager and use `--set-secrets GEMINI_API_KEY=gemini-key:latest` instead of `--set-env-vars`.

Run the container locally:

```bash
docker build -t ai-event-planner .
docker run -p 8080:8080 -e GEMINI_API_KEY=YOUR_KEY ai-event-planner
```

---

## API

### `POST /api/plan`

```json
{
  "eventType": "College fest",
  "eventName": "Techno Fiesta",
  "date": "2027-01-23",
  "startTime": "09:30",
  "budget": 150000,
  "currency": "INR",
  "guests": 500,
  "location": "College auditorium",
  "notes": "Technical and cultural events"
}
```

Required: `eventType`, `date`, `budget`, `guests`. Currency: `INR`, `USD`, `EUR` or `GBP`.

By default the response is a stream of newline-delimited JSON events:

```json
{"type":"agent","agent":"mastermind","state":"working","message":"Reading the brief…"}
{"type":"agent","agent":"devil","state":"rejected","message":"Found 1 problem(s) — sending the budget split back to Workhorse.","data":{...}}
{"type":"result","plan":{"schedule":{...},"budget":{...},"checklist":{...},"review":{...}}}
```

Send `Accept: application/json` to receive only the final plan as one JSON object.

### `GET /api/health`

Returns the current mode (`live` / `demo`) and model name.

---

## Project structure

```
ai-event-planner/
├── src/
│   ├── server.js              # Express app: API, streaming, security, static files
│   ├── agents/
│   │   ├── orchestrator.js    # The team loop: plan → build → review → revise
│   │   ├── mastermind.js      # Breaks the job into steps and assigns them
│   │   ├── workhorse.js       # Completes and revises each step
│   │   ├── devilsAdvocate.js  # Rule checks + AI review, decides what goes back
│   │   └── templates.js       # Planning knowledge per event type (demo mode + hints)
│   └── lib/
│       ├── llm.js             # Gemini client, JSON parsing, retries
│       ├── validators.js      # Deterministic mistake detection
│       ├── autofix.js         # Safety-net repairs
│       ├── input.js           # Request validation
│       └── time.js            # Date/time helpers
├── public/                    # Web UI (index.html, styles.css, app.js)
├── test/                      # Unit, end-to-end and API tests
├── docs/                      # Screenshots
├── Dockerfile
└── .github/workflows/ci.yml   # Runs tests on every push
```

## Tests

```bash
npm test
```

21 tests cover the validators, the auto-fixes, the full three-agent loop for six different events (always checking the budget adds up exactly, no timing clashes and no late deadlines), and the HTTP API.

---

## License

MIT — see [LICENSE](LICENSE).
