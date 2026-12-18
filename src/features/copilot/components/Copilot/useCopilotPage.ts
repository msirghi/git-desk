import { useCallback, useState } from 'react'

import type { RepoSummary } from '../../../../../shared/types/index.ts'

import { useAsk } from '../../../../lib/commands'

import { useCopilot } from '../../hooks/useCopilot'

export function useCopilotPage(repo: RepoSummary) {
  const c = useCopilot(repo)
  const [testing, setTesting] = useState(false)
  const closeTest = useCallback(() => setTesting(false), [])
  useAsk('test-branch', () => setTesting(true))

  return { c, testing, setTesting, closeTest }
}
