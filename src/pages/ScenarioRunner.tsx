import { useEffect, useRef, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { getNextScenario, SCENARIOS, type Scenario } from '../data/scenarios'

const DIFFICULTY_COLORS: Record<string, string> = {
  EASY: 'bg-green-800/60 text-green-300',
  MEDIUM: 'bg-amber-800/60 text-amber-300',
  HARD: 'bg-red-800/60 text-red-300',
}

const DOMAIN_LABELS: Record<string, string> = {
  CROSS_TEAM_INFLUENCE: 'Cross-Team Influence',
  AMBIGUITY_NAVIGATION: 'Ambiguity Navigation',
  STAKEHOLDER_ALIGNMENT: 'Stakeholder Alignment',
  TECHNICAL_DEPTH: 'Technical Depth',
  SYSTEM_DESIGN: 'System Design',
  MENTORING: 'Mentoring',
  CODE_REVIEW_LEADERSHIP: 'Code Review Leadership',
  FAILURE_OWNERSHIP: 'Failure Ownership',
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function ScenarioRunner() {
  const navigate = useNavigate()
  const location = useLocation()
  const [scenario, setScenario] = useState<Scenario | null>(null)
  const [response, setResponse] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const searchParams = new URLSearchParams(location.search)
  const customId = searchParams.get('customId')

  // Load scenario — either custom (by id) or next from gap scores
  useEffect(() => {
    if (customId) {
      // Load custom scenario from API
      fetch('/api/custom-scenarios')
        .then(r => r.json())
        .then((list: any[]) => {
          const found = list.find((s: any) => s.id === customId)
          if (found) {
            setScenario({
              id: found.id,
              skillDomain: found.skill_domain,
              difficulty: found.difficulty,
              title: found.title,
              scenario: found.scenario_text,
            })
          } else {
            setScenario(SCENARIOS[0])
          }
        })
        .catch(() => setScenario(SCENARIOS[0]))
        .finally(() => setLoading(false))
    } else {
      // Load next built-in scenario based on gap scores
      Promise.all([
        fetch('/api/gaps').then(r => r.json()),
        fetch('/api/history').then(r => r.json()),
      ])
        .then(([gaps, history]) => {
          const completedIds: string[] = history.map((h: any) => h.scenario_id)
          const next = getNextScenario(gaps, completedIds)
          setScenario(next)
        })
        .catch(() => {
          // fallback to first scenario
          setScenario(SCENARIOS[0])
        })
        .finally(() => setLoading(false))
    }
  }, [customId])

  // Start timer once scenario loads
  useEffect(() => {
    if (!scenario) return
    setElapsed(0)
    timerRef.current = setInterval(() => setElapsed(prev => prev + 1), 1000)
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [scenario])

  const handleSubmit = async () => {
    if (!scenario || response.trim().length < 50) return
    setSubmitting(true)
    setError(null)
    if (timerRef.current) clearInterval(timerRef.current)

    try {
      const res = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioId: scenario.id,
          scenarioText: scenario.scenario,
          responseText: response.trim(),
          skillDomain: scenario.skillDomain,
          difficulty: scenario.difficulty,
        }),
      })
      if (!res.ok) {
        const body = await res.json()
        throw new Error(body.error || 'Submit failed')
      }
      const { responseId } = await res.json()
      // Navigate immediately — FeedbackView polls for results
      navigate(`/feedback?id=${responseId}&domain=${scenario.skillDomain}&title=${encodeURIComponent(scenario.title)}&time=${elapsed}`)
    } catch (err: any) {
      setError(err.message || 'Something went wrong')
      setSubmitting(false)
      timerRef.current = setInterval(() => setElapsed(prev => prev + 1), 1000)
    }
  }

  const canSubmit = response.trim().length >= 50 && !submitting

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-gray-400 text-lg">Loading scenario...</div>
      </div>
    )
  }

  if (!scenario) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-gray-400">No scenarios available.</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white px-6 py-10">
      <div className="max-w-3xl mx-auto space-y-6">

        {/* Top bar */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/dashboard')}
            className="text-gray-500 hover:text-gray-300 text-sm transition-colors"
          >
            Back to Dashboard
          </button>
          <div className="font-mono text-gray-400 text-sm bg-gray-800 px-3 py-1.5 rounded-lg">
            {formatTime(elapsed)}
          </div>
        </div>

        {/* Scenario card */}
        <div className="bg-gray-800 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-xl font-semibold text-white">{scenario.title}</h2>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="text-xs font-medium bg-blue-900/50 text-blue-300 px-2.5 py-1 rounded-full">
                {DOMAIN_LABELS[scenario.skillDomain] ?? scenario.skillDomain}
              </span>
              <span
                className={`text-xs font-medium px-2.5 py-1 rounded-full ${
                  DIFFICULTY_COLORS[scenario.difficulty] ?? 'bg-gray-700 text-gray-300'
                }`}
              >
                {scenario.difficulty}
              </span>
            </div>
          </div>

          <div className="text-gray-300 leading-relaxed whitespace-pre-wrap border-t border-gray-700 pt-4">
            {scenario.scenario}
          </div>
        </div>

        {/* Response area */}
        <div className="bg-gray-800 rounded-xl p-6 space-y-3">
          <label className="block text-sm font-medium text-gray-400">
            Your Response
          </label>
          <textarea
            value={response}
            onChange={e => setResponse(e.target.value)}
            disabled={submitting}
            rows={10}
            placeholder="Walk me through exactly how you'd handle this situation — what you do, what you say, and in what order. Be specific."
            className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 resize-none disabled:opacity-60"
          />

          <div className="flex items-center justify-between">
            <div className="text-xs text-gray-500">
              {response.trim().length < 50 ? (
                <span className="text-amber-500">
                  {50 - response.trim().length} more characters to enable submit
                </span>
              ) : (
                <span className="text-green-500">{response.trim().length} characters</span>
              )}
            </div>

            {error && (
              <div className="text-red-400 text-sm">{error}</div>
            )}

            <button
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold px-6 py-2.5 rounded-lg transition-colors"
            >
              {submitting ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Submitting...
                </>
              ) : (
                'Submit for Evaluation'
              )}
            </button>
          </div>
        </div>

        {/* Hint */}
        <p className="text-center text-gray-600 text-xs">
          Tip: Think out loud. Mention who you'd talk to, what you'd say, and why.
          The AI evaluates behavioral specificity, not just general ideas.
        </p>
      </div>
    </div>
  )
}
