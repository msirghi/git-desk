import { useState } from 'react'

import type { TestEnv } from '../../../../../../shared/types/index.ts'

import { api } from '../../../../../lib/api'
import { errorText, notify } from '../../../../../lib/notify'

export function useTestEnvs(repoId: string, url: string, envs: TestEnv[], onEnvs: (e: TestEnv[]) => void) {
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const save = (next: TestEnv[]) =>
    api.setRepoSettings(repoId, { testEnvs: next }).then(
      (s) => onEnvs(s.testEnvs ?? []),
      (e) => notify(errorText(e), 'error'),
    )
  const add = () => {
    const n = name.trim()
    if (!n || !/^https?:\/\//.test(url.trim())) return
    void save([...envs.filter((e) => e.name !== n), { name: n, url: url.trim() }])
    setNaming(false)
    setName('')
  }
  const known = envs.some((e) => e.url === url.trim())

  return { naming, setNaming, name, setName, save, add, known }
}
