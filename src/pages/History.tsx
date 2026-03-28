import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import EvalNudge from '../components/EvalNudge'

interface CoachOutput {
  bestApproach: string
  actionableSteps: string[]
  growthDirection: string
  practicePrompt: string
}

interface HistoryEntry {
  id: string
  session_number: number
  scenario_id: string
  skill_domain: string
  difficulty: string
  scenario_text: string
  response_text: string
  ai_score: number | null
  ai_level_detected: string | null
  ai_strengths: string | null
  ai_gaps: string | null
  ai_evidence: string | null
  ai_mindset: string | null
  ai_coach: string | null
  time_seconds: number | null
  created_at: number
  session_date: number
}

// Map from entry.id -> pending responseId returned by re-evaluate
interface PendingInfo {
  responseId: string
  startedAt: number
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

const MINDSET_COLORS: Record<string, string> = {
  GROWTH: 'text-green-400',
  DEVELOPING: 'text-amber-400',
  FIXED: 'text-red-400',
}

function scoreColor(score: number) {
  if (score >= 8) return 'text-green-400'
  if (score >= 5) return 'text-amber-400'
  return 'text-red-400'
}

function formatDate(unixSec: number) {
  return new Date(unixSec * 1000).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  })
}

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (m === 0) return `${s}s`
  return `${m}m ${s}s`
}

function parseJson(str: string | null): string[] {
  if (!str) return []
  try { return JSON.parse(str) } catch { return [str] }
}

function parseCoach(str: string | null): CoachOutput | null {
  if (!str) return null
  try { return JSON.parse(str) as CoachOutput } catch { return null }
}

function hasEvalFailed(entry: HistoryEntry): boolean {
  if (entry.ai_score === null) return true
  const gaps = parseJson(entry.ai_gaps)
  if (gaps.some(g => g.includes('Could not parse'))) return true
  return false
}

