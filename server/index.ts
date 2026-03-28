import express from 'express'
import cors from 'cors'
import 'dotenv/config'
import db from './db/database'
import { evaluateResponse, coachResponse, CoachOutput } from './claude/evaluator'
import { randomUUID } from 'crypto'

const app = express()
app.use(cors())
app.use(express.json())

// ---------------------------------------------------------------------------
// Background evaluation helpers
// ---------------------------------------------------------------------------

async function runEvalInBackground(
  responseId: string,
  sessionId: string,
  evalInput: { scenarioText: string; responseText: string; skillDomain: string; difficulty: string; targetLevel: string; currentLevel: string; apiKey?: string; adapter?: string }
) {
  try {
    const evaluation = await evaluateResponse(evalInput)
    let coach: CoachOutput | undefined
    try { coach = await coachResponse(evalInput, evaluation) } catch { /* optional */ }

    db.prepare(`
      UPDATE responses SET
        ai_score = ?, ai_level_detected = ?, ai_strengths = ?,
        ai_gaps = ?, ai_evidence = ?, ai_mindset = ?,
        ai_coach = ?, eval_error = NULL
      WHERE id = ?
    `).run(
      evaluation.score, evaluation.levelDetected,
      JSON.stringify(evaluation.strengths),
      JSON.stringify(evaluation.gaps),
      evaluation.evidence, evaluation.mindset,
      coach ? JSON.stringify(coach) : null,
      responseId
    )

    const existing: any = db.prepare('SELECT * FROM gap_scores WHERE skill_domain = ?').get(evalInput.skillDomain)
    const newScore = existing
      ? (existing.score * existing.response_count + evaluation.score) / (existing.response_count + 1)
      : evaluation.score

    db.prepare(`
      UPDATE gap_scores SET
        score = ?, last_updated = unixepoch(),
        response_count = response_count + 1,
        status = CASE WHEN ? >= 8.0 THEN 'CLOSED' ELSE 'OPEN' END
      WHERE skill_domain = ?
    `).run(newScore, newScore, evalInput.skillDomain)

    db.prepare('UPDATE sessions SET completed_at = unixepoch() WHERE id = ?').run(sessionId)
    console.log(`[bg-eval] done responseId=${responseId} score=${evaluation.score}`)
  } catch (err: any) {
    console.error(`[bg-eval] failed responseId=${responseId}:`, err.message)
    db.prepare('UPDATE responses SET eval_error = ? WHERE id = ?').run(err.message, responseId)
    db.prepare('UPDATE sessions SET completed_at = unixepoch() WHERE id = ?').run(sessionId)
  }
}

async function runEvalInBackgroundReeval(
  responseId: string,
  sessionId: string,
  evalInput: { scenarioText: string; responseText: string; skillDomain: string; difficulty: string; targetLevel: string; currentLevel: string; apiKey?: string; adapter?: string },
  skillDomain: string,
  oldScore: number
) {
  try {
    const evaluation = await evaluateResponse(evalInput)
    let coach: CoachOutput | undefined
    try { coach = await coachResponse(evalInput, evaluation) } catch { /* optional */ }

    db.prepare(`
      UPDATE responses SET
        ai_score = ?, ai_level_detected = ?, ai_strengths = ?,
        ai_gaps = ?, ai_evidence = ?, ai_mindset = ?,
        ai_coach = ?, eval_error = NULL
      WHERE id = ?
    `).run(
      evaluation.score, evaluation.levelDetected,
      JSON.stringify(evaluation.strengths),
      JSON.stringify(evaluation.gaps),
      evaluation.evidence, evaluation.mindset,
      coach ? JSON.stringify(coach) : null,
      responseId
    )

    const gap: any = db.prepare('SELECT * FROM gap_scores WHERE skill_domain = ?').get(skillDomain)
    let newScore: number
    if (!gap || gap.response_count <= 1) {
      newScore = evaluation.score
    } else {
      newScore = ((gap.score * gap.response_count) - oldScore + evaluation.score) / gap.response_count
    }

    db.prepare(`
      UPDATE gap_scores SET
        score = ?, last_updated = unixepoch(),
        status = CASE WHEN ? >= 8.0 THEN 'CLOSED' ELSE 'OPEN' END
      WHERE skill_domain = ?
    `).run(newScore, newScore, skillDomain)

    console.log(`[bg-reeval] done responseId=${responseId} score=${evaluation.score}`)
  } catch (err: any) {
    console.error(`[bg-reeval] failed responseId=${responseId}:`, err.message)
    db.prepare('UPDATE responses SET eval_error = ? WHERE id = ?').run(err.message, responseId)
  }
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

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

app.get('/api/settings', (_, res) => {
  const profile: any = db.prepare('SELECT api_key, adapter_type FROM user_profile WHERE id = 1').get()
  const key = profile?.api_key || ''
  res.json({
    hasKey: !!key,
    maskedKey: key ? `sk-ant-...${key.slice(-4)}` : '',
    adapterType: profile?.adapter_type || 'claude-api'
  })
})

app.post('/api/settings', (req, res) => {
  const { apiKey, adapterType } = req.body
  db.prepare('UPDATE user_profile SET api_key = ?, adapter_type = ? WHERE id = 1')
    .run(apiKey || null, adapterType || 'claude-api')
  res.json({ ok: true })
})

app.post('/api/settings/test', async (req, res) => {
  const { apiKey, adapter } = req.body
  try {
    if (adapter === 'claude-code') {
      const { spawnSync } = await import('child_process')
      const result = spawnSync('claude', ['--version'], { encoding: 'utf8', timeout: 10_000 })
      if (result.error || result.status !== 0) throw new Error('claude CLI not found. Install it with: npm install -g @anthropic-ai/claude-code')
      res.json({ ok: true, message: result.stdout.trim() })
    } else {
      if (!apiKey?.trim()) throw new Error('API key is required for Claude API adapter')
      const Anthropic = (await import('@anthropic-ai/sdk')).default
      const client = new Anthropic({ apiKey: apiKey.trim() })
      await client.messages.create({ model: 'claude-sonnet-4-6', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] })
      res.json({ ok: true })
    }
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err.message })
  }
})

