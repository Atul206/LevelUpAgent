import { useEffect, useRef, useState } from 'react'

export type PollStatus = 'pending' | 'ready' | 'error'

export interface PollResult {
  status: PollStatus
  elapsedSeconds: number
  data: any | null
}

export function useEvalPoll(responseId: string | null, intervalMs = 3000): PollResult {
  const [status, setStatus] = useState<PollStatus>('pending')
  const [data, setData] = useState<any | null>(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const startRef = useRef(Date.now())
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (!responseId) return
    startRef.current = Date.now()
    setStatus('pending')
    setData(null)
    setElapsedSeconds(0)

    // Elapsed counter
    timerRef.current = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startRef.current) / 1000))
    }, 1000)

    // Poll for result
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/responses/${responseId}`)
        if (!res.ok) { setStatus('error'); return }
        const row = await res.json()
        if (row.ai_score !== null && row.ai_score !== undefined) {
          setData(row)
          setStatus('ready')
          if (timerRef.current) clearInterval(timerRef.current)
          if (pollRef.current) clearInterval(pollRef.current)
        } else if (row.eval_error) {
          setStatus('error')
          if (timerRef.current) clearInterval(timerRef.current)
          if (pollRef.current) clearInterval(pollRef.current)
        }
      } catch {
        // network error — keep polling
      }
    }, intervalMs)

    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [responseId, intervalMs])

  return { status, elapsedSeconds, data }
}
