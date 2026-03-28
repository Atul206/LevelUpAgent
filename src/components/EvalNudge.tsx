import { useEffect, useState } from 'react'
import { useEvalPoll } from '../hooks/useEvalPoll'

interface Props {
  responseId: string | null
  label?: string
  onReady?: (data: any) => void
  onDismiss?: () => void
}

export default function EvalNudge({ responseId, label = 'Evaluation', onReady, onDismiss }: Props) {
  const { status, elapsedSeconds, data } = useEvalPoll(responseId)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    if (status === 'ready' && data) {
      onReady?.(data)
      // Auto-dismiss after 8 seconds
      const t = setTimeout(() => { setDismissed(true); onDismiss?.() }, 8000)
      return () => clearTimeout(t)
    }
  }, [status, data])

  if (!responseId || dismissed) return null

  if (status === 'pending') {
    return (
      <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-gray-800 border border-gray-700 rounded-xl px-5 py-4 shadow-2xl max-w-sm">
        <div className="w-5 h-5 border-2 border-indigo-400/30 border-t-indigo-400 rounded-full animate-spin flex-shrink-0" />
        <div>
          <div className="text-white text-sm font-medium">{label} in progress</div>
          <div className="text-gray-400 text-xs mt-0.5">
            {elapsedSeconds}s elapsed · ~30–45s typical
          </div>
        </div>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-red-900/80 border border-red-700 rounded-xl px-5 py-4 shadow-2xl max-w-sm">
        <span className="text-red-300 text-lg">⚠</span>
        <div>
          <div className="text-white text-sm font-medium">Evaluation failed</div>
          <div className="text-red-300 text-xs mt-0.5">Check History to retry</div>
        </div>
        <button onClick={() => { setDismissed(true); onDismiss?.() }} className="ml-auto text-red-400 hover:text-white text-lg leading-none">×</button>
      </div>
    )
  }

  if (status === 'ready') {
    return (
      <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-green-900/80 border border-green-700 rounded-xl px-5 py-4 shadow-2xl max-w-sm">
        <span className="text-green-400 text-xl">✓</span>
        <div>
          <div className="text-white text-sm font-medium">{label} complete!</div>
          <div className="text-green-300 text-xs mt-0.5">Score: {data?.ai_score?.toFixed(1)} · Results ready</div>
        </div>
        <button onClick={() => { setDismissed(true); onDismiss?.() }} className="ml-auto text-green-400 hover:text-white text-lg leading-none">×</button>
      </div>
    )
  }

  return null
}
