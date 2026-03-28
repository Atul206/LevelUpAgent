import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

interface Props {
  onComplete: () => void
}

const LEVELS = ['SDE1', 'SDE2', 'SDE3', 'LEAD', 'EM']
const COMPANY_TYPES = [
  { value: 'INDIA_PRODUCT', label: 'India Product Company' },
  { value: 'INDIA_SERVICE', label: 'India Service Company' },
  { value: 'STARTUP', label: 'Startup' },
  { value: 'FAANG', label: 'FAANG / Big Tech' },
]
const MOTIVATION_TYPES = [
  { value: 'COMPETENCE', label: 'Competence — I want to master my craft' },
  { value: 'AUTONOMY', label: 'Autonomy — I want to own more decisions' },
  { value: 'PURPOSE', label: 'Purpose — I want to drive bigger impact' },
]

export default function Onboarding({ onComplete }: Props) {
  const navigate = useNavigate()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [form, setForm] = useState({
    name: '',
    currentLevel: 'SDE2',
    targetLevel: 'SDE3',
    companyType: 'INDIA_PRODUCT',
    careerArc: 'IC',
    shortTermGoal: '',
    longTermGoal: '',
    nextPerfDate: '',
    motivationType: 'COMPETENCE',
  })

  const set = (field: keyof typeof form) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => setForm(prev => ({ ...prev, [field]: e.target.value }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!res.ok) throw new Error('Failed to save profile')
      onComplete()
      navigate('/dashboard', { replace: true })
    } catch (err: any) {
      setError(err.message || 'Something went wrong')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-white mb-2">Welcome to LevelUp</h1>
          <p className="text-gray-400">
            Set up your profile to get personalized promotion gap analysis.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="bg-gray-800 rounded-xl p-8 space-y-6">

          {/* Name */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Your Name</label>
            <input
              type="text"
              value={form.name}
              onChange={set('name')}
              required
              placeholder="e.g. Atul"
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* Current & Target Level */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Current Level</label>
              <select
                value={form.currentLevel}
                onChange={set('currentLevel')}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              >
                {LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Target Level</label>
              <select
                value={form.targetLevel}
                onChange={set('targetLevel')}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              >
                {LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
          </div>

          {/* Company Type */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Company Type</label>
            <select
              value={form.companyType}
              onChange={set('companyType')}
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            >
              {COMPANY_TYPES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>

          {/* Career Arc */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Career Track</label>
            <div className="flex gap-3">
              {['IC', 'MANAGEMENT'].map(arc => (
                <button
                  key={arc}
                  type="button"
                  onClick={() => setForm(prev => ({ ...prev, careerArc: arc }))}
                  className={`flex-1 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
                    form.careerArc === arc
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-gray-700 border-gray-600 text-gray-300 hover:border-gray-500'
                  }`}
                >
                  {arc === 'IC' ? 'Individual Contributor' : 'Management Track'}
                </button>
              ))}
            </div>
          </div>

          {/* Short-term Goal */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Short-term Goal <span className="text-gray-500 font-normal">(next 6 months)</span>
            </label>
            <textarea
              value={form.shortTermGoal}
              onChange={set('shortTermGoal')}
              rows={2}
              placeholder="e.g. Get promoted to SDE3 by next review cycle"
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 resize-none"
            />
          </div>

          {/* Long-term Goal */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">
              Long-term Goal <span className="text-gray-500 font-normal">(2-3 years)</span>
            </label>
            <textarea
              value={form.longTermGoal}
              onChange={set('longTermGoal')}
              rows={2}
              placeholder="e.g. Lead a team of engineers, own product direction"
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 resize-none"
            />
          </div>

          {/* Next Performance Date */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Next Performance Review Date</label>
            <input
              type="date"
              value={form.nextPerfDate}
              onChange={set('nextPerfDate')}
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* Motivation Type */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">What drives you?</label>
            <div className="space-y-2">
              {MOTIVATION_TYPES.map(m => (
                <label key={m.value} className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="radio"
                    name="motivationType"
                    value={m.value}
                    checked={form.motivationType === m.value}
                    onChange={set('motivationType')}
                    className="mt-0.5 accent-blue-500"
                  />
                  <span className="text-gray-300 text-sm">{m.label}</span>
                </label>
              ))}
            </div>
          </div>

          {error && (
            <div className="bg-red-900/40 border border-red-700 rounded-lg px-4 py-3 text-red-300 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !form.name.trim()}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg transition-colors"
          >
            {submitting ? 'Saving...' : 'Start LevelUp'}
          </button>
        </form>
      </div>
    </div>
  )
}
