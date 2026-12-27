import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Dock, { StatusSwitch } from './Dock'
import Home, { SORTS, type SortName, type Tab } from './Home'
import Icon from './icons'
import { buildTeams, filterTeams, journeyOf } from './journeys'
import { routeKey, useRoute, type Route } from './route'
import TeamDetail from './TeamDetail'
import { useTheme } from './theme'
import VenueDetail from './VenueDetail'
import { filterVenues, LEAGUES, loadVenues, matches, NO_FILTERS, sortVenues, type Filters, type Venue } from './venues'

// The map library is most of the bundle, so let the panel render first.
const MapView = lazy(() => import('./MapView'))

/** Drawn on arrival: three moves that cross the whole map. */
const FEATURED = 'nba-sacramento-kings'

export default function App() {
  const [venues, setVenues] = useState<Venue[] | null>(null)
  const [error, setError] = useState(false)
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [tab, setTab] = useState<Tab>('moved')
  const [sort, setSort] = useState<SortName>('name')
  const [panelOpen, setPanelOpen] = useState(true)
  const [tall, setTall] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [hintedTeam, setHintedTeam] = useState<string | null>(null)
  const [hinted, setHinted] = useState<Venue | null>(null)
  const [theme, toggleTheme] = useTheme()

  const body = useRef<HTMLDivElement>(null)
  const left = useRef('')
  const scrolls = useRef(new Map<string, number>())
  const noteScroll = useCallback((from: Route) => {
    scrolls.current.set(routeKey(from), body.current?.scrollTop ?? 0)
    left.current = from.kind === 'home' ? '' : `#${from.kind === 'team' ? 'team/' : ''}${from.slug}`
  }, [])
  const { route, returning, go, back } = useRoute(noteScroll)

  const load = useCallback(() => {
    setError(false)
    loadVenues().then(setVenues, () => setError(true))
  }, [])
  useEffect(load, [load])

  const change = useCallback((part: Partial<Filters>) => setFilters((f) => ({ ...f, ...part })), [])
  const teams = useMemo(() => buildTeams(venues ?? [], LEAGUES), [venues])
  const lastYear = useMemo(() => Math.max(2000, ...(venues ?? []).map((v) => v.opened ?? 0)), [venues])

  const pool = useMemo(() => filterVenues(venues ?? [], { ...filters, from: null, to: null }), [venues, filters])
  const visible = useMemo(() => filterVenues(venues ?? [], filters), [venues, filters])
  const sorted = useMemo(() => sortVenues(visible, SORTS[sort].key, SORTS[sort].descending), [visible, sort])
  const elsewhere = useMemo(
    () => (filters.status === 'all' ? 0 : filterVenues(venues ?? [], { ...filters, status: 'all' }).length - visible.length),
    [venues, filters, visible],
  )
  const undated = filters.from === null && filters.to === null ? 0 : pool.filter((v) => v.opened === null).length

  const searching = filters.query.trim() !== ''
  const found = useMemo(() => {
    const inFilters = filterTeams(teams, filters)
    return searching
      ? inFilters.filter((t) => matches([t.name, ...t.formerly, ...t.cities].join(' '), filters.query))
      : inFilters
  }, [teams, filters, searching])
  const moved = useMemo(
    () => found.filter((t) => t.moves.length).sort((a, b) => b.moves.length - a.moves.length),
    [found],
  )

  const venue = useMemo(
    () => (route.kind === 'venue' && venues?.find((v) => v.slug === route.slug)) || null,
    [venues, route],
  )
  const team = useMemo(() => (route.kind === 'team' && teams.find((t) => t.slug === route.slug)) || null, [teams, route])
  const detail = venue ?? team
  const featured = moved.find((t) => t.slug === FEATURED) ?? moved[0] ?? null
  const drawn = team ?? (!detail && !searching && tab === 'moved' ? featured : null)
  const journey = useMemo(() => drawn && journeyOf(drawn), [drawn])

  const open = useCallback((hash: string) => {
    setPanelOpen(true)
    setTall(false)
    setFiltersOpen(false)
    setHinted(null)
    setHintedTeam(null)
    go(hash)
  }, [go])
  const openVenue = useCallback((slug: string) => open(`#${slug}`), [open])
  const openTeam = useCallback((slug: string) => open(`#team/${slug}`), [open])

  // Going back restores the scroll position and focus; going forward starts at the top.
  const settled = useRef(routeKey(route))
  useLayoutEffect(() => {
    if (!venues || settled.current === routeKey(route)) return
    settled.current = routeKey(route)
    const panel = body.current
    panel?.scrollTo(0, returning ? scrolls.current.get(routeKey(route)) ?? 0 : 0)
    const row = returning && left.current ? panel?.querySelector<HTMLElement>(`[data-hash="${CSS.escape(left.current)}"]`) : null
    const target = row ?? panel?.querySelector<HTMLElement>('h2[tabindex]')
    target?.focus({ preventScroll: true })
  }, [venues, route, returning])

  useEffect(() => {
    document.title = detail ? `${detail.name} · Stadium Explorer` : 'Stadium Explorer'
    if (!detail) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && back()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [detail, back])

  const search = (query: string) => {
    change({ query })
    setPanelOpen(true)
    // Typing always means "show me results", even with a stadium open.
    if (query && detail) go(window.location.pathname + window.location.search)
  }

  return (
    <div className="app" data-panel={panelOpen || undefined} data-tall={tall || undefined} data-filters={filtersOpen || undefined}>
      <header className="top">
        <h1 className="card">Stadium Explorer</h1>
        <div className="search card">
          <label>
            <span className="sr-only">Search stadiums, teams or cities</span>
            <Icon name="search" />
            <input
              type="search" placeholder="Stadium, team or city" value={filters.query} enterKeyHint="search"
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Escape' || !filters.query) return
                e.preventDefault()
                change({ query: '' })
              }}
            />
          </label>
          <div className="only-large"><StatusSwitch status={filters.status} onChange={(status) => change({ status })} /></div>
        </div>
        <button
          className="round card only-small" aria-expanded={filtersOpen} aria-label="Filters"
          onClick={() => setFiltersOpen(!filtersOpen)}
        >
          <Icon name="filters" />
        </button>
        <button
          className="round card only-large" aria-expanded={panelOpen} aria-controls="panel"
          aria-label={panelOpen ? 'Hide the list' : 'Show the list'} title={panelOpen ? 'Hide the list' : 'Show the list'}
          onClick={() => setPanelOpen(!panelOpen)}
        >
          <Icon name="panel" />
        </button>
        <button
          className="round card" onClick={toggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark' : 'Switch to light'}
          title={theme === 'light' ? 'Switch to dark' : 'Switch to light'}
        >
          <Icon name={theme === 'light' ? 'moon' : 'sun'} />
        </button>
      </header>

      <Suspense fallback={<div className="map" />}>
        {venues ? (
          <MapView
            venues={venues} visible={visible} selected={venue} hinted={hinted} routes={moved} hintedTeam={hintedTeam}
            journey={journey} following={team !== null} theme={theme} panelOpen={panelOpen}
            onVenue={openVenue} onTeam={openTeam}
          />
        ) : <div className="map" />}
      </Suspense>

      <main id="panel" className="panel card" inert={!panelOpen}>
        <button className="grip only-small" aria-expanded={tall} onClick={() => setTall(!tall)}>
          <Icon name="up" size={18} />
          {tall ? 'Show more map' : 'Show more list'}
        </button>
        {detail && (
          <button className="back" onClick={back}>
            <Icon name="back" size={18} />
            Back
          </button>
        )}
        <div className="scroll" ref={body}>
          {error ? (
            <div className="empty">
              <p>The stadium list didn’t load. Check your connection and try again.</p>
              <button className="button" onClick={load}>Try again</button>
            </div>
          ) : !venues ? (
            <p className="empty" role="status">Loading stadiums…</p>
          ) : venue ? (
            <VenueDetail key={venue.slug} venue={venue} onOpen={open} />
          ) : team ? (
            <TeamDetail key={team.slug} team={team} onOpen={open} />
          ) : (
            <Home
              tab={tab} onTab={setTab} featured={featured} moved={moved} found={found} venues={sorted}
              elsewhere={elsewhere} undated={undated} sort={sort} onSort={setSort}
              filters={filters} onFilters={change} onClear={() => setFilters(NO_FILTERS)}
              onOpen={open} onHintTeam={setHintedTeam} onHintVenue={setHinted}
            />
          )}
          <footer>
            Data from <a href="https://www.wikidata.org/">Wikidata</a> and{' '}
            <a href="https://en.wikipedia.org/">Wikipedia</a>, with hand-checked corrections. Seats are for each
            venue’s largest setup. <a href="https://github.com/d-kilc/stadium-explorer">Code on GitHub</a>
          </footer>
        </div>
      </main>

      <Dock pool={pool} lastYear={lastYear} filters={filters} onFilters={change} />
    </div>
  )
}
