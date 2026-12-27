import { openedIn, type League, type Tenant, type Venue } from './venues.ts'

type LngLat = [number, number]

/** One stay by a team at a venue. */
export interface Stop {
  venue: Venue
  /** What the team was called at the time. */
  name: string
  start: number | null
  end: number | null
}

/** A change of city, drawn on the map as a route. */
export interface Move {
  from: Stop
  to: Stop
  year: number
}

export interface Team {
  slug: string
  name: string
  league: League
  /** Earlier names, oldest first. */
  formerly: string[]
  /** Every home on record, oldest first. */
  stops: Stop[]
  /** The main line through those homes, without side venues used at the same time. */
  path: Stop[]
  moves: Move[]
  /** Metro areas in order, without repeats in a row. */
  cities: string[]
}

const MIN_MOVE_KM = 40
const FOREVER = 9999

export function distanceKm(a: [number, number], b: [number, number]) {
  const rad = Math.PI / 180
  const x = (b[0] - a[0]) * rad * Math.cos(((a[1] + b[1]) / 2) * rad)
  const y = (b[1] - a[1]) * rad
  return 6371 * Math.hypot(x, y)
}

export const teamSlug = (t: Pick<Tenant, 'team' | 'league'>) =>
  `${t.league}-${t.team}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f.']/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')

const until = (s: Stop) => s.end ?? FOREVER

/** Follows a team from one main home to the next, skipping venues it only used on the side. */
export function mainPath(stops: Stop[]): Stop[] {
  const dated = stops.filter((s) => s.start !== null)
  const path: Stop[] = []
  for (const stop of dated) {
    const last = path.at(-1)
    if (!last || stop.start! >= until(last) - 1) {
      path.push(stop)
      continue
    }
    // Overlaps the last home. It only counts as the next one if nothing else follows on directly.
    const successor = dated.some((s) => s !== stop && s !== last && Math.abs(s.start! - until(last)) <= 1)
    if (until(stop) > until(last) && !successor) path.push(stop)
  }
  // A single season away between two spells in the same city, usually during construction, isn't a move.
  return path.filter((s, i) => {
    const before = path[i - 1]?.venue.metro
    const after = path[i + 1]?.venue.metro
    const brief = until(s) - s.start! <= 1
    return !(brief && before && before === after && before !== s.venue.metro)
  })
}

export function buildTeams(venues: Venue[], leagues: readonly League[]): Team[] {
  const teams = new Map<string, Team>()
  for (const venue of venues) {
    for (const t of venue.tenants) {
      if (!leagues.includes(t.league as League)) continue
      const slug = teamSlug(t)
      let team = teams.get(slug)
      if (!team) {
        team = { slug, name: t.team, league: t.league as League, formerly: [], stops: [], path: [], moves: [], cities: [] }
        teams.set(slug, team)
      }
      team.stops.push({ venue, name: t.name ?? t.team, start: t.start, end: t.end })
    }
  }
  for (const team of teams.values()) {
    team.stops.sort((a, b) => (a.start ?? 0) - (b.start ?? 0) || until(a) - until(b))
    team.formerly = [...new Set(team.stops.map((s) => s.name))].filter((n) => n !== team.name)
    team.path = mainPath(team.stops)
    team.path.forEach((to, i) => {
      const from = team.path[i - 1]
      if (!from || from.venue.metro === to.venue.metro) return
      if (distanceKm(from.venue.lngLat, to.venue.lngLat) >= MIN_MOVE_KM) team.moves.push({ from, to, year: to.start! })
    })
    team.cities = team.path.map((s) => s.venue.metro).filter((c, i, all) => c !== all[i - 1])
  }
  return [...teams.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** Points along a curve that bows north, like a flight path on an airline map. */
export function arc(a: [number, number], b: [number, number], samples = 40): [number, number][] {
  const rad = Math.PI / 180
  const project = ([lng, lat]: [number, number]) => [lng * rad, Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2))]
  const [ax, ay] = project(a)
  const [bx, by] = project(b)
  const side = bx >= ax ? 1 : -1
  const bow = 0.2
  const cx = (ax + bx) / 2 - (by - ay) * bow * side
  const cy = (ay + by) / 2 + (bx - ax) * bow * side
  return Array.from({ length: samples + 1 }, (_, i) => {
    const t = i / samples
    const x = (1 - t) ** 2 * ax + 2 * (1 - t) * t * cx + t * t * bx
    const y = (1 - t) ** 2 * ay + 2 * (1 - t) * t * cy + t * t * by
    return [x / rad, (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / rad]
  })
}

/** Consecutive homes in the same metro area. */
export interface Spell {
  metro: string
  stops: Stop[]
}

export function spells(path: Stop[]): Spell[] {
  const out: Spell[] = []
  for (const stop of path) {
    const last = out.at(-1)
    if (last?.metro === stop.venue.metro) last.stops.push(stop)
    else out.push({ metro: stop.venue.metro, stops: [stop] })
  }
  return out
}

/** A labelled point on the map, with the years the team arrived there. */
export interface Place {
  label: string
  years: number[]
  venue: Venue
}

export interface Journey {
  team: Team
  places: Place[]
  /** Indexes into `places`. */
  legs: { from: number; to: number; points: LngLat[] }[]
}

/** The route to draw: city to city for a team that moved, otherwise building to building. */
export function journeyOf(team: Team): Journey {
  const moved = team.moves.length > 0
  const places: Place[] = []
  const visit = (stop: Stop, year: number | null) => {
    const metro = stop.venue.metro
    // Every arrival in a city meets at the last building the team used there.
    const venue = moved ? team.path.findLast((s) => s.venue.metro === metro)!.venue : stop.venue
    let i = places.findIndex((p) => p.venue === venue)
    if (i < 0) i = places.push({ label: moved ? metro : venue.name, years: [], venue }) - 1
    if (year && !places[i].years.includes(year)) places[i].years.push(year)
    return i
  }
  const pairs = moved
    ? team.moves
    : team.path.slice(1).map((to, i) => ({ from: team.path[i], to, year: to.start! }))
  if (team.path.length) visit(moved ? team.moves[0].from : team.path[0], team.path[0].start)
  const legs = pairs.map(({ from, to, year }) => {
    const a = visit(from, null)
    const b = visit(to, year)
    return { from: a, to: b, points: arc(places[a].venue.lngLat, places[b].venue.lngLat) }
  })
  return { team, places, legs: legs.filter((l) => l.from !== l.to) }
}

export interface TeamFilters {
  leagues: ReadonlySet<League>
  from: number | null
  to: number | null
}

/** Teams in the chosen leagues with at least one home that opened in the chosen years. */
export const filterTeams = (teams: Team[], { leagues, from, to }: TeamFilters) =>
  teams.filter((t) =>
    (!leagues.size || leagues.has(t.league)) && t.stops.some((s) => openedIn(s.venue, { from, to })))
