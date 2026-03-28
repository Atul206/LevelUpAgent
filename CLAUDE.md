# CLAUDE.md — LevelUp
## Paste this into Claude Code or Cursor agent mode. It builds the full app.

---

## What you are building

A **locally-running career progression platform** for a single user (the developer)
to evaluate whether AI-powered behavioral assessment helps software engineers
identify and close promotion gaps.

The user will test this on themselves over 6 months. It is not a production app.
It is a personal evaluation tool.

**Core loop:**
1. User answers a behavioral scenario (open-ended text)
2. Claude API evaluates the response against a promotion rubric
3. Gap scores update in SQLite
4. Dashboard shows what to work on next
5. Repeat every few days — track progress over 6 months

---

## Tech stack — use exactly this

```
Frontend:   React 18 + TypeScript + Vite (port 5173)
Backend:    Express.js + TypeScript (port 3001)
Database:   better-sqlite3 — local SQLite at ~/.levelup/memory.db
AI:         @anthropic-ai/sdk — claude-sonnet-4-6
Styling:    TailwindCSS 3
Charts:     Recharts
Dev:        concurrently + tsx (watch mode)
```

No Docker. No cloud DB. No auth. Single user only.

---

## Build order — follow this exactly, in sequence

### Phase 1: Scaffold (do this first)

```bash
npx create-vite@latest . -- --template react-ts
npm install
npm install @anthropic-ai/sdk better-sqlite3 express cors recharts
npm install -D @types/better-sqlite3 @types/express @types/cors tsx concurrently tailwindcss postcss autoprefixer
npx tailwindcss init -p
mkdir -p server/db server/claude server/routes src/pages src/components src/store src/api
mkdir -p ~/.levelup
```

Update `package.json` scripts:
```json
"scripts": {
  "dev": "concurrently \"npm run server\" \"npm run client\"",
  "client": "vite",
  "server": "tsx watch server/index.ts",
  "build": "tsc && vite build"
}
```

Update `vite.config.ts` to proxy API calls:
```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3001'
    }
  }
})
```

Update `tailwind.config.js`:
```js
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {} },
  plugins: []
}
```

Add to `src/index.css`:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

---

### Phase 2: SQLite schema

Create `server/db/database.ts`:

