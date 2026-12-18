import { useDeskContext } from '../../../../../app/DeskContext'
import { api, useApi } from '../../../../../lib/api'

export function useFolders() {
  const { roots, removeRoot } = useDeskContext()
  const { data: folders, error, reload } = useApi(() => api.folders(), [roots])
  return { folders, error, reload, removeRoot }
}
