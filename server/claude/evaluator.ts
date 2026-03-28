import Anthropic from '@anthropic-ai/sdk'
import { spawnSync } from 'child_process'

export interface EvalInput {
  scenarioText: string
  responseText: string
  skillDomain: string
  targetLevel: string
  currentLevel: string
  apiKey?: string
  adapter?: string
}

export interface CoachOutput {
  bestApproach: string
  actionableSteps: string[]
  growthDirection: string
  practicePrompt: string
}

export interface EvalOutput {
  score: number
  levelDetected: string
  strengths: string[]
  gaps: string[]
  evidence: string
  mindset: 'GROWTH' | 'DEVELOPING' | 'FIXED'
  nextSuggestion: string
  coach?: CoachOutput
}

const DOMAIN_EXPECTATIONS: Record<string, Record<string, string>> = {
  CROSS_TEAM_INFLUENCE: {
    SDE2: 'Flags issues to own team, defers to senior engineers, escalates to own manager',
    SDE3: 'Drives resolution directly across teams, builds technical case, owns outcome without manager escalation',
    LEAD: 'Sets cross-team norms, builds alignment mechanisms proactively',
    EM: 'Represents team interests in org-level decisions, builds org-wide relationships, influences roadmap across multiple teams without authority'
  },
  AMBIGUITY_NAVIGATION: {
    SDE2: 'Asks for clarification, waits for specs, needs defined tasks',
    SDE3: 'Defines scope themselves, makes decisions with partial info, communicates assumptions',
    LEAD: 'Creates clarity for others, turns ambiguous problems into structured plans for the team',
    EM: 'Operates in strategic ambiguity — sets direction for the team when org goals are unclear, shields team from noise while keeping them aligned'
  },
  STAKEHOLDER_ALIGNMENT: {
    SDE2: 'Communicates within team, keeps PM updated on status',
    SDE3: 'Proactively manages stakeholder expectations, surfaces trade-offs before they become problems',
    LEAD: 'Drives alignment across multiple stakeholder groups simultaneously',
    EM: 'Owns the narrative with senior leadership, negotiates priorities across PMs/EMs/execs, manages up and laterally with equal fluency'
  },
  TECHNICAL_DEPTH: {
    SDE2: 'Implements features correctly, follows existing patterns',
    SDE3: 'Designs solutions for new problems, evaluates trade-offs, owns architecture for a service',
    LEAD: 'Sets technical direction for a team, identifies systemic issues',
    EM: 'Maintains sufficient depth to evaluate technical risk and engineer credibility, delegates decisions confidently while holding teams accountable for quality'
  },
  SYSTEM_DESIGN: {
    SDE2: 'Can explain existing system design, contributes to design reviews',
    SDE3: 'Designs scalable systems independently, considers failure modes and operational concerns',
    LEAD: 'Architects systems across teams, defines technical strategy',
    EM: 'Shapes multi-year technical investments, evaluates build-vs-buy decisions, ensures system choices align with org-level goals and hiring plans'
  },
  MENTORING: {
    SDE2: 'Helps peers when asked, pair programs occasionally',
    SDE3: 'Actively develops junior engineers, gives structured feedback, accelerates team growth',
    LEAD: 'Builds a mentoring culture, grows SDE3-level engineers',
    EM: 'Owns career development for every direct report, identifies promotion-ready engineers, creates structured growth plans and holds calibration conversations'
  },
  CODE_REVIEW_LEADERSHIP: {
    SDE2: 'Reviews code for correctness, catches bugs',
    SDE3: 'Reviews for architecture, maintainability, and team standards — raises the bar',
    LEAD: 'Defines code review standards for the team',
    EM: 'Delegates code quality ownership to leads, creates accountability structures, measures eng quality via metrics rather than individual PRs'
  },
  FAILURE_OWNERSHIP: {
    SDE2: 'Reports bugs, fixes issues assigned to them',
    SDE3: 'Owns incidents end-to-end, drives postmortems, implements systemic fixes',
    LEAD: 'Creates failure prevention culture, blameless postmortem processes',
    EM: 'Takes organisational accountability for team failures, communicates to leadership, redesigns processes and team structure to prevent recurrence'
  }
}