```typescript
import Database from 'better-sqlite3'
import path from 'path'
import os from 'os'
import fs from 'fs'

const DB_DIR = path.join(os.homedir(), '.levelup')
const DB_PATH = process.env.DB_PATH || path.join(DB_DIR, 'memory.db')

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true })

export const db = new Database(DB_PATH)
db.pragma('journal_mode = WAL')

db.exec(`
  CREATE TABLE IF NOT EXISTS user_profile (
    id INTEGER PRIMARY KEY DEFAULT 1,
    name TEXT DEFAULT 'Me',
    current_level TEXT NOT NULL DEFAULT 'SDE2',
    target_level TEXT NOT NULL DEFAULT 'SDE3',
    company_type TEXT DEFAULT 'INDIA_PRODUCT',
    career_arc TEXT DEFAULT 'IC',
    short_term_goal TEXT,
    long_term_goal TEXT,
    next_perf_date TEXT,
    motivation_type TEXT DEFAULT 'COMPETENCE',
    onboarded INTEGER DEFAULT 0,
    created_at INTEGER DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    started_at INTEGER NOT NULL DEFAULT (unixepoch()),
    completed_at INTEGER,
    session_number INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS responses (
    id TEXT PRIMARY KEY,
    session_id TEXT REFERENCES sessions(id),
    scenario_id TEXT NOT NULL,
    skill_domain TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    scenario_text TEXT NOT NULL,
    response_text TEXT NOT NULL,
    time_seconds INTEGER,
    was_skipped INTEGER DEFAULT 0,
    ai_score REAL,
    ai_level_detected TEXT,
    ai_strengths TEXT,
    ai_gaps TEXT,
    ai_evidence TEXT,
    ai_mindset TEXT,
    created_at INTEGER DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS gap_scores (
    skill_domain TEXT PRIMARY KEY,
    score REAL NOT NULL DEFAULT 5.0,
    status TEXT DEFAULT 'OPEN',
    is_gating INTEGER DEFAULT 0,
    last_updated INTEGER DEFAULT (unixepoch()),
    response_count INTEGER DEFAULT 0
  );

  INSERT OR IGNORE INTO user_profile (id) VALUES (1);

  INSERT OR IGNORE INTO gap_scores (skill_domain, score, is_gating) VALUES
    ('CROSS_TEAM_INFLUENCE', 5.0, 1),
    ('AMBIGUITY_NAVIGATION', 5.0, 1),
    ('STAKEHOLDER_ALIGNMENT', 5.0, 0),
    ('TECHNICAL_DEPTH', 5.0, 0),
    ('SYSTEM_DESIGN', 5.0, 0),
    ('MENTORING', 5.0, 0),
    ('CODE_REVIEW_LEADERSHIP', 5.0, 0),
    ('FAILURE_OWNERSHIP', 5.0, 0);
`)

export default db
```

---

### Phase 3: Claude API evaluator

Create `server/claude/evaluator.ts`:

```typescript
import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export interface EvalInput {
  scenarioText: string
  responseText: string
  skillDomain: string
  targetLevel: string
  currentLevel: string
}

export interface EvalOutput {
  score: number
  levelDetected: string
  strengths: string[]
  gaps: string[]
  evidence: string
  mindset: 'GROWTH' | 'DEVELOPING' | 'FIXED'
  nextSuggestion: string
}

const DOMAIN_EXPECTATIONS: Record<string, Record<string, string>> = {
  CROSS_TEAM_INFLUENCE: {
    SDE2: 'Flags issues to own team, defers to senior engineers, escalates to own manager',
    SDE3: 'Drives resolution directly across teams, builds technical case, owns outcome without manager escalation',
    LEAD: 'Sets cross-team norms, builds alignment mechanisms proactively'
  },
  AMBIGUITY_NAVIGATION: {
    SDE2: 'Asks for clarification, waits for specs, needs defined tasks',
    SDE3: 'Defines scope themselves, makes decisions with partial info, communicates assumptions',
    LEAD: 'Creates clarity for others, turns ambiguous problems into structured plans for the team'
  },
  STAKEHOLDER_ALIGNMENT: {
    SDE2: 'Communicates within team, keeps PM updated on status',
    SDE3: 'Proactively manages stakeholder expectations, surfaces trade-offs before they become problems',
    LEAD: 'Drives alignment across multiple stakeholder groups simultaneously'
  },
  TECHNICAL_DEPTH: {
    SDE2: 'Implements features correctly, follows existing patterns',
    SDE3: 'Designs solutions for new problems, evaluates trade-offs, owns architecture for a service',
    LEAD: 'Sets technical direction for a team, identifies systemic issues'
  },
  SYSTEM_DESIGN: {
    SDE2: 'Can explain existing system design, contributes to design reviews',
    SDE3: 'Designs scalable systems independently, considers failure modes and operational concerns',
    LEAD: 'Architects systems across teams, defines technical strategy'
  },
  MENTORING: {
    SDE2: 'Helps peers when asked, pair programs occasionally',
    SDE3: 'Actively develops junior engineers, gives structured feedback, accelerates team growth',
    LEAD: 'Builds a mentoring culture, grows SDE3-level engineers'
  },
  CODE_REVIEW_LEADERSHIP: {
    SDE2: 'Reviews code for correctness, catches bugs',
    SDE3: 'Reviews for architecture, maintainability, and team standards — raises the bar',
    LEAD: 'Defines code review standards for the team'
  },
  FAILURE_OWNERSHIP: {
    SDE2: 'Reports bugs, fixes issues assigned to them',
    SDE3: 'Owns incidents end-to-end, drives postmortems, implements systemic fixes',
    LEAD: 'Creates failure prevention culture, blameless postmortem processes'
  }
}

export async function evaluateResponse(input: EvalInput): Promise<EvalOutput> {
  const domainExpectations = DOMAIN_EXPECTATIONS[input.skillDomain] || {}
  
  const prompt = `You are a calibrated promotion committee evaluator for software engineering roles.

SCENARIO: ${input.scenarioText}

ENGINEER'S RESPONSE: ${input.responseText}

SKILL DOMAIN: ${input.skillDomain}
CURRENT LEVEL: ${input.currentLevel}
TARGET LEVEL: ${input.targetLevel}

LEVEL EXPECTATIONS FOR THIS DOMAIN:
${Object.entries(domainExpectations).map(([level, desc]) => `${level}: ${desc}`).join('\n')}

SCORING RUBRIC (0-10):
0-3: Clearly below ${input.currentLevel} bar
4-5: Solid ${input.currentLevel} — meeting current level bar
6-7: Approaching ${input.targetLevel} — showing some next-level behaviors  
8-9: Strongly at ${input.targetLevel} bar — consistent next-level thinking
10: Exceeding ${input.targetLevel} — would be promoted today

MINDSET SIGNALS:
GROWTH: Acknowledges what they'd do differently, asks what they missed, reflects on gaps
DEVELOPING: Some self-awareness, mixed signals
FIXED: Justifies approach defensively, blames external factors, no reflection

Be specific. Quote or paraphrase from their response. Don't soften low scores.
Evidence must be concrete enough for a manager to use in a committee review.

Respond ONLY in this JSON format, no other text:
{
  "score": 6.5,
  "levelDetected": "SDE2",
  "strengths": ["specific strength quoting their response"],
  "gaps": ["specific gap with what SDE3 would do instead"],
  "evidence": "One concrete sentence for a promo doc",
  "mindset": "GROWTH",
  "nextSuggestion": "Try a harder cross-team scenario where the other party outranks you"
}`

  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 800,
    messages: [{ role: 'user', content: prompt }]
  })

  const raw = message.content
    .filter(b => b.type === 'text')
    .map(b => b.text)
    .join('')

  try {
    const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim())
    return parsed as EvalOutput
  } catch {
    return {
      score: 5.0,
      levelDetected: input.currentLevel,
      strengths: ['Response received'],
      gaps: ['Could not parse evaluation — try again'],
      evidence: '',
      mindset: 'DEVELOPING',
      nextSuggestion: 'Continue with similar scenarios'
    }
  }
}
```

---

### Phase 4: Express routes

Create `server/index.ts`:

```typescript
import express from 'express'
import cors from 'cors'
import 'dotenv/config'
import db from './db/database'
import { evaluateResponse } from './claude/evaluator'
import { randomUUID } from 'crypto'

const app = express()
app.use(cors())
app.use(express.json())

app.get('/api/health', (_, res) => res.json({ ok: true }))

app.get('/api/profile', (_, res) => {
  const profile = db.prepare('SELECT * FROM user_profile WHERE id = 1').get()
  res.json(profile)
})

app.post('/api/profile', (req, res) => {
  const p = req.body
  db.prepare(`
    UPDATE user_profile SET
      name = ?, current_level = ?, target_level = ?,
      company_type = ?, career_arc = ?, short_term_goal = ?,
      long_term_goal = ?, next_perf_date = ?,
      motivation_type = ?, onboarded = 1
    WHERE id = 1
  `).run(
    p.name, p.currentLevel, p.targetLevel,
    p.companyType, p.careerArc, p.shortTermGoal,
    p.longTermGoal, p.nextPerfDate, p.motivationType
  )
  res.json({ ok: true })
})

app.get('/api/gaps', (_, res) => {
  const gaps = db.prepare('SELECT * FROM gap_scores ORDER BY score ASC').all()
  res.json(gaps)
})

app.post('/api/evaluate', async (req, res) => {
  try {
    const { scenarioId, scenarioText, responseText, skillDomain, difficulty } = req.body
    const profile: any = db.prepare('SELECT * FROM user_profile WHERE id = 1').get()
    
    const evaluation = await evaluateResponse({
      scenarioText,
      responseText,
      skillDomain,
      targetLevel: profile.target_level,
      currentLevel: profile.current_level
    })

    const responseId = randomUUID()
    const sessionId = randomUUID()
    const sessionCount = (db.prepare('SELECT COUNT(*) as c FROM sessions').get() as any).c + 1

    db.prepare('INSERT INTO sessions (id, session_number) VALUES (?, ?)').run(sessionId, sessionCount)
    
    db.prepare(`
      INSERT INTO responses (
        id, session_id, scenario_id, skill_domain, difficulty,
        scenario_text, response_text,
        ai_score, ai_level_detected, ai_strengths,
        ai_gaps, ai_evidence, ai_mindset
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      responseId, sessionId, scenarioId, skillDomain, difficulty,
      scenarioText, responseText,
      evaluation.score, evaluation.levelDetected,
      JSON.stringify(evaluation.strengths),
      JSON.stringify(evaluation.gaps),
      evaluation.evidence, evaluation.mindset
    )

    const existing: any = db.prepare('SELECT * FROM gap_scores WHERE skill_domain = ?').get(skillDomain)
    const newScore = existing
      ? (existing.score * existing.response_count + evaluation.score) / (existing.response_count + 1)
      : evaluation.score

    db.prepare(`
      UPDATE gap_scores SET
        score = ?, last_updated = unixepoch(),
        response_count = response_count + 1,
        status = CASE WHEN ? >= 8.0 THEN 'CLOSED' ELSE 'OPEN' END
      WHERE skill_domain = ?
    `).run(newScore, newScore, skillDomain)

    db.prepare('UPDATE sessions SET completed_at = unixepoch() WHERE id = ?').run(sessionId)

    res.json({ evaluation, responseId, newDomainScore: newScore })
  } catch (err: any) {
    console.error(err)
    res.status(500).json({ error: err.message })
  }
})

