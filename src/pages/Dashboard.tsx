import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'

interface GapScore {
  skill_domain: string
  score: number
  status: string
  is_gating: number
  response_count: number
}

interface Stats {
  totalResponses: number
  totalSessions: number
  avgScore: number | null
  gatingClosed: number
  gatingTotal: number
}

const DOMAIN_LABELS: Record<string, string> = {
  CROSS_TEAM_INFLUENCE: 'Cross-Team',
  AMBIGUITY_NAVIGATION: 'Ambiguity',
  STAKEHOLDER_ALIGNMENT: 'Stakeholders',
  TECHNICAL_DEPTH: 'Tech Depth',
  SYSTEM_DESIGN: 'Sys Design',
  MENTORING: 'Mentoring',
  CODE_REVIEW_LEADERSHIP: 'Code Review',
  FAILURE_OWNERSHIP: 'Ownership',
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [gaps, setGaps] = useState<GapScore[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      fetch('/api/gaps').then(r => r.json()),
      fetch('/api/stats').then(r => r.json()),
    ])
      .then(([g, s]) => {
        setGaps(g)
        setStats(s)
      })
      .finally(() => setLoading(false))
  }, [])

  const radarData = gaps.map(g => ({
    domain: DOMAIN_LABELS[g.skill_domain] ?? g.skill_domain,
    score: parseFloat(g.score.toFixed(1)),
    fullMark: 10,
  }))

  const topGatingGap = gaps
    .filter(g => g.is_gating === 1 && g.status === 'OPEN')
    .sort((a, b) => a.score - b.score)[0]

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-gray-400 text-lg">Loading dashboard...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white px-6 py-10">
      <div className="max-w-5xl mx-auto space-y-8">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">LevelUp Dashboard</h1>
            <p className="text-gray-400 text-sm mt-1">Your promotion gap tracker</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/history')}
              title="Session History"
              className="px-3 py-2 rounded-lg border border-gray-700 text-gray-400 hover:text-white hover:border-gray-500 transition-colors text-sm"
            >
              History
            </button>
            <button
              onClick={() => navigate('/settings')}
              title="Settings"
              className="p-2.5 rounded-lg border border-gray-700 text-gray-400 hover:text-white hover:border-gray-500 transition-colors"
            >
              ⚙
            </button>
            <button
              onClick={() => navigate('/scenario')}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3 rounded-lg transition-colors"
            >
              Start Session
            </button>
          </div>
        </div>

        {/* Stats cards */}
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-gray-800 rounded-xl p-6">
            <div className="text-3xl font-bold text-white">{stats?.totalSessions ?? 0}</div>
            <div className="text-gray-400 text-sm mt-1">Sessions Completed</div>
          </div>
          <div className="bg-gray-800 rounded-xl p-6">
            <div className="text-3xl font-bold text-white">
              {stats?.avgScore != null ? stats.avgScore.toFixed(1) : '—'}
            </div>
            <div className="text-gray-400 text-sm mt-1">Avg Score / 10</div>
          </div>
          <div className="bg-gray-800 rounded-xl p-6">
            <div className="text-3xl font-bold text-white">
              {stats?.gatingClosed ?? 0}
              <span className="text-gray-500 text-xl font-normal"> / {stats?.gatingTotal ?? 0}</span>
            </div>
            <div className="text-gray-400 text-sm mt-1">Gating Gaps Closed</div>
          </div>
        </div>

        {/* Top gating gap alert */}
        {topGatingGap && (
          <div className="bg-amber-900/30 border border-amber-700/50 rounded-xl p-5 flex items-start gap-4">
            <div className="text-amber-400 text-2xl mt-0.5">!</div>
            <div>
              <div className="text-amber-300 font-semibold text-sm uppercase tracking-wide mb-1">
                Top Gating Gap
              </div>
              <div className="text-white font-medium">
                {DOMAIN_LABELS[topGatingGap.skill_domain] ?? topGatingGap.skill_domain}
              </div>
              <div className="text-gray-400 text-sm mt-0.5">
                Current score: {topGatingGap.score.toFixed(1)} / 10 — This is blocking your promotion.{' '}
                {topGatingGap.response_count === 0
                  ? 'No responses yet.'
                  : `${topGatingGap.response_count} response${topGatingGap.response_count > 1 ? 's' : ''} so far.`}
              </div>
            </div>
          </div>
        )}

        {/* Radar chart + gap table */}
        <div className="grid grid-cols-2 gap-6">
          <div className="bg-gray-800 rounded-xl p-6">
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-4">
              Skill Radar
            </h2>
            {radarData.length > 0 ? (
              <ResponsiveContainer width="100%" height={320}>
                <RadarChart data={radarData} margin={{ top: 10, right: 20, bottom: 10, left: 20 }}>
                  <PolarGrid stroke="#374151" />
                  <PolarAngleAxis
                    dataKey="domain"
                    tick={{ fill: '#9CA3AF', fontSize: 11 }}
                  />
                  <Radar
                    name="Score"
                    dataKey="score"
                    stroke="#3B82F6"
                    fill="#3B82F6"
                    fillOpacity={0.25}
                    strokeWidth={2}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: 8 }}
                    labelStyle={{ color: '#F3F4F6' }}
                    itemStyle={{ color: '#60A5FA' }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-64 flex items-center justify-center text-gray-600">
                No data yet
              </div>
            )}
          </div>

          {/* Gap scores list */}
          <div className="bg-gray-800 rounded-xl p-6">
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-4">
              Gap Scores
            </h2>
            <div className="space-y-3">
              {gaps
                .slice()
                .sort((a, b) => a.score - b.score)
                .map(g => (
                  <div key={g.skill_domain} className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-200 truncate">
                          {DOMAIN_LABELS[g.skill_domain] ?? g.skill_domain}
                        </span>
                        {g.is_gating === 1 && (
                          <span className="text-xs bg-amber-800/60 text-amber-300 px-1.5 py-0.5 rounded font-medium">
                            GATING
                          </span>
                        )}
                        {g.status === 'CLOSED' && (
                          <span className="text-xs bg-green-800/60 text-green-300 px-1.5 py-0.5 rounded font-medium">
                            CLOSED
                          </span>
                        )}
                      </div>
                      <div className="mt-1 h-1.5 bg-gray-700 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            g.score >= 8
                              ? 'bg-green-500'
                              : g.score >= 5
                              ? 'bg-blue-500'
                              : 'bg-red-500'
                          }`}
                          style={{ width: `${(g.score / 10) * 100}%` }}
                        />
                      </div>
                    </div>
                    <div
                      className={`text-sm font-semibold w-8 text-right ${
                        g.score >= 8
                          ? 'text-green-400'
                          : g.score >= 5
                          ? 'text-blue-400'
                          : 'text-red-400'
                      }`}
                    >
                      {g.score.toFixed(1)}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>

        {/* CTA bottom */}
        <div className="text-center pt-2 space-y-3">
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => navigate('/scenario')}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-10 py-3 rounded-lg transition-colors text-lg"
            >
              Start Session
            </button>
            <button
              onClick={() => navigate('/custom-scenarios')}
              className="border border-gray-600 hover:border-gray-400 text-gray-400 hover:text-white font-semibold px-5 py-3 rounded-lg transition-colors text-base"
            >
              My Scenarios
            </button>
          </div>
          <p className="text-gray-600 text-sm">
            {stats?.totalResponses ?? 0} total response{stats?.totalResponses !== 1 ? 's' : ''} logged
          </p>
        </div>
      </div>
    </div>
  )
}
