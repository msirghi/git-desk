import { useEffect, useState } from 'react'
import { hashOf, parseHash, type Route } from './routes'

/** The route in the URL hash, and a way to go to another. */
export function useRoute(): [Route, (to: Route) => void] {
  const [route, setRoute] = useState(() => parseHash(location.hash))
  useEffect(() => {
    const onHash = () => setRoute(parseHash(location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const go = (to: Route) => {
    location.hash = hashOf(to)
    window.scrollTo(0, 0)
  }
  return [route, go]
}
