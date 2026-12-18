import { CircleCheck, CircleX, Loader2 } from 'lucide-react'

import type { Job } from '../../../../../../shared/types/index.ts'

interface StatusIconProps {
  status: Job['status'] | null | undefined
}

export const StatusIcon = ({ status }: StatusIconProps) =>
  status === 'running' ? (
    <Loader2 size={14} className="animate-spin text-acc" />
  ) : status === 'ok' ? (
    <CircleCheck size={14} className="text-add" />
  ) : (
    <CircleX size={14} className={status === 'stopped' ? 'text-ink3' : 'text-del'} />
  )
