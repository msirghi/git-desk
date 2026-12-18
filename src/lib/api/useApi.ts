import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DependencyList } from 'react'
import { errorText } from '../notify'
import { withSignal } from './api'

export interface ApiState<T> {
  /** The last answer; kept while a new request runs, so the page does not flash empty. */
  data: T | null
  /** The last request's error message; cleared by the next answer. */
  error: string | null
  /** A request for the current inputs is running. */
  loading: boolean
  /** Asks again with the same inputs. */
  reload: () => void
  /** Replaces the data, e.g. with what an action answered. */
  setData: (next: T | null | ((current: T | null) => T | null)) => void
}

export interface ApiOptions {
  /** Also called with a failed request's message, e.g. to show it as a toast. */
  onError?: (message: string) => void
}

interface Answer<T> {
  /** Which request it answers: an object made anew whenever the inputs change. */
  key: object
  data: T | null
  error: string | null
}

/**
 * Loads from the server whenever `deps` change; `request` null means nothing to load yet.
 * A request that is no longer current (the inputs changed, or the component went away) is
 * cancelled, and its answer is never shown.
 *
 *   const { data, error, loading } = useApi(() => api.branches(repo.id), [repo.id, version])
 *
 * Show errors with `error` or `onError`, not with a `.catch` inside `request`: a cancelled
 * request rejects too, and only useApi knows to stay quiet about it.
 */
export function useApi<T>(
  request: (() => Promise<T>) | null,
  deps: DependencyList,
  options: ApiOptions = {},
): ApiState<T> {
  // A new key whenever the inputs change (worked out while rendering, as React suggests for
  // state that follows props) or reload is asked for.
  const inputs = [...deps, request === null]
  const [current, setCurrent] = useState({ inputs, key: {} })
  let key = current.key
  if (!sameInputs(current.inputs, inputs)) {
    key = {}
    setCurrent({ inputs, key })
  }
  const [answer, setAnswer] = useState<Answer<T>>({ key: {}, data: null, error: null })
  const latest = useRef({ request, options })
  useLayoutEffect(() => {
    latest.current = { request, options }
  })

  useEffect(() => {
    const run = latest.current.request
    if (!run) return
    const controller = new AbortController()
    withSignal(controller.signal, run).then(
      (data) => {
        if (!controller.signal.aborted) setAnswer({ key, data, error: null })
      },
      (e: unknown) => {
        if (controller.signal.aborted) return
        const error = errorText(e)
        setAnswer((a) => ({ key, data: a.data, error }))
        latest.current.options.onError?.(error)
      },
    )
    return () => controller.abort()
  }, [key])

  // the same functions on every render, so they can be effect dependencies and listeners
  const reload = useCallback(() => setCurrent((c) => ({ ...c, key: {} })), [setCurrent])
  const setData = useCallback(
    (next: T | null | ((current: T | null) => T | null)) =>
      setAnswer((a) => ({
        ...a,
        data: typeof next === 'function' ? (next as (current: T | null) => T | null)(a.data) : next,
      })),
    [setAnswer],
  )
  return { data: answer.data, error: answer.error, loading: request !== null && answer.key !== key, reload, setData }
}

const sameInputs = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((x, i) => Object.is(x, b[i]))