app.get('/api/history', (_, res) => {
  const responses = db.prepare(`
    SELECT r.*, s.session_number, s.started_at as session_date
    FROM responses r
    JOIN sessions s ON r.session_id = s.id
    ORDER BY r.created_at DESC
    LIMIT 50
  `).all()
  res.json(responses)
})

app.get('/api/stats', (_, res) => {
  const totalResponses = (db.prepare('SELECT COUNT(*) as c FROM responses').get() as any).c
  const totalSessions = (db.prepare('SELECT COUNT(*) as c FROM sessions').get() as any).c
  const avgScore = (db.prepare('SELECT AVG(ai_score) as avg FROM responses').get() as any).avg
  const gatingClosed = (db.prepare("SELECT COUNT(*) as c FROM gap_scores WHERE is_gating = 1 AND status = 'CLOSED'").get() as any).c
  const gatingTotal = (db.prepare("SELECT COUNT(*) as c FROM gap_scores WHERE is_gating = 1").get() as any).c
  res.json({ totalResponses, totalSessions, avgScore, gatingClosed, gatingTotal })
})

const PORT = process.env.PORT || 3001
app.listen(PORT, () => console.log(`LevelUp API running on :${PORT}`))
```

---

### Phase 5: Scenario bank

Create `src/data/scenarios.ts` — the built-in scenario bank (no external files needed):

```typescript
export interface Scenario {
  id: string
  skillDomain: string
  difficulty: 'EASY' | 'MEDIUM' | 'HARD'
  title: string
  scenario: string
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'cross_001',
    skillDomain: 'CROSS_TEAM_INFLUENCE',
    difficulty: 'MEDIUM',
    title: 'The breaking API change',
    scenario: `Your team owns Service A, used by 4 other teams. Team B is about to ship a change to a shared library that will silently corrupt data in your service. You spotted this in code review. Team B's lead outranks you and disagrees with your read of the impact. Their deadline is tomorrow. Walk me through exactly how you handle this — what you say, to whom, and in what order.`
  },
  {
    id: 'cross_002',
    skillDomain: 'CROSS_TEAM_INFLUENCE',
    difficulty: 'HARD',
    title: 'No one owns the problem',
    scenario: `A production incident has been going for 2 hours. The on-call rotation says it's Team B's service, but Team B says the root cause is in Team C's infrastructure. Team C is unresponsive. Customers are affected. You are not the on-call owner for any of these services. What do you do?`
  },
  {
    id: 'ambig_001',
    skillDomain: 'AMBIGUITY_NAVIGATION',
    difficulty: 'MEDIUM',
    title: 'The PM just quit',
    scenario: `Your PM quit yesterday mid-sprint. No replacement for 3 weeks. You have a team of 4 engineers, active commitments to 2 other teams, and a public launch in 6 weeks that leadership is tracking. How do you handle the next 3 weeks?`
  },
  {
    id: 'ambig_002',
    skillDomain: 'AMBIGUITY_NAVIGATION',
    difficulty: 'HARD',
    title: 'Conflicting priorities',
    scenario: `Your EM tells you Monday: "Make reliability your top priority." Your PM tells you Tuesday: "We need to ship the new feature by Friday — reliability work can wait." You have 3 engineers. Friday is in 4 days. What do you do?`
  },
  {
    id: 'stake_001',
    skillDomain: 'STAKEHOLDER_ALIGNMENT',
    difficulty: 'MEDIUM',
    title: 'The slipping deadline',
    scenario: `You're 2 weeks from a deadline you committed to 6 weeks ago. You've just realised you need 4 more weeks to do it properly, or you can ship something broken in 2 weeks. Leadership is tracking this milestone. How and when do you communicate this, and what do you propose?`
  },
  {
    id: 'mentor_001',
    skillDomain: 'MENTORING',
    difficulty: 'EASY',
    title: 'The struggling junior',
    scenario: `A junior engineer on your team (SDE1, 6 months in) consistently ships code that needs 3-4 rounds of review before it's mergeable. The feedback isn't getting through. They're not incompetent — they're trying. How do you approach this?`
  },
  {
    id: 'mentor_002',
    skillDomain: 'MENTORING',
    difficulty: 'MEDIUM',
    title: 'Invisible growth',
    scenario: `A mid-level engineer on your team is technically solid but never speaks up in design discussions, never pushes back, and constantly undersells their work in performance reviews. They are significantly underleveled for their actual skills. What do you do?`
  },
  {
    id: 'failure_001',
    skillDomain: 'FAILURE_OWNERSHIP',
    difficulty: 'MEDIUM',
    title: 'Your outage',
    scenario: `You shipped a change on Friday that caused a 45-minute outage for 30% of users on Saturday. The bug was in code you owned and reviewed yourself. It's now Monday. Walk me through everything you do — in order — from when you learn about it until the situation is fully closed.`
  },
  {
    id: 'sysdesign_001',
    skillDomain: 'SYSTEM_DESIGN',
    difficulty: 'MEDIUM',
    title: 'Design a rate limiter',
    scenario: `Your team's public API is getting hammered by a small number of abusive clients — 5% of clients are generating 80% of traffic. You need to add rate limiting. Walk me through how you'd design this. What are the trade-offs? What would you ship first vs later?`
  },
  {
    id: 'codereview_001',
    skillDomain: 'CODE_REVIEW_LEADERSHIP',
    difficulty: 'EASY',
    title: 'The clever but unreadable PR',
    scenario: `A senior engineer on your team submits a PR with a clever solution that is genuinely hard to understand. It works correctly. The code is dense and relies on non-obvious language features. Three junior engineers will need to maintain this code. How do you handle this code review?`
  }
]

