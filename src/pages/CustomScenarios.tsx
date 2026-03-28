import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

interface CustomScenario {
  id: string
  title: string
  skill_domain: string
  difficulty: 'EASY' | 'MEDIUM' | 'HARD'
  scenario_text: string
  created_at: number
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

const DIFFICULTY_COLORS: Record<string, string> = {
  EASY: 'bg-green-800/60 text-green-300',
  MEDIUM: 'bg-amber-800/60 text-amber-300',
  HARD: 'bg-red-800/60 text-red-300',
}

const DOMAINS = Object.keys(DOMAIN_LABELS)
const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const

export default function CustomScenarios() {
  const navigate = useNavigate()
  const [scenarios, setScenarios] = useState<CustomScenario[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)

  // Form state
  const [title, setTitle] = useState('')
  const [skillDomain, setSkillDomain] = useState(DOMAINS[0])
  const [difficulty, setDifficulty] = useState<'EASY' | 'MEDIUM' | 'HARD'>('MEDIUM')
  const [scenarioText, setScenarioText] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const fetchScenarios = () => {
    setLoading(true)
    fetch('/api/custom-scenarios')
      .then(r => r.json())
      .then(data => setScenarios(data))
      .catch(() => setScenarios([]))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchScenarios()
  }, [])

  const resetForm = () => {
    setTitle('')
    setSkillDomain(DOMAINS[0])
    setDifficulty('MEDIUM')
    setScenarioText('')
    setFormError(null)
  }

  const handleSubmit = async () => {
    if (!title.trim()) {
      setFormError('Title is required.')
      return
    }
    if (!scenarioText.trim()) {
      setFormError('Scenario text is required.')
      return
    }
    setFormError(null)
    setSubmitting(true)

    try {
      const res = await fetch('/api/custom-scenarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          skillDomain,
          difficulty,
          scenarioText: scenarioText.trim(),
        }),
      })
      if (!res.ok) {
        const body = await res.json()
        throw new Error(body.error || 'Failed to save scenario')
      }
      resetForm()
      setShowForm(false)
      fetchScenarios()
    } catch (err: any) {
      setFormError(err.message || 'Something went wrong')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: string) => {
    setDeleteId(id)
    try {
      await fetch(`/api/custom-scenarios/${id}`, { method: 'DELETE' })
      fetchScenarios()
    } catch {
      // ignore
    } finally {
      setDeleteId(null)
    }
  }

  const formatDate = (unixSeconds: number) => {
    return new Date(unixSeconds * 1000).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white px-6 py-10">
      <div className="max-w-3xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/dashboard')}
              className="text-gray-500 hover:text-gray-300 text-sm transition-colors"
            >
              Back to Dashboard
            </button>
            <div className="h-4 w-px bg-gray-700" />
            <h1 className="text-xl font-bold">Custom Scenarios</h1>
          </div>
          {!showForm && (
            <button
              onClick={() => { resetForm(); setShowForm(true) }}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-lg transition-colors text-sm"
            >
              + New Custom Scenario
            </button>
          )}
        </div>

        {/* Add Scenario Form */}
        {showForm && (
          <div className="bg-gray-800 rounded-xl p-6 space-y-4 border border-gray-700">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Add Scenario</h2>
              <button
                onClick={() => { setShowForm(false); resetForm() }}
                className="text-gray-500 hover:text-gray-300 text-sm transition-colors"
              >
                Cancel
              </button>
            </div>

            {/* Title */}
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-gray-400">
                Title <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. The missed deadline conversation"
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm"
              />
            </div>

            {/* Skill Domain + Difficulty row */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-gray-400">Skill Domain</label>
                <select
                  value={skillDomain}
                  onChange={e => setSkillDomain(e.target.value)}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm"
                >
                  {DOMAINS.map(d => (
                    <option key={d} value={d}>{DOMAIN_LABELS[d]}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-gray-400">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={e => setDifficulty(e.target.value as 'EASY' | 'MEDIUM' | 'HARD')}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-sm"
                >
                  {DIFFICULTIES.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Scenario Text */}
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-gray-400">
                Scenario Text <span className="text-red-400">*</span>
              </label>
              <textarea
                value={scenarioText}
                onChange={e => setScenarioText(e.target.value)}
                rows={6}
                placeholder="Describe a real situation you faced at your company..."
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 resize-none text-sm"
              />
            </div>

            {formError && (
              <div className="text-red-400 text-sm">{formError}</div>
            )}

            <div className="flex justify-end">
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold px-6 py-2.5 rounded-lg transition-colors text-sm"
              >
                {submitting ? 'Saving...' : 'Save Scenario'}
              </button>
            </div>
          </div>
        )}

        {/* Scenario list */}
        {loading ? (
          <div className="text-gray-500 text-sm text-center py-12">Loading...</div>
        ) : scenarios.length === 0 ? (
          <div className="bg-gray-800 rounded-xl p-10 text-center space-y-3 border border-gray-700 border-dashed">
            <div className="text-gray-500 text-4xl">+</div>
            <div className="text-gray-300 font-medium">No custom scenarios yet</div>
            <p className="text-gray-500 text-sm max-w-sm mx-auto">
              Add scenarios based on real situations from your job — they tend to produce more actionable feedback than generic ones.
            </p>
            {!showForm && (
              <button
                onClick={() => { resetForm(); setShowForm(true) }}
                className="mt-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2 rounded-lg transition-colors text-sm"
              >
                + New Custom Scenario
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {scenarios.map(s => (
              <div key={s.id} className="bg-gray-800 rounded-xl p-5 space-y-3 border border-gray-700">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-white font-semibold text-base truncate">{s.title}</h3>
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className="text-xs font-medium bg-blue-900/50 text-blue-300 px-2.5 py-0.5 rounded-full">
                        {DOMAIN_LABELS[s.skill_domain] ?? s.skill_domain}
                      </span>
                      <span className={`text-xs font-medium px-2.5 py-0.5 rounded-full ${DIFFICULTY_COLORS[s.difficulty] ?? 'bg-gray-700 text-gray-300'}`}>
                        {s.difficulty}
                      </span>
                      <span className="text-xs text-gray-600">{formatDate(s.created_at)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => navigate(`/scenario?customId=${s.id}`)}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-1.5 rounded-lg transition-colors text-sm"
                    >
                      Practice
                    </button>
                    <button
                      onClick={() => handleDelete(s.id)}
                      disabled={deleteId === s.id}
                      className="text-gray-600 hover:text-red-400 disabled:opacity-40 text-sm px-2 py-1.5 rounded-lg transition-colors"
                      title="Delete scenario"
                    >
                      {deleteId === s.id ? '...' : 'Delete'}
                    </button>
                  </div>
                </div>
                <p className="text-gray-400 text-sm leading-relaxed line-clamp-3">{s.scenario_text}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
