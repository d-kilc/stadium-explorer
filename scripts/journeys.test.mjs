import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { buildTeams, journeyOf } from '../src/journeys.ts'

const LEAGUES = ['NFL', 'MLB', 'NBA', 'NHL', 'MLS', 'WNBA', 'NWSL']
const { features } = JSON.parse(await readFile(new URL('../public/stadiums.geojson', import.meta.url), 'utf8'))
const teams = buildTeams(features.map((f) => ({ ...f.properties, lngLat: f.geometry.coordinates })), LEAGUES)
const team = (slug) => teams.find((t) => t.slug === slug) ?? assert.fail(`no team ${slug}`)
const route = (slug) => journeyOf(team(slug)).places.map((p) => `${p.label} ${p.years.join(', ')}`)

test('well-known relocations come out in order', () => {
  assert.deepEqual(route('nba-sacramento-kings'), ['Rochester 1945', 'Cincinnati 1957', 'Kansas City 1972', 'Sacramento 1985'])
  assert.deepEqual(route('mlb-los-angeles-dodgers'), ['New York 1891', 'Los Angeles 1958'])
  assert.deepEqual(route('mlb-athletics'), ['Philadelphia 1901', 'Kansas City 1955', 'Oakland 1968', 'Sacramento 2025'])
  assert.deepEqual(route('nfl-las-vegas-raiders'), ['Oakland 1966, 1995', 'Los Angeles 1982', 'Las Vegas 2020'])
})

test('a move across town is not a relocation', () => {
  for (const slug of ['nfl-dallas-cowboys', 'nfl-new-york-giants', 'nba-brooklyn-nets'])
    assert.equal(team(slug).moves.length, 0, slug)
  assert.equal(team('mlb-texas-rangers').moves.length, 1)
})

test('past homes use the name the team had there', () => {
  const ebbets = team('mlb-los-angeles-dodgers').stops.find((s) => s.venue.name === 'Ebbets Field')
  assert.equal(ebbets.name, 'Brooklyn Dodgers')
  assert.deepEqual(team('nba-oklahoma-city-thunder').formerly, ['Seattle SuperSonics'])
})

test('every route joins places it lists', () => {
  for (const t of teams) {
    const { places, legs } = journeyOf(t)
    assert.ok(places.length, t.name)
    for (const { from, to, points } of legs) {
      assert.ok(places[from] && places[to] && points.length > 2, t.name)
      assert.ok(points.flat().every(Number.isFinite), t.name)
    }
  }
})
