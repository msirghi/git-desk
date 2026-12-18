import { useState } from 'react'

import { api } from '../../../../../lib/api'
import { errorText, notify } from '../../../../../lib/notify'

export function useTestBrowser(repoId: string, url: string) {
  const [opening, setOpening] = useState(false)
  const open = () => {
    setOpening(true)
    api
      .openTestBrowser(repoId, url)
      .then(
        () => notify('Log in there, then close that window: the tests keep the login'),
        (e) => notify(errorText(e), 'error'),
      )
      .finally(() => setOpening(false))
  }

  return { opening, open }
}
