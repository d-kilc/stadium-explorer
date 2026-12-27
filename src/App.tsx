import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import VenueDetail from './VenueDetail'
import VenueList from './VenueList'
import {
  filterVenues, inStatus, LEAGUES, loadVenues, sortVenues,
  type Filters, type League, type SortKey, type Venue,
} from './venues'

// The map library is most of the bundle, so let the list render first.
const MapView = lazy(() => import('./MapView'))

const slugFromUrl = () => decodeURIComponent(window.location.hash.slice(1))

export default function App() {
  const [venues, setVenues] = useState<Venue[] | null>(null)
  const [error, setError] = useState(false)
  const [filters, setFilters] = useState<Filters>({ status: 'current', leagues: new Set(), query: '' })
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'name', descending: false })
  const [slug, setSlug] = useState(slugFromUrl)
  const panel = useRef<HTMLElement>(null)
  const listScroll = useRef(0)

  const load = useCallback(() => {
    setError(false)
    loadVenues().then(setVenues, () => setError(true))
  }, [])
  useEffect(load, [load])

  useEffect(() => {
    const sync = () => setSlug(slugFromUrl())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  const selected = useMemo(() => venues?.find((v) => v.slug === slug) ?? null, [venues, slug])
  const visible = useMemo(() => filterVenues(venues ?? [], filters), [venues, filters])
  const sorted = useMemo(() => sortVenues(visible, sort.key, sort.descending), [visible, sort])
  const counts = useMemo(() => {
    const pool = (venues ?? []).filter((v) => inStatus(v, filters.status))
    return Object.fromEntries(
      LEAGUES.map((l) => [l, pool.filter((v) => (filters.status === 'current' ? v.currentLeagues : v.leagues).includes(l)).length]),
    ) as Record<League, number>
  }, [venues, filters.status])

  const open = useCallback((next: string) => {
    if (!slugFromUrl()) listScroll.current = panel.current?.scrollTop ?? 0
    window.location.hash = next
  }, [])

  const close = useCallback(() => {
    const last = slugFromUrl()
    window.history.pushState(null, '', window.location.pathname + window.location.search)
    setSlug('')
    requestAnimationFrame(() => {
      panel.current?.scrollTo(0, listScroll.current)
      panel.current?.querySelector<HTMLElement>(`[data-slug="${CSS.escape(last)}"]`)?.focus()
    })
  }, [])

  useEffect(() => {
    panel.current?.scrollTo(0, selected ? 0 : listScroll.current)
    document.title = selected ? `${selected.name} · Stadium Explorer` : 'Stadium Explorer'
    if (!selected) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, close])

  return (
    <div className="app">
      <main className="panel" ref={panel}>
        <header>
          <h1>Stadium Explorer</h1>
          {!selected && <p>Where teams in seven North American leagues play now, and where they used to.</p>}
        </header>
        {error ? (
          <div className="empty">
            <p>The stadium list didn’t load. Check your connection and try again.</p>
            <button onClick={load}>Try again</button>
          </div>
        ) : !venues ? (
          <p className="empty" role="status">Loading stadiums…</p>
        ) : selected ? (
          <VenueDetail venue={selected} onClose={close} />
        ) : (
          <VenueList
            venues={sorted}
            counts={counts}
            filters={filters}
            onFilters={setFilters}
            sort={sort}
            onSort={(key) =>
              setSort((s) => (s.key === key ? { key, descending: !s.descending } : { key, descending: key === 'capacity' }))
            }
            onSelect={open}
          />
        )}
        <footer>
          Data from <a href="https://www.wikidata.org/">Wikidata</a> plus hand-checked corrections. Seats are for
          each venue’s largest setup. Past teams may appear under their present-day names.
        </footer>
      </main>
      <Suspense fallback={<div className="map" />}>
        {venues ? <MapView venues={venues} visible={visible} selected={selected} onSelect={open} /> : <div className="map" />}
      </Suspense>
    </div>
  )
}
