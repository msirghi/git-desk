import { useEffect, useRef, useState } from 'react'
import type { Job } from '../../../shared/types.ts'
import { api } from '../../lib/api'

/** Follows one run: polls for new output while it is running. */
export function useJob(job: Job | null) {
  const [out, setOut] = useState('')
  const [status, setStatus] = useState<Job['status'] | null>(null)
  const offset = useRef(0)

  useEffect(() => {
    if (!job) return
    offset.current = 0
    let live = true
    let timer: number | undefined
    const poll = async () => {
      try {
        const j = await api.job(job.id, offset.current)
        if (!live) return
        if (offset.current === 0) setOut(j.out)
        else if (j.out) setOut((o) => o + j.out)
        offset.current = j.offset
        setStatus(j.status)
        if (j.status === 'running') timer = window.setTimeout(poll, 600)
      } catch {
        if (live) setStatus('failed')
      }
    }
    void poll()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [job])
  return { out, status }
}
