import type { Team } from './journeys'
import Photo from './Photo'
import { teamHash } from './route'
import TeamList, { CityPath } from './TeamList'
import type { Filters, SortKey, Venue } from './venues'
import VenueList from './VenueList'

export type Tab = 'moved' | 'stadiums'
export type SortName = 'name' | 'newest' | 'oldest' | 'largest'

export const SORTS: Record<SortName, { label: string; key: SortKey; descending: boolean }> = {
  name: { label: 'Name', key: 'name', descending: false },
  newest: { label: 'Newest', key: 'opened', descending: true },
  oldest: { label: 'Oldest', key: 'opened', descending: false },
  largest: { label: 'Most seats', key: 'capacity', descending: true },
}

interface Props {
  tab: Tab
  onTab: (tab: Tab) => void
  featured: Team | null
  moved: Team[]
  /** Teams matching the search box. */
  found: Team[]
  venues: Venue[]
  /** Matches that the Current/Former switch is hiding. */
  elsewhere: number
  /** Matches left out because their opening year is unknown. */
  undated: number
  sort: SortName
  onSort: (sort: SortName) => void
  filters: Filters
  onFilters: (change: Partial<Filters>) => void
  onClear: () => void
  onOpen: (hash: string) => void
  onHintTeam: (slug: string | null) => void
  onHintVenue: (venue: Venue | null) => void
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

export default function Home(props: Props) {
  const { tab, featured, moved, found, venues, elsewhere, undated, sort, filters, onOpen } = props
  const searching = filters.query.trim() !== ''

  const nothing = (what: string) => (
    <div className="empty">
      <p>No {what} match.</p>
      <button className="button" onClick={props.onClear}>Clear search and filters</button>
    </div>
  )

  const stadiums = (
    <>
      {venues.length > 0 && <VenueList venues={venues} sort={SORTS[sort].key} onOpen={onOpen} onHint={props.onHintVenue} />}
      {elsewhere > 0 && (searching || !venues.length) && (
        <div className="empty">
          <p>
            {count(elsewhere, filters.status === 'current' ? 'former stadium' : 'current stadium')}
            {elsewhere === 1 ? ' matches' : ' match'}{venues.length > 0 && ' too'}.
          </p>
          <button className="button" onClick={() => props.onFilters({ status: 'all' })}>Show {elsewhere === 1 ? 'it' : 'them'}</button>
        </div>
      )}
      {undated > 0 && <p className="aside">{count(undated, 'stadium')} with no known opening year left out.</p>}
    </>
  )

  if (searching)
    return (
      <div className="found">
        <p className="sr-only" role="status">{count(found.length, 'team')}, {count(venues.length, 'stadium')}</p>
        {found.length > 0 && (
          <section>
            <h2>Teams</h2>
            <TeamList teams={found} onOpen={onOpen} onHint={props.onHintTeam} />
          </section>
        )}
        {(venues.length > 0 || elsewhere > 0) && <section><h2>Stadiums</h2>{stadiums}</section>}
        {!found.length && !venues.length && !elsewhere && nothing('teams or stadiums')}
      </div>
    )

  return (
    <>
      <div className="tabs" role="group" aria-label="What to list">
        <button aria-pressed={tab === 'moved'} onClick={() => props.onTab('moved')}>
          Teams that moved <span>{moved.length}</span>
        </button>
        <button aria-pressed={tab === 'stadiums'} onClick={() => props.onTab('stadiums')}>
          Stadiums <span>{venues.length}</span>
        </button>
      </div>
      {tab === 'moved' ? (
        <>
          {featured && (
            <div className="feature">
              {featured.path.at(-1) && <Photo venue={featured.path.at(-1)!.venue} />}
              <h2>
                <button data-hash={teamHash(featured.slug)} onClick={() => onOpen(teamHash(featured.slug))}>{featured.name}</button>
              </h2>
              <CityPath cities={featured.cities} />
            </div>
          )}
          {moved.length
            ? <TeamList teams={moved.filter((t) => t !== featured)} onOpen={onOpen} onHint={props.onHintTeam} />
            : nothing('teams that moved')}
        </>
      ) : (
        <>
          <label className="sort">
            Sort by
            <select value={sort} onChange={(e) => props.onSort(e.target.value as SortName)}>
              {Object.entries(SORTS).map(([name, { label }]) => <option key={name} value={name}>{label}</option>)}
            </select>
          </label>
          {stadiums}
          {!venues.length && !elsewhere && nothing('stadiums')}
        </>
      )}
    </>
  )
}
