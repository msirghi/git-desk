import type { Deployment } from '../../../shared/types/index.ts'

export const DOT: Record<Deployment['state'], string> = {
  success: 'bg-add',
  failure: 'bg-del',
  pending: 'bg-warn animate-pulse',
  inactive: 'bg-ink3',
}
export const WORD: Record<Deployment['state'], string> = {
  success: 'deployed',
  failure: 'failed',
  pending: 'in progress',
  inactive: 'inactive',
}

export const when = (iso: string) => new Date(iso).toLocaleString()
