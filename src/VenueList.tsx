import Bowl from './Bowl'
import { LEAGUES, placeOf, shownLeagues, type Filters, type League, type SortKey, type Status, type Venue } from './venues'

const STATUSES: [Status, string][] = [['current', 'Current'], ['former', 'Former'], ['all', 'All']]
const COLUMNS: [SortKey, string][] = [['name', 'Venue'], ['opened', 'Opened'], ['capacity', 'Seats']]

interface Props {
  venues: Venue[]
  counts: Record<League, number>
  filters: Filters
  onFilters: (f: Filters) => void
  sort: { key: SortKey; descending: boolean }
  onSort: (key: SortKey) => void
  onSelect: (slug: string) => void
}

export default function VenueList({ venues, counts, filters, onFilters, sort, onSort, onSelect }: Props) {
  const toggle = (league: League) => {
    const leagues = new Set(filters.leagues)
    if (!leagues.delete(league)) leagues.add(league)
    onFilters({ ...filters, leagues })
  }

  return (
    <>
      <div className="controls">
        <label className="search">
          <span className="sr-only">Search stadiums, teams or cities</span>
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="m13 13 4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            placeholder="Stadium, team or city"
            value={filters.query}
            onChange={(e) => onFilters({ ...filters, query: e.target.value })}
          />
        </label>

        <div className="statuses" role="group" aria-label="Which homes to show">
          {STATUSES.map(([status, label]) => (
            <button key={status} aria-pressed={filters.status === status} onClick={() => onFilters({ ...filters, status })}>
              {label}
            </button>
          ))}
        </div>

        <div className="leagues" role="group" aria-label="Leagues">
          {LEAGUES.map((league) => (
            <button key={league} aria-pressed={filters.leagues.has(league)} onClick={() => toggle(league)}>
              <Bowl leagues={[league]} />
              {league}
              <span className="count">{counts[league]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="board">
        <div className="row head" role="group" aria-label="Sort by">
          {COLUMNS.map(([key, label]) => (
            <button key={key} aria-pressed={sort.key === key} onClick={() => onSort(key)}>
              {label}
              {sort.key === key && (
                <svg viewBox="0 0 10 10" width="9" height="9" aria-label={sort.descending ? 'descending' : 'ascending'}>
                  <path d={sort.descending ? 'M1 3l4 4 4-4' : 'M1 7l4-4 4 4'} fill="none" stroke="currentColor" strokeWidth="2" />
                </svg>
              )}
            </button>
          ))}
        </div>
        {venues.length ? (
          <ul>
            {venues.map((v) => (
              <li key={v.slug}>
                <button className="row" data-slug={v.slug} onClick={() => onSelect(v.slug)}>
                  <Bowl leagues={shownLeagues(v)} small={!v.current} />
                  <span className="venue">
                    <span className="venue-name">{v.name}</span>
                    <span className="place">{placeOf(v)}</span>
                  </span>
                  <span className="num">{v.opened ?? '–'}</span>
                  <span className="num">{v.capacity?.toLocaleString('en-US') ?? '–'}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty">
            <p>No stadiums match these filters.</p>
            <button onClick={() => onFilters({ status: 'all', leagues: new Set(), query: '' })}>Clear filters</button>
          </div>
        )}
      </div>
      <p className="tally" role="status">
        {venues.length} {venues.length === 1 ? 'stadium' : 'stadiums'}
      </p>
    </>
  )
}
