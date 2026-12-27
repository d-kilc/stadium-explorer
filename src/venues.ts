export const LEAGUES = ['NFL', 'MLB', 'NBA', 'NHL', 'MLS', 'WNBA', 'NWSL'] as const
export type League = (typeof LEAGUES)[number]

export const LEAGUE_COLORS: Record<League, string> = {
  NFL: '#2563c9',
  MLB: '#d0312d',
  NBA: '#f08519',
  NHL: '#3fb6d3',
  MLS: '#7a3fc0',
  WNBA: '#e667a8',
  NWSL: '#e3bd12',
}

export interface Tenant {
  team: string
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
}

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

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const searchText = new WeakMap<Venue, string>()
function textOf(v: Venue) {
  let text = searchText.get(v)
  if (!text) {
    text = fold(
      [v.name, v.city, v.region, ...v.tenants.map((t) => t.team), ...v.formerNames.map((n) => n.name)].join(' '),
    )
    searchText.set(v, text)
  }
  return text
}

export function filterVenues(venues: Venue[], { status, leagues, query }: Filters) {
  const words = fold(query).split(/\s+/).filter(Boolean)
  return venues.filter((v) => {
    if (!inStatus(v, status)) return false
    const has = status === 'current' ? v.currentLeagues : v.leagues
    if (leagues.size && !has.some((l) => leagues.has(l))) return false
    return words.every((w) => textOf(v).includes(w))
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
