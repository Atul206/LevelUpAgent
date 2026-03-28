import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

type AdapterType = 'claude-api' | 'claude-code' | 'ollama' | 'openai'
type Model = 'claude-sonnet-4-6' | 'claude-opus-4-6' | 'claude-haiku-4-5' | 'default'

interface Adapter {
  id: AdapterType
  label: string
  sub: string
  icon: string
  recommended?: boolean
  disabled?: boolean
  requiresKey: boolean
  keyPlaceholder?: string
  debugCmd?: string
}

const ADAPTERS: Adapter[] = [
  {
    id: 'claude-api',
    label: 'Claude API',
    sub: 'Direct Anthropic API',
    icon: '✦',
    recommended: true,
    requiresKey: true,
    keyPlaceholder: 'sk-ant-api03-...',
    debugCmd: 'curl https://api.anthropic.com/v1/messages \\\n  -H "x-api-key: $ANTHROPIC_API_KEY" \\\n  -H "anthropic-version: 2023-06-01" \\\n  -d \'{"model":"claude-sonnet-4-6","max_tokens":10,"messages":[{"role":"user","content":"hi"}]}\'',
  },
  {
    id: 'claude-code',
    label: 'Claude Code',
    sub: 'Local Claude CLI agent',
    icon: '</>',
    recommended: true,
    requiresKey: false,
    debugCmd: 'claude --print - --output-format stream-json --verbose\nPrompt: Respond with hello.\nIf login is required, run claude login and retry.',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    sub: 'GPT-4o via OpenAI API',
    icon: '⬡',
    requiresKey: true,
    keyPlaceholder: 'sk-...',
    disabled: true,
  },
  {
    id: 'ollama',
    label: 'Ollama',
    sub: 'Local model, offline',
    icon: '⬡',
    requiresKey: false,
    disabled: true,
  },
]

const MODELS: { value: Model; label: string; adapters: AdapterType[] }[] = [
  { value: 'default', label: 'Default', adapters: ['claude-api', 'claude-code', 'openai', 'ollama'] },
  { value: 'claude-sonnet-4-6', label: 'claude-sonnet-4-6', adapters: ['claude-api', 'claude-code'] },
  { value: 'claude-opus-4-6', label: 'claude-opus-4-6', adapters: ['claude-api'] },
  { value: 'claude-haiku-4-5', label: 'claude-haiku-4-5', adapters: ['claude-api'] },
]

