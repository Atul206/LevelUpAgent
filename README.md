# LevelUp — AI-Powered Career Progression Tool

A locally-running personal growth platform for software engineers to identify and close promotion gaps using AI-powered behavioral assessment.

> Built for personal use. No cloud. No auth. Your data stays on your machine.

---

## What it does

1. You answer a behavioral scenario (open-ended, real-world situation)
2. Claude evaluates your response against a promotion rubric for your target level
3. A coaching agent gives you the best possible answer + 3 concrete weekly actions
4. Gap scores update in SQLite — your dashboard shows what to work on next
5. Repeat every few days. Track progress over 6 months.

---

## Tech stack

| Layer | Tool |
|---|---|
| Frontend | React 18 + TypeScript + Vite (port 5173) |
| Backend | Express.js + TypeScript (port 3001) |
| Database | better-sqlite3 — local SQLite at `~/.levelup/memory.db` |
| AI | Claude Code CLI (`claude-code` adapter) or Anthropic API |
| Styling | TailwindCSS 3 + Recharts |

---

## Prerequisites

- Node.js 18+
- Claude Code CLI installed and logged in:

```bash
npm install -g @anthropic-ai/claude-code
claude login
```

---

## Setup

```bash
# Clone / enter the project
cd personal-growth-platform

# Install dependencies
npm install

# Start everything
./run.sh
```

Open **http://localhost:5173** — complete the 5-question onboarding, then start your first session.

---

## Starting and stopping

```bash
# Start both servers (recommended)
./run.sh

# Or via npm
npm start
```

`./run.sh` handles everything:
- Kills any stale processes on ports 3001 / 5173
- Auto-configures the Claude Code adapter in the DB (one-time, persisted)
- Verifies `claude` CLI is available
- Starts backend → waits for health check → starts frontend
- On `Ctrl+C`: graceful shutdown + SQLite WAL flush to ensure all data is saved

```bash
# Reset adapter config if needed
./run.sh --reset
```

---

## Skill domains tracked

| Domain | Gating for promotion |
|---|---|
| Cross-Team Influence | Yes |
| Ambiguity Navigation | Yes |
| Stakeholder Alignment | No |
| Technical Depth | No |
| System Design | No |
| Mentoring | No |
| Code Review Leadership | No |
| Failure Ownership | No |

Levels: `SDE2` → `SDE3` → `Lead` → `EM`

A domain is **closed** (promotion unblocked) when its rolling average score reaches **8.0 / 10**.

---

## Scoring rubric

| Score | Meaning |
|---|---|
| 0–3 | Below current level |
| 4–5 | Solid at current level |
| 6–7 | Approaching target level |
| 8–9 | Strongly at target level |
| 10 | Would be promoted today |

---

## AI adapter

The app supports two ways to connect to Claude:

**Claude Code CLI** (default — no API key needed)
Uses your local `claude` CLI session. Configured automatically by `./run.sh`.

**Claude API** (direct)
Go to **Settings** in the app, select Claude API, paste your Anthropic API key.

The adapter choice is persisted in `~/.levelup/memory.db` — you only configure it once.

---

## Evaluation pipeline

Each scenario submission triggers two sequential Claude calls (both run in the background — UI is never blocked):

1. **Evaluator agent** — scores 0–10, detects level, identifies strengths and gaps, writes promo-doc evidence
2. **Coach agent** — gives the ideal answer for your target level, 3 concrete weekly actions, growth direction, and a harder follow-up scenario to try

Results appear in **Feedback** and **History** pages once ready (~30–45s). A nudge toast appears bottom-right when evaluation completes.

---

## Custom scenarios

You can add real situations from your company:

1. Go to **My Scenarios** (Dashboard → My Scenarios button)
2. Add a title, skill domain, difficulty, and the scenario text
3. Click **Practice** — it runs through the full evaluation + coaching pipeline
4. Results are saved in History like any other session

---

## History and re-evaluation

**Session History** shows all completed responses. Each entry:
- Shows score, detected level, mindset signal
- Expands to show scenario, your response, strengths, gaps, promo-doc evidence, and coach insights
- Has a **Re-evaluate** button — re-runs the AI on the same response (useful when a previous eval failed or you want a fresh read)

Re-evaluation is also non-blocking — the card shows `Evaluating...` while Claude runs in background.

---

## Database

All data is stored locally at `~/.levelup/memory.db`.

```bash
# View gap scores
sqlite3 ~/.levelup/memory.db \
  "SELECT skill_domain, ROUND(score,2) as score, status, response_count FROM gap_scores ORDER BY score;"

# Export all responses to CSV
sqlite3 -csv ~/.levelup/memory.db "SELECT * FROM responses;" > my_responses.csv

# Export sessions
sqlite3 -csv ~/.levelup/memory.db "SELECT * FROM sessions;" > sessions.csv
```

---

## Project structure

```
personal-growth-platform/
├── run.sh                    # One-step start script
├── scripts/
│   └── configure.ts          # Pre-start adapter configuration
├── server/
│   ├── index.ts              # Express API (all routes)
│   ├── claude/
│   │   └── evaluator.ts      # Evaluator + Coach agents
│   └── db/
│       └── database.ts       # SQLite schema + migrations
└── src/
    ├── pages/
    │   ├── Dashboard.tsx     # Gap radar + stats
    │   ├── ScenarioRunner.tsx# Scenario + response input
    │   ├── FeedbackView.tsx  # Evaluation results + coaching
    │   ├── History.tsx       # Session history + re-evaluate
    │   ├── CustomScenarios.tsx # Add/manage custom scenarios
    │   ├── Settings.tsx      # Adapter + API key config
    │   └── Onboarding.tsx    # Initial profile setup
    ├── hooks/
    │   └── useEvalPoll.ts    # Background polling hook
    └── components/
        └── EvalNudge.tsx     # Bottom-right status toast
```

---

## API endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Server health check |
| GET | `/api/profile` | Get user profile |
| POST | `/api/profile` | Update profile |
| GET | `/api/gaps` | Get all gap scores |
| GET | `/api/stats` | Aggregate stats |
| POST | `/api/evaluate` | Submit response (non-blocking) |
| GET | `/api/responses/:id` | Poll evaluation result |
| POST | `/api/re-evaluate/:id` | Re-run eval on past response |
| GET | `/api/history` | Last 50 responses |
| GET | `/api/custom-scenarios` | List custom scenarios |
| POST | `/api/custom-scenarios` | Create custom scenario |
| DELETE | `/api/custom-scenarios/:id` | Delete custom scenario |
| GET | `/api/settings` | Get adapter config |
| POST | `/api/settings` | Save adapter config |
| POST | `/api/settings/test` | Test adapter connection |

---

## Self-evaluation log

Update `SELF_LOG.md` weekly to track whether the platform is actually helping you grow. After 6 months, decide: build further, pivot, or drop.
