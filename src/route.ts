import { useCallback, useEffect, useState } from 'react'

/** What the address after # points at: the map, one stadium, or one team. */
export interface Route {
  kind: 'home' | 'venue' | 'team'
  slug: string
}

export const venueHash = (slug: string) => `#${slug}`
export const teamHash = (slug: string) => `#team/${slug}`

function read(): Route {
  let hash = window.location.hash.slice(1)
  try {
    hash = decodeURIComponent(hash)
  } catch {
    // A mangled link just opens the map.
    hash = ''
  }
  if (!hash) return { kind: 'home', slug: '' }
  return hash.startsWith('team/') ? { kind: 'team', slug: hash.slice(5) } : { kind: 'venue', slug: hash }
}

export const routeKey = (r: Route) => `${r.kind}/${r.slug}`

const depth = () => Number(window.history.state?.depth ?? 0)

/**
 * `beforeLeave` runs while the old view is still on screen, so the caller can note its scroll position.
 * `returning` is true after Back or Forward.
 */
export function useRoute(beforeLeave: (from: Route) => void) {
  const [state, setState] = useState(() => ({ route: read(), returning: false }))

  const settle = useCallback((returning: boolean) => {
    setState((now) => {
      const route = read()
      return routeKey(route) === routeKey(now.route) ? now : { route, returning }
    })
  }, [])

  useEffect(() => {
    const onPop = () => {
      beforeLeave(state.route)
      settle(true)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [beforeLeave, settle, state.route])

  const go = useCallback((hash: string) => {
    if (hash === window.location.hash) return
    beforeLeave(state.route)
    window.history.pushState({ depth: depth() + 1 }, '', hash)
    settle(false)
  }, [beforeLeave, settle, state.route])

  /** Retraces the visitor's steps, or goes to the map if they arrived on a direct link. */
  const back = useCallback(() => {
    if (depth() > 0) {
      window.history.back()
      return
    }
    beforeLeave(state.route)
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    settle(true)
  }, [beforeLeave, settle, state.route])

  return { ...state, go, back }
}