function buildPrompt(input: EvalInput): string {
  const domainExpectations = DOMAIN_EXPECTATIONS[input.skillDomain] || {}
  return `You are a calibrated promotion committee evaluator for software engineering roles.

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
}

function parseOutput(raw: string, fallbackLevel: string): EvalOutput {
  // Try 1: direct parse after stripping markdown fences
  const stripped = raw.replace(/```json|```/g, '').trim()
  try {
    return JSON.parse(stripped) as EvalOutput
  } catch { /* continue */ }

  // Try 2: extract first {...} block from the response
  const match = stripped.match(/\{[\s\S]*\}/)
  if (match) {
    try {
      return JSON.parse(match[0]) as EvalOutput
    } catch { /* continue */ }
  }

  console.error('[evaluator] Failed to parse Claude output. Raw:\n', raw.slice(0, 500))
  return {
    score: 5.0,
    levelDetected: fallbackLevel,
    strengths: ['Response received'],
    gaps: ['Could not parse AI evaluation — check server logs'],
    evidence: '',
    mindset: 'DEVELOPING',
    nextSuggestion: 'Continue with similar scenarios'
  }
}

async function evalViaAPI(prompt: string, apiKey: string): Promise<string> {
  const client = new Anthropic({ apiKey })
  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 800,
    messages: [{ role: 'user', content: prompt }]
  })
  return message.content.filter(b => b.type === 'text').map(b => b.text).join('')
}

function evalViaCLI(prompt: string): string {
  // --output-format json returns a single JSON object: { "result": "<text>", ... }
  const result = spawnSync(
    'claude',
    ['--print', '--output-format', 'json', '--max-turns', '1'],
    {
      input: prompt,
      encoding: 'utf8',
      timeout: 120_000,
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', TERM: 'dumb' },
    }
  )

  if (result.error) throw new Error(`claude CLI not found: ${result.error.message}. Install via: npm install -g @anthropic-ai/claude-code`)
  if (result.status !== 0) throw new Error(`claude CLI failed (exit ${result.status}): ${result.stderr?.slice(0, 300) || 'unknown error'}`)

  // Parse the outer JSON wrapper and extract the actual text result
  try {
    const wrapper = JSON.parse(result.stdout.trim())
    if (wrapper.result) {
      console.log('[evaluator] CLI result (first 300 chars):', wrapper.result.slice(0, 300))
      return wrapper.result
    }
  } catch { /* fallback below */ }

  // Fallback: strip ANSI and return raw stdout
  const clean = result.stdout.replace(/\x1B\[[0-9;]*[mGKHF]/g, '').trim()
  console.log('[evaluator] CLI raw fallback (first 300 chars):', clean.slice(0, 300))
  return clean
}

function buildCoachPrompt(input: EvalInput, evalResult: EvalOutput): string {
  return `You are a senior engineering coach helping an engineer grow from ${input.currentLevel} to ${input.targetLevel}.

SKILL DOMAIN: ${input.skillDomain}
SCENARIO: ${input.scenarioText}
ENGINEER'S RESPONSE: ${input.responseText}

EVALUATION SUMMARY:
- Score: ${evalResult.score}/10
- Level detected: ${evalResult.levelDetected}
- Key gaps: ${evalResult.gaps.join('; ')}
- Mindset: ${evalResult.mindset}

Your job is to be their personal coach — not just evaluate but GROW them.

Respond ONLY in this JSON format:
{
  "bestApproach": "Here is what an ideal ${input.targetLevel} response looks like: [2-3 concrete sentences showing the best answer to this specific scenario]",
  "actionableSteps": [
    "This week: [specific concrete action related to the gap]",
    "This week: [another specific action]",
    "This week: [third action]"
  ],
  "growthDirection": "The single most important pattern you need to develop is [specific behavior pattern with why it matters for ${input.targetLevel}]",
  "practicePrompt": "To push this skill further, try answering: [a harder follow-up scenario in 1-2 sentences]"
}`
}

function parseCoachOutput(raw: string): CoachOutput {
  const stripped = raw.replace(/```json|```/g, '').trim()
  try {
    return JSON.parse(stripped) as CoachOutput
  } catch { /* continue */ }

  const match = stripped.match(/\{[\s\S]*\}/)
  if (match) {
    try {
      return JSON.parse(match[0]) as CoachOutput
    } catch { /* continue */ }
  }

  console.error('[evaluator] Failed to parse coach output. Raw:\n', raw.slice(0, 500))
  return {
    bestApproach: 'Could not generate coaching at this time.',
    actionableSteps: ['Review the gaps above and identify one behavior to change'],
    growthDirection: 'Focus on the primary gap identified in the evaluation',
    practicePrompt: 'Try the same scenario again with more specific examples from your work'
  }
}

export async function coachResponse(input: EvalInput, evalResult: EvalOutput): Promise<CoachOutput> {
  const prompt = buildCoachPrompt(input, evalResult)
  const adapter = input.adapter || 'claude-api'

  let raw: string

  if (adapter === 'claude-code') {
    raw = evalViaCLI(prompt)
  } else {
    const apiKey = input.apiKey || process.env.ANTHROPIC_API_KEY
    if (!apiKey) {
      throw new Error(
        'No API key configured. Go to Settings → Claude API and save your Anthropic API key.'
      )
    }
    raw = await evalViaAPI(prompt, apiKey)
  }

  return parseCoachOutput(raw)
}

export async function evaluateResponse(input: EvalInput): Promise<EvalOutput> {
  const prompt = buildPrompt(input)
  const adapter = input.adapter || 'claude-api'

  let raw: string

  if (adapter === 'claude-code') {
    raw = evalViaCLI(prompt)
  } else {
    const apiKey = input.apiKey || process.env.ANTHROPIC_API_KEY
    if (!apiKey) {
      throw new Error(
        'No API key configured. Go to Settings → Claude API and save your Anthropic API key.'
      )
    }
    raw = await evalViaAPI(prompt, apiKey)
  }

  return parseOutput(raw, input.currentLevel)
}
