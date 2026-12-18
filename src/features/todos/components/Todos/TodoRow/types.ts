import type { Todo } from '../../../../../../shared/types/index.ts'

import type { useReorder } from '../../../../../lib/useReorder'

import type { useTodos } from '../../../hooks/useTodos'

export interface TodoRowProps {
  todo: Todo
  run: ReturnType<typeof useTodos>['run']
  /** Open to-dos can be dragged into a new order (or ⌥↑ / ⌥↓). */
  order?: ReturnType<typeof useReorder>
  onTicket?: () => void
}
