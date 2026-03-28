import { useLocation, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import { useEvalPoll } from '../hooks/useEvalPoll'

interface EvalResult {
  score: number
  levelDetected: string
  strengths: string[]
  gaps: string[]
  evidence: string
  mindset: 'GROWTH' | 'DEVELOPING' | 'FIXED'
  nextSuggestion: string
}

interface CoachOutput {
  bestApproach: string
  actionableSteps: string[]
  growthDirection: string
  practicePrompt: string
}

interface LocationState {
  evaluation: EvalResult
  newDomainScore: number
  skillDomain: string
  scenarioTitle: string
  timeSeconds: number
  coach?: CoachOutput
}

const MINDSET_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  GROWTH: { bg: 'bg-green-900/40 border-green-700/50', text: 'text-green-300', label: 'Growth Mindset' },
  DEVELOPING: { bg: 'bg-amber-900/40 border-amber-700/50', text: 'text-amber-300', label: 'Developing' },
  FIXED: { bg: 'bg-red-900/40 border-red-700/50', text: 'text-red-300', label: 'Fixed Mindset' },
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

function scoreColor(score: number): string {
  if (score >= 8) return 'text-green-400'
  if (score >= 5) return 'text-amber-400'
  return 'text-red-400'
}

function scoreBg(score: number): string {
  if (score >= 8) return 'bg-green-900/20 border-green-700/30'
  if (score >= 5) return 'bg-amber-900/20 border-amber-700/30'
  return 'bg-red-900/20 border-red-700/30'
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (m === 0) return `${s}s`
  return `${m}m ${s}s`
}

function tryParseJson(str: string | null): string[] {
  if (!str) return []
  try { return JSON.parse(str) } catch { return [str] }
}

function tryParseCoach(str: string | null): CoachOutput | undefined {
  if (!str) return undefined
  try { return JSON.parse(str) } catch { return undefined }
}

interface FeedbackProps {
  evaluation: EvalResult
  coach?: CoachOutput
  skillDomain: string
  scenarioTitle: string
  timeSeconds: number
  newDomainScore?: number
}

function FeedbackContent({ evaluation, coach, skillDomain, scenarioTitle, timeSeconds, newDomainScore }: FeedbackProps) {
  const navigate = useNavigate()
  const mindsetStyle = MINDSET_STYLES[evaluation.mindset] ?? MINDSET_STYLES.DEVELOPING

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
          <div className="text-gray-600 text-sm">
            {DOMAIN_LABELS[skillDomain] ?? skillDomain} — {scenarioTitle}
          </div>
        </div>

        {/* Score hero */}
        <div className={`rounded-xl p-8 border text-center ${scoreBg(evaluation.score)}`}>
          <div className={`text-7xl font-bold ${scoreColor(evaluation.score)}`}>
            {evaluation.score.toFixed(1)}
          </div>
          <div className="text-gray-400 text-lg mt-1">out of 10</div>
          <div className="mt-3 flex items-center justify-center gap-4 text-sm">
            <span className="text-gray-400">
              Level detected:{' '}
              <span className="text-white font-medium">{evaluation.levelDetected}</span>
            </span>
            {timeSeconds > 0 && (
              <span className="text-gray-600">|</span>
            )}
            {timeSeconds > 0 && (
              <span className="text-gray-400">
                Time: <span className="text-white font-medium">{formatTime(timeSeconds)}</span>
              </span>
            )}
          </div>
          {newDomainScore !== undefined && (
            <div className="mt-3 text-sm text-gray-500">
              Updated domain score:{' '}
              <span className={`font-semibold ${scoreColor(newDomainScore)}`}>
                {newDomainScore.toFixed(1)}
              </span>
            </div>
          )}
        </div>

        {/* Strengths */}
        {evaluation.strengths.length > 0 && (
          <div className="bg-gray-800 rounded-xl p-6">
            <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-4">
              Strengths
            </h3>
            <ul className="space-y-2">
              {evaluation.strengths.map((s, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="text-green-400 mt-0.5 flex-shrink-0">+</span>
                  <span className="text-gray-200 text-sm leading-relaxed">{s}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Gaps — most important */}
        {evaluation.gaps.length > 0 && (
          <div className="bg-gray-800 rounded-xl p-6 border border-red-900/30">
            <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-4">
              Gaps — What to work on
            </h3>
            <ul className="space-y-3">
              {evaluation.gaps.map((g, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="text-red-400 mt-0.5 flex-shrink-0 font-bold">-</span>
                  <span className="text-gray-200 text-sm leading-relaxed">{g}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Coach Section */}
        {coach && (
          <div className="bg-indigo-950/50 rounded-xl p-6 border border-indigo-700/40">
            <h3 className="text-sm font-semibold text-indigo-300 uppercase tracking-wide mb-5 flex items-center gap-2">
              <span>🧠</span>
              <span>Your Coach Says</span>
            </h3>

            {/* Best Approach */}
            <div className="mb-5">
              <div className="text-xs font-semibold text-indigo-400/70 uppercase tracking-wide mb-2">
                What a great answer looks like
              </div>
              <div className="bg-indigo-950/40 border border-indigo-700/30 rounded-lg p-4 text-gray-200 text-sm leading-relaxed">
                {coach.bestApproach}
              </div>
            </div>

            {/* Growth Direction */}
            <div className="mb-5">
              <div className="text-xs font-semibold text-indigo-400/70 uppercase tracking-wide mb-2">
                Single biggest unlock
              </div>
              <div className="text-indigo-100 font-semibold text-sm leading-relaxed">
                {coach.growthDirection}
              </div>
            </div>

            {/* Actionable Steps */}
            {coach.actionableSteps && coach.actionableSteps.length > 0 && (
              <div className="mb-5">
                <div className="text-xs font-semibold text-indigo-400/70 uppercase tracking-wide mb-3">
                  Actionable Steps This Week
                </div>
                <ol className="space-y-2">
                  {coach.actionableSteps.map((step, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <span className="flex-shrink-0 w-6 h-6 rounded-full bg-amber-600/30 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center justify-center mt-0.5">
                        {i + 1}
                      </span>
                      <span className="text-gray-200 text-sm leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* Practice Prompt */}
            {coach.practicePrompt && (
              <div>
                <div className="text-xs font-semibold text-indigo-400/70 uppercase tracking-wide mb-2">
                  Try next
                </div>
                <div className="border border-dashed border-indigo-600/50 rounded-lg p-4 flex items-start justify-between gap-4">
                  <p className="text-gray-300 text-sm leading-relaxed flex-1">{coach.practicePrompt}</p>
                  <button
                    onClick={() => navigate('/scenario')}
                    className="flex-shrink-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-3 py-2 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Try This Scenario →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Evidence */}
        {evaluation.evidence && (
          <div className="bg-gray-800 rounded-xl p-6">
            <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">
              Promo Doc Evidence
            </h3>
            <blockquote className="border-l-2 border-blue-600 pl-4 text-gray-300 text-sm leading-relaxed italic">
              {evaluation.evidence}
            </blockquote>
          </div>
        )}

        {/* Mindset + Next suggestion */}
        <div className="grid grid-cols-2 gap-4">
          <div className={`rounded-xl p-5 border ${mindsetStyle.bg}`}>
            <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
              Mindset Signal
            </div>
            <div className={`font-semibold ${mindsetStyle.text}`}>
              {mindsetStyle.label}
            </div>
          </div>

          {evaluation.nextSuggestion && (
            <div className="bg-gray-800 rounded-xl p-5">
              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                Next Suggestion
              </div>
              <div className="text-gray-300 text-sm leading-relaxed">
                {evaluation.nextSuggestion}
              </div>
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex gap-4 pt-2">
          <button
            onClick={() => navigate('/scenario')}
            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg transition-colors"
          >
            Next Scenario
          </button>
          <button
            onClick={() => navigate('/dashboard')}
            className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold py-3 rounded-lg transition-colors"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    </div>
  )
}

export default function FeedbackView() {
  const location = useLocation()
  const navigate = useNavigate()

  // Parse URL params (new polling mode)
  const searchParams = new URLSearchParams(location.search)
  const pollId = searchParams.get('id')
  const urlDomain = searchParams.get('domain') || ''
  const urlTitle = decodeURIComponent(searchParams.get('title') || '')
  const urlTime = parseInt(searchParams.get('time') || '0')

  // State mode (backwards compat)
  const state = location.state as LocationState | null

  // Always call the hook — pass null when not in URL mode
  const { status, elapsedSeconds, data } = useEvalPoll(pollId)

  // State mode: redirect if no data available
  useEffect(() => {
    if (!pollId && !state?.evaluation) {
      navigate('/dashboard', { replace: true })
    }
  }, [pollId, state, navigate])

  // --- URL / poll mode ---
  if (pollId) {
    if (status === 'pending') {
      return (
        <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
          <div className="max-w-md w-full mx-auto text-center px-6 space-y-6">
            {/* Animated ring */}
            <div className="relative w-24 h-24 mx-auto">
              <div className="absolute inset-0 rounded-full border-4 border-gray-700" />
              <div className="absolute inset-0 rounded-full border-4 border-t-indigo-500 animate-spin" />
              <div className="absolute inset-0 flex items-center justify-center text-2xl font-bold text-indigo-400">
                {elapsedSeconds}s
              </div>
            </div>

            <div>
              <h2 className="text-xl font-semibold text-white">Evaluation in progress</h2>
              <p className="text-gray-400 text-sm mt-2">
                Claude is analyzing your response against the {urlDomain ? urlDomain.replace(/_/g, ' ') : 'skill'} rubric
              </p>
            </div>

            {/* Progress hint */}
            <div className="bg-gray-800 rounded-xl p-4 text-left space-y-2">
              <div className={`flex items-center gap-2 text-sm ${elapsedSeconds >= 0 ? 'text-green-400' : 'text-gray-500'}`}>
                <span>✓</span> Response submitted
              </div>
              <div className={`flex items-center gap-2 text-sm ${elapsedSeconds >= 3 ? 'text-indigo-400' : 'text-gray-600'}`}>
                <span>{elapsedSeconds >= 3 ? '◉' : '○'}</span> Running evaluator agent
              </div>
              <div className={`flex items-center gap-2 text-sm ${elapsedSeconds >= 20 ? 'text-indigo-400' : 'text-gray-600'}`}>
                <span>{elapsedSeconds >= 20 ? '◉' : '○'}</span> Running coaching agent
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <span>○</span> Results ready
              </div>
            </div>

            <p className="text-gray-600 text-xs">Typically 30–45s · You can navigate away — results are saved</p>

            <button onClick={() => navigate('/dashboard')} className="text-gray-500 hover:text-gray-300 text-sm underline">
              Go to dashboard (results will be in History)
            </button>
          </div>
        </div>
      )
    }

    if (status === 'error') {
      return (
        <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
          <div className="max-w-md w-full mx-auto text-center px-6 space-y-4">
            <div className="text-red-400 text-5xl">⚠</div>
            <h2 className="text-xl font-semibold text-white">Evaluation failed</h2>
            <p className="text-gray-400 text-sm">Something went wrong during evaluation. Check History to retry.</p>
            <div className="flex gap-3 justify-center">
              <button onClick={() => navigate('/history')} className="bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold px-5 py-2.5 rounded-lg text-sm transition-colors">
                View History
              </button>
              <button onClick={() => navigate('/dashboard')} className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2.5 rounded-lg text-sm transition-colors">
                Dashboard
              </button>
            </div>
          </div>
        </div>
      )
    }

    if (status === 'ready' && data) {
      const evaluation: EvalResult = {
        score: data.ai_score,
        levelDetected: data.ai_level_detected || '',
        strengths: tryParseJson(data.ai_strengths),
        gaps: tryParseJson(data.ai_gaps),
        evidence: data.ai_evidence || '',
        mindset: (data.ai_mindset as EvalResult['mindset']) || 'DEVELOPING',
        nextSuggestion: '',
      }
      const coach = tryParseCoach(data.ai_coach)
      return (
        <FeedbackContent
          evaluation={evaluation}
          coach={coach}
          skillDomain={urlDomain}
          scenarioTitle={urlTitle}
          timeSeconds={urlTime}
        />
      )
    }

    // Still loading initial state
    return null
  }

  // --- State mode (backwards compat) ---
  if (!state?.evaluation) return null

  const { evaluation, newDomainScore, skillDomain, scenarioTitle, timeSeconds, coach } = state

  return (
    <FeedbackContent
      evaluation={evaluation}
      coach={coach}
      skillDomain={skillDomain}
      scenarioTitle={scenarioTitle}
      timeSeconds={timeSeconds}
      newDomainScore={newDomainScore}
    />
  )
}
