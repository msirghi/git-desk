import { useState } from 'react'

import type { BranchTest, TestBrowser, TestEnv, TestScope, TestScreens } from '../../../../../shared/types/index.ts'

import { api, useApi } from '../../../../lib/api'
import { errorText, notify } from '../../../../lib/notify'

import type { TestBranchDialogProps } from './types'

export function useBranchTestDialog({ repo, model, onStarted, onClose }: TestBranchDialogProps) {
  // null: the one kept for this repository, until you pick one
  const [scope, setScope] = useState<TestScope | null>(null)
  const [prompt, setPrompt] = useState('')
  const [url, setUrl] = useState('')
  const [browser, setBrowser] = useState<TestBrowser>('profile')
  const [screens, setScreens] = useState<TestScreens>('desktop')
  const [notes, setNotes] = useState('')
  const [start, setStart] = useState('')
  const [rounds, setRounds] = useState(0)
  const [envs, setEnvs] = useState<TestEnv[]>([])
  const [busy, setBusy] = useState(false)

  // the plan for this scope fills the form; you edit from there
  const {
    data: plan,
    setData: setPlan,
    error,
    reload,
  } = useApi(() => api.branchTest(repo.id, scope ?? undefined), [repo.id, scope])
  // Only the current response can fill the form. A superseded request never edits it.
  const [filled, setFilled] = useState<BranchTest | null>(null)
  if (plan && plan !== filled) {
    setFilled(plan)
    setPrompt(plan.prompt)
    setUrl(plan.url)
    setBrowser(plan.browser)
    setScreens(plan.screens)
    setNotes(plan.notes)
    setStart(plan.start)
    setRounds(plan.rounds)
    setEnvs(plan.envs)
  }

  // the task is written for the scope: a new one comes with it (your edits to the task go)
  const changeScope = (next: TestScope) => {
    if (next === plan?.scope) return
    setPlan(null)
    setScope(next)
  }

  // the address is in the task too: keep them the same
  const changeUrl = (next: string) => {
    setPrompt((p) => p.replaceAll(`running at ${url}.`, `running at ${next}.`))
    setUrl(next)
  }

  const go = async () => {
    if (busy || !prompt.trim() || !url.trim()) return
    setBusy(true)
    try {
      onStarted(
        await api.runBranchTest(repo.id, {
          prompt,
          url,
          browser,
          scope: plan?.scope,
          screens,
          notes,
          start,
          rounds,
          model,
        }),
      )
      onClose()
    } catch (e) {
      notify(errorText(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return {
    plan,
    prompt,
    setPrompt,
    url,
    browser,
    setBrowser,
    screens,
    setScreens,
    notes,
    setNotes,
    start,
    setStart,
    rounds,
    setRounds,
    envs,
    setEnvs,
    busy,
    changeScope,
    changeUrl,
    go,
    error,
    reload,
  }
}