export default function Settings() {
  const navigate = useNavigate()
  const [connName, setConnName] = useState('My Claude Agent')
  const [adapter, setAdapter] = useState<AdapterType>('claude-api')
  const [model, setModel] = useState<Model>('claude-sonnet-4-6')
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [maskedKey, setMaskedKey] = useState('')
  const [hasKey, setHasKey] = useState(false)

  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const selectedAdapter = ADAPTERS.find(a => a.id === adapter)!
  const availableModels = MODELS.filter(m => m.adapters.includes(adapter))

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(d => {
        setHasKey(d.hasKey)
        setMaskedKey(d.maskedKey)
        if (d.adapterType) setAdapter(d.adapterType as AdapterType)
      })
  }, [])

  async function handleTest() {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await fetch('/api/settings/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKey.trim(), adapter })
      })
      const data = await res.json()
      setTestResult({ ok: data.ok, message: data.ok ? 'Connection successful!' : (data.error ?? 'Failed') })
    } catch {
      setTestResult({ ok: false, message: 'Network error — is the server running?' })
    } finally {
      setTesting(false)
    }
  }

  async function handleSave() {
    setSaving(true)
    try {
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKey.trim(), adapterType: adapter })
      })
      if (apiKey.trim()) {
        setHasKey(true)
        setMaskedKey(`sk-ant-...${apiKey.trim().slice(-4)}`)
        setApiKey('')
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Top nav */}
      <div className="px-6 py-4 flex items-center justify-between border-b border-white/10">
        <button
          onClick={() => navigate('/dashboard')}
          className="text-gray-400 hover:text-white text-sm flex items-center gap-2"
        >
          ← Back to Dashboard
        </button>
        <span className="text-gray-500 text-sm">Configure Agent</span>
      </div>

      <div className="max-w-xl mx-auto px-6 py-10 space-y-6">

        {/* Title */}
        <div className="flex items-center gap-3 mb-2">
          <div className="w-9 h-9 rounded-lg bg-gray-800 border border-white/10 flex items-center justify-center text-lg">🤖</div>
          <div>
            <h1 className="text-lg font-semibold">Create agent connection</h1>
            <p className="text-gray-400 text-sm">Choose how LevelUp will run AI evaluations.</p>
          </div>
        </div>

        {/* Connection name */}
        <div className="space-y-1.5">
          <label className="text-sm text-gray-300">Connection name</label>
          <input
            type="text"
            value={connName}
            onChange={e => setConnName(e.target.value)}
            className="w-full bg-gray-900 border border-white/15 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Adapter type grid */}
        <div className="space-y-1.5">
          <label className="text-sm text-gray-300">Adapter type</label>
          <div className="grid grid-cols-2 gap-2">
            {ADAPTERS.map(a => (
              <button
                key={a.id}
                onClick={() => { if (!a.disabled) { setAdapter(a.id); setTestResult(null) } }}
                disabled={a.disabled}
                className={`relative rounded-xl border p-4 text-left transition-all
                  ${a.disabled ? 'opacity-35 cursor-not-allowed border-white/10 bg-gray-900' : 'cursor-pointer'}
                  ${adapter === a.id && !a.disabled
                    ? 'border-white/40 bg-gray-800'
                    : !a.disabled ? 'border-white/10 bg-gray-900 hover:border-white/25 hover:bg-gray-800/60' : ''
                  }`}
              >
                {a.recommended && (
                  <span className="absolute top-2 right-2 text-[10px] bg-green-500 text-black font-semibold px-1.5 py-0.5 rounded-full">
                    Recommended
                  </span>
                )}
                <div className="text-xl mb-2 font-mono">{a.icon}</div>
                <div className="text-sm font-semibold">{a.label}</div>
                <div className="text-xs text-gray-400 mt-0.5">{a.sub}</div>
              </button>
            ))}
          </div>
        </div>

        {/* API Key — only for adapters that need it */}
        {selectedAdapter.requiresKey && (
          <div className="space-y-1.5">
            <label className="text-sm text-gray-300">
              API Key
              {hasKey && <span className="ml-2 text-xs text-green-400">● Connected ({maskedKey})</span>}
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={e => { setApiKey(e.target.value); setTestResult(null) }}
                placeholder={selectedAdapter.keyPlaceholder ?? 'Enter API key...'}
                className="w-full bg-gray-900 border border-white/15 rounded-lg px-4 py-2.5 text-sm font-mono focus:outline-none focus:border-blue-500 pr-16"
              />
              <button
                onClick={() => setShowKey(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500 hover:text-gray-300"
              >
                {showKey ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
        )}

        {/* Model */}
        <div className="space-y-1.5">
          <label className="text-sm text-gray-300">Model</label>
          <select
            value={model}
            onChange={e => setModel(e.target.value as Model)}
            className="w-full bg-gray-900 border border-white/15 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500 appearance-none"
          >
            {availableModels.map(m => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </div>

        {/* Environment check */}
        <div className="border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Adapter environment check</p>
              <p className="text-xs text-gray-400 mt-0.5">
                {selectedAdapter.requiresKey
                  ? 'Validates your API key with a live request.'
                  : 'Runs a live probe that asks the adapter CLI to respond with hello.'}
              </p>
            </div>
            <button
              onClick={handleTest}
              disabled={testing || (selectedAdapter.requiresKey && !apiKey.trim() && !hasKey)}
              className="shrink-0 px-4 py-1.5 rounded-lg bg-white text-black text-sm font-semibold hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {testing ? 'Testing…' : 'Test now'}
            </button>
          </div>

          {testResult && (
            <div className={`rounded-lg px-3 py-2 text-xs font-mono ${testResult.ok ? 'bg-green-950 text-green-400' : 'bg-red-950 text-red-400'}`}>
              {testResult.ok ? '✓ ' : '✗ '}{testResult.message}
            </div>
          )}

          {/* Manual debug */}
          {selectedAdapter.debugCmd && (
            <div className="bg-gray-950 rounded-lg p-3">
              <p className="text-xs font-semibold text-gray-300 mb-2">Manual debug</p>
              <pre className="text-[11px] text-gray-400 whitespace-pre-wrap font-mono leading-relaxed">
                {selectedAdapter.debugCmd}
              </pre>
            </div>
          )}
        </div>

        {/* Feedback */}
        {saved && (
          <div className="rounded-lg px-4 py-3 text-sm bg-green-950 text-green-400 border border-green-900">
            ✓ Connection saved successfully
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3 pt-1">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex-1 py-2.5 rounded-lg border border-white/15 text-sm text-gray-300 hover:border-white/30 hover:text-white"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || (selectedAdapter.requiresKey && !apiKey.trim() && !hasKey)}
            className="flex-1 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? 'Saving…' : 'Save Connection'}
          </button>
        </div>

      </div>
    </div>
  )
}