app.get('/api/gaps', (_, res) => {
  const gaps = db.prepare('SELECT * FROM gap_scores ORDER BY score ASC').all()
  res.json(gaps)
})

app.post('/api/evaluate', (req, res) => {
  try {
    const { scenarioId, scenarioText, responseText, skillDomain, difficulty } = req.body
    const profile: any = db.prepare('SELECT * FROM user_profile WHERE id = 1').get()

    const responseId = randomUUID()
    const sessionId = randomUUID()
    const sessionCount = (db.prepare('SELECT COUNT(*) as c FROM sessions').get() as any).c + 1

    // Insert session + response immediately with null AI fields
    db.prepare('INSERT INTO sessions (id, session_number) VALUES (?, ?)').run(sessionId, sessionCount)
    db.prepare(`
      INSERT INTO responses (
        id, session_id, scenario_id, skill_domain, difficulty,
        scenario_text, response_text
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(responseId, sessionId, scenarioId, skillDomain, difficulty, scenarioText, responseText)

    // Return immediately — UI is unblocked
    res.json({ responseId, sessionId, status: 'pending' })

    // Fire-and-forget background evaluation
    runEvalInBackground(responseId, sessionId, {
      scenarioText, responseText, skillDomain, difficulty,
      targetLevel: profile.target_level,
      currentLevel: profile.current_level,
      apiKey: profile.api_key || undefined,
      adapter: profile.adapter_type || 'claude-api'
    })
  } catch (err: any) {
    console.error(err)
    res.status(500).json({ error: err.message })
  }
})

app.get('/api/responses/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM responses WHERE id = ?').get(req.params.id)
  if (!row) return res.status(404).json({ error: 'Not found' })
  res.json(row)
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

app.post('/api/re-evaluate/:responseId', (req, res) => {
  try {
    const { responseId } = req.params
    const existing: any = db.prepare('SELECT * FROM responses WHERE id = ?').get(responseId)
    if (!existing) return res.status(404).json({ error: 'Response not found' })

    const profile: any = db.prepare('SELECT * FROM user_profile WHERE id = 1').get()

    // Mark as pending
    db.prepare('UPDATE responses SET ai_score = NULL, eval_error = NULL WHERE id = ?').run(responseId)

    // Return immediately
    res.json({ responseId, status: 'pending' })

    // Background eval — pass oldScore so gap_score can be adjusted properly
    const oldScore: number = existing.ai_score ?? 5.0
    runEvalInBackgroundReeval(responseId, existing.session_id, {
      scenarioText: existing.scenario_text,
      responseText: existing.response_text,
      skillDomain: existing.skill_domain,
      difficulty: existing.difficulty,
      targetLevel: profile.target_level,
      currentLevel: profile.current_level,
      apiKey: profile.api_key || undefined,
      adapter: profile.adapter_type || 'claude-api'
    }, existing.skill_domain, oldScore)
  } catch (err: any) {
    console.error(err)
    res.status(500).json({ error: err.message })
  }
})

app.get('/api/custom-scenarios', (_, res) => {
  const scenarios = db.prepare('SELECT * FROM custom_scenarios ORDER BY created_at DESC').all()
  res.json(scenarios)
})

app.post('/api/custom-scenarios', (req, res) => {
  const { title, skillDomain, difficulty, scenarioText } = req.body
  const id = randomUUID()
  db.prepare(`
    INSERT INTO custom_scenarios (id, title, skill_domain, difficulty, scenario_text)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, title, skillDomain, difficulty || 'MEDIUM', scenarioText)
  res.json({ id, ok: true })
})

app.delete('/api/custom-scenarios/:id', (req, res) => {
  db.prepare('DELETE FROM custom_scenarios WHERE id = ?').run(req.params.id)
  res.json({ ok: true })
})

const PORT = process.env.PORT || 3001
app.listen(PORT, () => console.log(`LevelUp API running on :${PORT}`))