export default function History() {
  const navigate = useNavigate()
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)

  // Map from entry.id -> PendingInfo (responseId from re-evaluate)
  const [pendingMap, setPendingMap] = useState<Map<string, PendingInfo>>(new Map())
  // "Done" flash: set of entry IDs that just finished
  const [doneFlash, setDoneFlash] = useState<Set<string>>(new Set())
  // The last pending responseId for EvalNudge (show one at a time)
  const [nudgeInfo, setNudgeInfo] = useState<{ responseId: string; label: string } | null>(null)

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    fetch('/api/history')
      .then(r => r.json())
      .then(setEntries)
      .finally(() => setLoading(false))
  }, [])

  // Poll all pending entries every 3 seconds
  useEffect(() => {
    if (pendingMap.size === 0) {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current)
        pollIntervalRef.current = null
      }
      return
    }

    if (pollIntervalRef.current) return // already polling

    pollIntervalRef.current = setInterval(async () => {
      const currentMap = pendingMap
      if (currentMap.size === 0) return

      const resolvedEntryIds: string[] = []

      await Promise.all(
        Array.from(currentMap.entries()).map(async ([entryId, info]) => {
          try {
            const res = await fetch(`/api/responses/${info.responseId}`)
            if (!res.ok) return
            const row = await res.json()
            if (row.ai_score !== null && row.ai_score !== undefined && !row.eval_error) {
              // Update the entry in state
              setEntries(prev => prev.map(e => e.id === entryId ? {
                ...e,
                ai_score: row.ai_score,
                ai_level_detected: row.ai_level_detected,
                ai_strengths: row.ai_strengths,
                ai_gaps: row.ai_gaps,
                ai_evidence: row.ai_evidence,
                ai_mindset: row.ai_mindset,
                ai_coach: row.ai_coach ?? e.ai_coach,
              } : e))
              resolvedEntryIds.push(entryId)

              // Show done flash for 4 seconds
              setDoneFlash(prev => new Set([...prev, entryId]))
              setTimeout(() => {
                setDoneFlash(prev => {
                  const next = new Set(prev)
                  next.delete(entryId)
                  return next
                })
              }, 4000)
            } else if (row.eval_error) {
              resolvedEntryIds.push(entryId)
            }
          } catch {
            // network error — keep polling
          }
        })
      )

      if (resolvedEntryIds.length > 0) {
        setPendingMap(prev => {
          const next = new Map(prev)
          resolvedEntryIds.forEach(id => next.delete(id))
          return next
        })
      }
    }, 3000)

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current)
        pollIntervalRef.current = null
      }
    }
  }, [pendingMap])

  async function reEvaluate(entryId: string) {
    // Mark entry score as null locally (show pending state)
    setEntries(prev => prev.map(e => e.id === entryId ? { ...e, ai_score: null } : e))
    setExpanded(entryId)

    try {
      const res = await fetch(`/api/re-evaluate/${entryId}`, { method: 'POST' })
      const data = await res.json()
      const responseId: string = data.responseId ?? entryId

      setPendingMap(prev => new Map(prev).set(entryId, { responseId, startedAt: Date.now() }))
      setNudgeInfo({ responseId, label: `Re-evaluation (${DOMAIN_LABELS[entries.find(e => e.id === entryId)?.skill_domain ?? ''] ?? entryId.slice(0, 8)})` })
    } catch {
      // On error, restore score from original entry — just refetch
      fetch('/api/history')
        .then(r => r.json())
        .then(setEntries)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-gray-400">Loading history...</div>
      </div>
    )
  }

  // Pick the first nudge from the pending map if nudgeInfo is gone
  const activeNudgeResponseId = nudgeInfo?.responseId ?? null

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <div className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <button
          onClick={() => navigate('/dashboard')}
          className="text-gray-400 hover:text-white text-sm"
        >
          ← Back to Dashboard
        </button>
        <span className="text-gray-500 text-sm">{entries.length} response{entries.length !== 1 ? 's' : ''}</span>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-10">
        <h1 className="text-2xl font-bold mb-1">Session History</h1>
        <p className="text-gray-400 text-sm mb-8">All your completed scenario responses.</p>

        {entries.length === 0 ? (
          <div className="bg-gray-800 rounded-xl p-12 text-center">
            <div className="text-gray-500 text-lg mb-2">No sessions yet</div>
            <p className="text-gray-600 text-sm mb-6">Complete your first scenario to see history here.</p>
            <button
              onClick={() => navigate('/scenario')}
              className="bg-blue-600 hover:bg-blue-700 px-6 py-2.5 rounded-lg text-sm font-semibold"
            >
              Start First Session
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {entries.map(entry => {
              const isOpen = expanded === entry.id
              const strengths = parseJson(entry.ai_strengths)
              const gaps = parseJson(entry.ai_gaps)
              const score = entry.ai_score
              const coach = parseCoach(entry.ai_coach)
              const evalFailed = hasEvalFailed(entry)
              const isPending = pendingMap.has(entry.id)
              const isDoneFlash = doneFlash.has(entry.id)

              return (
                <div key={entry.id} className="bg-gray-800 rounded-xl overflow-hidden">
                  {/* Row header */}
                  <button
                    onClick={() => setExpanded(isOpen ? null : entry.id)}
                    className="w-full px-5 py-4 flex items-center gap-4 hover:bg-gray-750 text-left transition-colors"
                  >
                    {/* Score badge */}
                    <div className="w-12 flex-shrink-0 flex items-center justify-center">
                      {isPending ? (
                        <div className="w-5 h-5 border-2 border-indigo-500/40 border-t-indigo-400 rounded-full animate-spin" />
                      ) : isDoneFlash ? (
                        <span className="text-green-400 text-lg font-bold">✓</span>
                      ) : (
                        <span className={`text-2xl font-bold ${score !== null ? scoreColor(score) : 'text-gray-500'}`}>
                          {score !== null ? score.toFixed(1) : '—'}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-white font-medium text-sm">
                          {DOMAIN_LABELS[entry.skill_domain] ?? entry.skill_domain}
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${
                          entry.difficulty === 'HARD' ? 'bg-red-900/50 text-red-300' :
                          entry.difficulty === 'MEDIUM' ? 'bg-amber-900/50 text-amber-300' :
                          'bg-green-900/50 text-green-300'
                        }`}>
                          {entry.difficulty}
                        </span>
                        {entry.ai_level_detected && !isPending && (
                          <span className="text-xs text-gray-500">
                            detected: {entry.ai_level_detected}
                          </span>
                        )}
                        {isPending && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-900/40 text-indigo-400 animate-pulse">
                            Evaluating...
                          </span>
                        )}
                        {isDoneFlash && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-green-900/40 text-green-400">
                            Done
                          </span>
                        )}
                        {!isPending && !isDoneFlash && evalFailed && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-amber-900/40 text-amber-400">
                            eval failed
                          </span>
                        )}
                      </div>
                      <div className="text-gray-500 text-xs mt-0.5">
                        Session #{entry.session_number} · {formatDate(entry.created_at)}
                        {entry.time_seconds ? ` · ${formatTime(entry.time_seconds)}` : ''}
                      </div>
                    </div>

                    {/* Mindset + chevron */}
                    <div className="flex items-center gap-3 flex-shrink-0">
                      {entry.ai_mindset && !isPending && (
                        <span className={`text-xs font-medium ${MINDSET_COLORS[entry.ai_mindset] ?? 'text-gray-400'}`}>
                          {entry.ai_mindset}
                        </span>
                      )}
                      <span className="text-gray-600 text-xs">{isOpen ? '▲' : '▼'}</span>
                    </div>
                  </button>

                  {/* Expanded detail */}
                  {isOpen && (
                    <div className="border-t border-gray-700 px-5 py-5 space-y-5">

                      {/* Inline pending banner (replaces full overlay) */}
                      {isPending && (
                        <div className="flex items-center gap-3 bg-amber-900/20 border border-amber-700/40 rounded-lg px-4 py-3">
                          <div className="w-4 h-4 border-2 border-amber-400/40 border-t-amber-400 rounded-full animate-spin flex-shrink-0" />
                          <span className="text-amber-300 text-sm">Evaluation running in background...</span>
                        </div>
                      )}

                      {/* Header row: failed banner + re-evaluate button */}
                      <div className="flex items-center justify-between gap-4">
                        {!isPending && evalFailed ? (
                          <div className="flex items-center gap-2 text-amber-400 text-sm">
                            <span className="text-base">⚠</span>
                            <span>Evaluation failed — re-run to get your score and coaching.</span>
                          </div>
                        ) : (
                          <div />
                        )}
                        <button
                          onClick={(e) => { e.stopPropagation(); reEvaluate(entry.id) }}
                          disabled={isPending}
                          className="flex-shrink-0 flex items-center gap-2 text-xs px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          <span>↻</span>
                          Re-evaluate
                        </button>
                      </div>

                      {/* Scenario */}
                      <div>
                        <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Scenario</div>
                        <p className="text-gray-300 text-sm leading-relaxed line-clamp-4">{entry.scenario_text}</p>
                      </div>

                      {/* Response */}
                      <div>
                        <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Your Response</div>
                        <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap line-clamp-6">{entry.response_text}</p>
                      </div>

                      {!isPending && (
                        <>
                          <div className="grid grid-cols-2 gap-4">
                            {/* Strengths */}
                            {strengths.length > 0 && (
                              <div>
                                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Strengths</div>
                                <ul className="space-y-1.5">
                                  {strengths.map((s, i) => (
                                    <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
                                      <span className="text-green-400 flex-shrink-0">+</span>{s}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {/* Gaps */}
                            {gaps.length > 0 && (
                              <div>
                                <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Gaps</div>
                                <ul className="space-y-1.5">
                                  {gaps.map((g, i) => (
                                    <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
                                      <span className="text-red-400 flex-shrink-0 font-bold">−</span>{g}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>

                          {/* Evidence */}
                          {entry.ai_evidence && (
                            <div>
                              <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Promo Doc Evidence</div>
                              <blockquote className="border-l-2 border-blue-600 pl-3 text-gray-300 text-sm italic leading-relaxed">
                                {entry.ai_evidence}
                              </blockquote>
                            </div>
                          )}

                          {/* Coach section (compact) */}
                          {coach && (
                            <div className="bg-indigo-950/40 border border-indigo-700/30 rounded-lg p-4 space-y-3">
                              <div className="text-xs font-semibold text-indigo-400 uppercase tracking-wide">
                                🧠 Coach Insights
                              </div>

                              {/* Growth Direction */}
                              <div>
                                <div className="text-xs text-indigo-400/60 mb-1">Growth Direction</div>
                                <div className="text-indigo-200 text-sm font-semibold leading-relaxed">
                                  {coach.growthDirection}
                                </div>
                              </div>

                              {/* This Week */}
                              {coach.actionableSteps && coach.actionableSteps.length > 0 && (
                                <div>
                                  <div className="text-xs text-indigo-400/60 mb-2">This Week</div>
                                  <ol className="space-y-1.5">
                                    {coach.actionableSteps.map((step, i) => (
                                      <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
                                        <span className="flex-shrink-0 w-5 h-5 rounded-full bg-amber-600/30 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center justify-center mt-0.5">
                                          {i + 1}
                                        </span>
                                        {step}
                                      </li>
                                    ))}
                                  </ol>
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* EvalNudge — shows for the most recently triggered re-evaluation */}
      {activeNudgeResponseId && (
        <EvalNudge
          responseId={activeNudgeResponseId}
          label={nudgeInfo?.label ?? 'Re-evaluation'}
          onDismiss={() => setNudgeInfo(null)}
        />
      )}
    </div>
  )
}
