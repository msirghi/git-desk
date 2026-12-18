import { useEffect, useRef, useState } from 'react'
import type { Job } from '../../../../../shared/types/index.ts'
import { api } from '../../../../lib/api'

/** Follows one run: polls for new output while it is running. */
export function useJob(job: Job | null) {
  const [out, setOut] = useState('')
  const [status, setStatus] = useState<Job['status'] | null>(null)
  // the run that follows, for the job it belongs to
  const [next, setNext] = useState<{ of: string; id: string } | null>(null)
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
        // a fix-and-test loop goes on in another run: it is set just before this one ends
        if (j.next) setNext({ of: job.id, id: j.next })
        if (j.status === 'running') timer = window.setTimeout(poll, 600)
      } catch {
        // the run is gone (Reef restarted) or the server is out of reach: it can't finish
        if (live) setStatus('failed')
      }
    }
    void poll()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [job])
  return { out, status, next: next && next.of === job?.id ? next.id : null }
}
