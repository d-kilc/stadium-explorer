export const LEAGUES = ['NFL', 'MLB', 'NBA', 'NHL', 'MLS', 'WNBA', 'NWSL'] as const
export type League = (typeof LEAGUES)[number]

export interface Tenant {
  /** The franchise as it is known now. */
  team: string
  /** What it was called when it left, if that differs. */
  name?: string
  league: string
  start: number | null
  end: number | null
}

export interface Venue {
  id: string
  slug: string
  name: string
  city: string
  region: string
  /** The metro area, so a move from the city to a suburb isn't drawn as a relocation. */
  metro: string
  country: string
  capacity: number | null
  opened: number | null
  closed: number | null
  surface: string | null
  roof: string | null
  formerNames: { name: string; start: number | null; end: number | null }[]
  wikipedia: string | null
  tenants: Tenant[]
  /** True when a team in one of the seven leagues plays here now. */
  current: boolean
  leagues: League[]
  currentLeagues: League[]
  photo: { src: string; page: string; credit: string; license: string | null; licenseUrl: string | null } | null
  lngLat: [number, number]
}

export type Status = 'current' | 'former' | 'all'
export type SortKey = 'name' | 'opened' | 'capacity'

export interface Filters {
  status: Status
  leagues: ReadonlySet<League>
  query: string
  /** Opening years, or null for no limit on that side. */
  from: number | null
  to: number | null
}

export const NO_FILTERS: Filters = { status: 'current', leagues: new Set(), query: '', from: null, to: null }

export async function loadVenues(): Promise<Venue[]> {
  const res = await fetch(`${import.meta.env.BASE_URL}stadiums.geojson`)
  if (!res.ok) throw new Error(`stadiums.geojson returned ${res.status}`)
  const data = (await res.json()) as GeoJSON.FeatureCollection<GeoJSON.Point, Omit<Venue, 'lngLat'>>
  return data.features.map((f) => ({ ...f.properties, lngLat: f.geometry.coordinates as [number, number] }))
}

/** Leagues to show for a venue: today's tenants if it has any, otherwise everyone who played there. */
export const shownLeagues = (v: Venue) => (v.current ? v.currentLeagues : v.leagues)

/** "Washington, D.C." and "New York" are both city and region, so don't repeat them. */
export const placeOf = (v: Venue) =>
  [...new Set([v.city, v.region, v.country === 'United States' ? '' : v.country])].filter(Boolean).join(', ')

export const inStatus = (v: Venue, status: Status) =>
  status === 'all' || (status === 'current') === v.current

/** A venue with no known opening year only shows while the years are unlimited. */
export function openedIn(v: Venue, { from, to }: Pick<Filters, 'from' | 'to'>) {
  if (from === null && to === null) return true
  return v.opened !== null && v.opened >= (from ?? -Infinity) && v.opened <= (to ?? Infinity)
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const searchText = new WeakMap<Venue, string>()
function textOf(v: Venue) {
  let text = searchText.get(v)
  if (!text) {
    text = fold(
      [v.name, v.city, v.region, ...v.tenants.flatMap((t) => [t.team, t.name ?? '']), ...v.formerNames.map((n) => n.name)].join(' '),
    )
    searchText.set(v, text)
  }
  return text
}

const wordsOf = (query: string) => fold(query).split(/\s+/).filter(Boolean)

/** True when every word typed appears somewhere in the text. */
export const matches = (text: string, query: string) => {
  const folded = fold(text)
  return wordsOf(query).every((w) => folded.includes(w))
}

export function filterVenues(venues: Venue[], { status, leagues, query, from, to }: Filters) {
  const words = wordsOf(query)
  return venues.filter((v) => {
    if (!inStatus(v, status)) return false
    const has = status === 'current' ? v.currentLeagues : v.leagues
    if (leagues.size && !has.some((l) => leagues.has(l))) return false
    return openedIn(v, { from, to }) && words.every((w) => textOf(v).includes(w))
  })
}

export function sortVenues(venues: Venue[], key: SortKey, descending: boolean) {
  const sign = descending ? -1 : 1
  return [...venues].sort((a, b) => {
    if (key === 'name') return sign * a.name.localeCompare(b.name)
    const x = a[key]
    const y = b[key]
    // Unknown values go last in either direction.
    if (x === null || y === null) return Number(x === null) - Number(y === null) || a.name.localeCompare(b.name)
    return sign * (x - y) || a.name.localeCompare(b.name)
  })
}

export function years({ start, end }: { start: number | null; end: number | null }) {
  if (end === null) return start ? `${start}–now` : 'Now'
  if (start === null) return `Until ${end}`
  return start === end ? `${start}` : `${start}–${end}`
}