export function getNextScenario(gapScores: any[], completedIds: string[]): Scenario {
  const sorted = [...gapScores]
    .filter(g => g.status === 'OPEN')
    .sort((a, b) => a.score - b.score)

  for (const gap of sorted) {
    const candidate = SCENARIOS.find(
      s => s.skillDomain === gap.skill_domain && !completedIds.includes(s.id)
    )
    if (candidate) return candidate
  }

  return SCENARIOS.find(s => !completedIds.includes(s.id)) ?? SCENARIOS[0]
}
```

---

### Phase 6: React pages

Create these 4 pages. Keep them simple — this is for personal use, not a product.

**`src/pages/Onboarding.tsx`** — collects level, track, goal (5 questions, saves to DB)

**`src/pages/Dashboard.tsx`** — shows:
- Gap radar (Recharts RadarChart with 8 skill domains)
- Top gating gap (highlighted)
- "Start session" button → goes to ScenarioRunner
- Stats: total sessions, avg score, streak

**`src/pages/ScenarioRunner.tsx`** — shows:
- The scenario text (read-only)
- A textarea for the response (min 50 chars)
- Timer (counts up — signals time on task)
- "Submit" button → calls `/api/evaluate` → goes to FeedbackView

**`src/pages/FeedbackView.tsx`** — shows:
- AI score (large number, colour-coded: red <5, amber 5-7, green >7)
- Level detected
- Strengths (green bullets)
- Gaps (red bullets) — this is the most important part
- Evidence sentence
- Mindset signal
- "Next scenario" button

**`src/App.tsx`** routing:
```tsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import Onboarding from './pages/Onboarding'
import Dashboard from './pages/Dashboard'
import ScenarioRunner from './pages/ScenarioRunner'
import FeedbackView from './pages/FeedbackView'

