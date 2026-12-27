import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build, commonsName } from './build-data.mjs'

const { collection, warnings } = await build()
const venues = collection.features.map((f) => ({ ...f.properties, at: f.geometry.coordinates }))

// Teams playing in each league's most recent season.
const TEAMS = { NFL: 32, MLB: 30, NBA: 30, NHL: 32, MLS: 30, WNBA: 15, NWSL: 16 }
// Clubs that regularly split home games between two venues.
const TWO_HOMES = { 'New York City FC': 2 }

test('the committed GeoJSON is up to date', async () => {
  const saved = JSON.parse(await readFile(new URL('../public/stadiums.geojson', import.meta.url), 'utf8'))
  assert.deepEqual(saved, JSON.parse(JSON.stringify(collection)))
})

test('every hand record matches and every override still applies', () => {
  assert.deepEqual(warnings.filter((w) => !w.startsWith('dropped')), [])
})

for (const [league, expected] of Object.entries(TEAMS)) {
  test(`${league}: ${expected} teams, each with one current home`, () => {
    const homes = {}
    for (const v of venues)
      for (const t of v.tenants)
        if (t.league === league && t.end === null) (homes[t.team] ??= []).push(v.name)
    assert.equal(Object.keys(homes).length, expected, Object.keys(homes).sort().join(', '))
    for (const [team, list] of Object.entries(homes))
      assert.equal(list.length, TWO_HOMES[team] ?? 1, `${team}: ${list.join(', ')}`)
  })
}

test('coordinates fall in the US or Canada', () => {
  for (const v of venues) {
    const [lng, lat] = v.at
    assert.ok(lng > -125 && lng < -60 && lat > 24 && lat < 55, `${v.name} at ${v.at}`)
  }
})

test('dates are possible', () => {
  for (const v of venues)
    for (const t of v.tenants) {
      const label = `${t.team} at ${v.name} (${v.opened}-${v.closed}): ${t.start}-${t.end}`
      if (t.start && t.end) assert.ok(t.start <= t.end, label)
      if (t.start && v.opened) assert.ok(t.start >= v.opened - 1, label)
      if (v.closed) assert.ok(t.end !== null && t.end <= v.closed + 1, label)
    }
})

const REGIONS = new Set(`Alabama|Arizona|California|Colorado|Connecticut|Florida|Georgia|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maryland|Massachusetts|Michigan|Minnesota|Missouri|Nebraska|Nevada|New Jersey|New York|North Carolina|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|Tennessee|Texas|Utah|Virginia|Washington|Washington, D.C.|Wisconsin|Alberta|British Columbia|Manitoba|Ontario|Quebec`.split('|'))

test('regions are real, and cities are not just the state again', () => {
  for (const v of venues) {
    assert.ok(REGIONS.has(v.region), `${v.name}: ${v.region}`)
    assert.ok(v.city !== v.region || ['Washington, D.C.', 'New York'].includes(v.region), `${v.name}: ${v.city}`)
    assert.doesNotMatch(v.city, / County$/, v.name)
  }
})

test('slugs are unique, names are real, places are filled in', () => {
  assert.equal(new Set(venues.map((v) => v.slug)).size, venues.length)
  for (const v of venues) {
    assert.doesNotMatch(v.name, /^Q\d+$/)
    for (const t of v.tenants) assert.doesNotMatch(t.team, /^Q\d+$/, v.name)
    assert.ok(v.city && v.region && v.country, `${v.name}: ${v.city}, ${v.region}, ${v.country}`)
  }
})

test('current venues have a capacity and an opening year', () => {
  for (const v of venues.filter((v) => v.current)) assert.ok(v.capacity && v.opened, `${v.name}: ${v.capacity}, ${v.opened}`)
})

test('every photo has a credit and a source page', () => {
  for (const v of venues) if (v.photo) assert.ok(v.photo.credit && v.photo.page && v.photo.src.startsWith('https://'), v.name)
})

test('commonsName reads both Wikimedia URL shapes', () => {
  assert.equal(commonsName('https://upload.wikimedia.org/wikipedia/commons/thumb/a/af/Some_Park.jpg/2560px-Some_Park.jpg'), 'Some Park.jpg')
  assert.equal(commonsName('http://commons.wikimedia.org/wiki/Special:FilePath/Some%20Park.jpg'), 'Some Park.jpg')
})