export default function App() {
  const [onboarded, setOnboarded] = useState<boolean | null>(null)

  useEffect(() => {
    fetch('/api/profile')
      .then(r => r.json())
      .then(p => setOnboarded(!!p.onboarded))
  }, [])

  if (onboarded === null) return <div className="p-8 text-gray-500">Loading...</div>

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={onboarded ? <Navigate to="/dashboard" /> : <Navigate to="/onboarding" />} />
        <Route path="/onboarding" element={<Onboarding onComplete={() => setOnboarded(true)} />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/scenario" element={<ScenarioRunner />} />
        <Route path="/feedback" element={<FeedbackView />} />
      </Routes>
    </BrowserRouter>
  )
}
```

---

### Phase 7: Self-evaluation log

Create `SELF_LOG.md` in the project root — update this yourself each week:

```markdown
# LevelUp — 6-month self-evaluation log

## My profile
- Level: SDE2
- Target: SDE3
- Company: [your company type]
- Started: [date]

## Weekly check-ins

### Week 1 — [date]
Sessions: 0
Scenarios completed: 0
Top gap: CROSS_TEAM_INFLUENCE (5.0)
How feedback felt: 
What I noticed:

### Week 4 — [date]
Sessions: ?
Avg score: ?
Top gap: ?
Did gap scores change?: 
Is the AI feedback credible (1-10)?: 
Would I pay ₹499/mo for this?:

### Week 12 — [date]
Real behavior change observed?: 
Shared with manager?:
What's missing from the product?:

### Week 26 — FINAL — [date]
Got promoted?: 
Platform verdict (build/pivot/drop):
What actually changed:
```

---

## What the agent should NOT build

- Login / auth (single user only)
- Mobile responsiveness (desktop only for eval)  
- Email notifications
- Sharing features
- Anything in the adaptive psychology engine from the research doc
- The population model or cross-user learning
- Any feature not listed above

The goal is a working self-evaluation tool in one weekend, not a product.
Ship the loop: onboard → scenario → evaluate → gap score updates → repeat.
Everything else is post-validation roadmap.

---

## Running it

```bash
npm run dev
# Frontend: http://localhost:5173
# Backend: http://localhost:3001
# DB: ~/.levelup/memory.db
```

Check DB directly any time:
```bash
sqlite3 ~/.levelup/memory.db "SELECT skill_domain, ROUND(score,2) as score, status FROM gap_scores ORDER BY score;"
```

Export your data any time:
```bash
sqlite3 -csv ~/.levelup/memory.db "SELECT * FROM responses;" > my_responses.csv
```
