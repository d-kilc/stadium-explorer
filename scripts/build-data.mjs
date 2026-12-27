// Builds public/stadiums.geojson from three layers, later layers winning:
//   1. Wikidata        teams, home venues, dates, coordinates (cached in data/cache)
//   2. data.geojson    the original hand-made MLB records
//   3. overrides.json  corrections to either one, each with a reason
//
// `npm run data` works offline from the cache. `npm run data:refresh` re-queries.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = (...p) => path.join(ROOT, ...p)
const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'))
const REFRESH = process.argv.includes('--refresh')
const USER_AGENT = 'stadium-explorer-data-build/1.0'

export const LEAGUES = {
  Q1215884: 'NFL',
  Q1163715: 'MLB',
  Q155223: 'NBA',
  Q1215892: 'NHL',
  Q18543: 'MLS',
  Q2593221: 'WNBA',
  Q1101443: 'NWSL',
}
const MAJOR = new Set(Object.values(LEAGUES))
const COUNTRIES = { Q30: 'United States', Q16: 'Canada' }

const qid = (uri) => uri?.split('/').pop()
const year = (iso) => (iso && /^\d{4}/.test(iso) ? Number(iso.slice(0, 4)) : null)
const values = (ids) => ids.map((id) => `wd:${id}`).join(' ')

// --- fetching ---------------------------------------------------------------

const sleep = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000))

async function post(url, params, retries = 2) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(60_000),
  })
  if ((res.status === 429 || res.status === 503) && retries > 0) {
    await sleep(Math.min(Number(res.headers.get('retry-after')) || 10, 60))
    return post(url, params, retries - 1)
  }
  if (!res.ok) throw new Error(`${url} returned ${res.status}`)
  return res.json()
}

async function sparql(query) {
  const { results } = await post('https://query.wikidata.org/sparql', { query, format: 'json' })
  return results.bindings.map((row) =>
    Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v.value])),
  )
}

async function cached(name, load) {
  const p = file('data', 'cache', `${name}.json`)
  if (!REFRESH && existsSync(p)) return readJson(p)
  const data = await load()
  await mkdir(path.dirname(p), { recursive: true })
  await writeFile(p, JSON.stringify(data, null, 1))
  return data
}

const tenancyQuery = `
SELECT DISTINCT ?league ?team ?teamLabel ?teamCountry ?dissolved ?venue ?start ?end WHERE {
  VALUES ?league { ${values(Object.keys(LEAGUES))} }
  ?team p:P118/ps:P118 ?league ; p:P115 ?st .
  ?st ps:P115 ?venue ; wikibase:rank ?rank .
  FILTER(?rank != wikibase:DeprecatedRank)
  FILTER NOT EXISTS { ?team wdt:P3450 [] }
  OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end }
  OPTIONAL { ?team wdt:P576 ?dissolved } OPTIONAL { ?team wdt:P17 ?teamCountry }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
}`

const venueQuery = (ids) => `
SELECT ?venue ?venueLabel ?coord ?cap ?opened ?inception ?closed ?demolished ?img ?article ?cityLabel ?country WHERE {
  VALUES ?venue { ${values(ids)} }
  OPTIONAL { ?venue wdt:P625 ?coord } OPTIONAL { ?venue wdt:P1083 ?cap }
  OPTIONAL { ?venue wdt:P1619 ?opened } OPTIONAL { ?venue wdt:P571 ?inception }
  OPTIONAL { ?venue wdt:P3999 ?closed } OPTIONAL { ?venue wdt:P576 ?demolished }
  OPTIONAL { ?venue wdt:P18 ?img } OPTIONAL { ?venue wdt:P131 ?city }
  OPTIONAL { ?venue wdt:P17 ?country }
  OPTIONAL { ?article schema:about ?venue ; schema:isPartOf <https://en.wikipedia.org/> }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
}`

// US states, Canadian provinces, and the District of Columbia.
const regionQuery = (ids) => `
SELECT DISTINCT ?venue ?regionLabel WHERE {
  VALUES ?venue { ${values(ids)} }
  ?venue wdt:P131* ?region .
  { ?region wdt:P31 wd:Q35657 } UNION { ?region wdt:P31 wd:Q11828004 } UNION { VALUES ?region { wd:Q61 } }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
}`

// Photo credits rarely change, so even a refresh only asks for files not seen before.
async function photoCredits(names) {
  const p = file('data', 'cache', 'photos.json')
  const known = existsSync(p) ? await readJson(p) : {}
  const missing = names.filter((n) => !(n in known))
  if (missing.length) {
    const found = await commonsImages(missing)
    for (const n of missing) known[n] = found[n] ?? null
    await mkdir(path.dirname(p), { recursive: true })
    await writeFile(p, JSON.stringify(known, null, 1))
  }
  return known
}

async function commonsImages(names) {
  const out = {}
  for (let i = 0; i < names.length; i += 50) {
    if (i) await sleep(1)
    const { query } = await post('https://commons.wikimedia.org/w/api.php', {
      action: 'query',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: '960',
      iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl',
      titles: names.slice(i, i + 50).map((n) => `File:${n}`).join('|'),
      redirects: '1',
      format: 'json',
      formatversion: '2',
    })
    const renamed = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map((r) => [r.from, r.to]))
    const pages = new Map(query.pages.map((p) => [p.title, p.imageinfo?.[0]]))
    for (const name of names.slice(i, i + 50)) {
      let title = `File:${name}`
      while (renamed.has(title)) title = renamed.get(title)
      const info = pages.get(title)
      if (!info) continue
      const meta = info.extmetadata ?? {}
      out[name] = {
        src: info.thumburl.split('?')[0],
        page: info.descriptionurl,
        credit: plainText(meta.Artist?.value) || 'Unknown author',
        license: meta.LicenseShortName?.value ?? null,
        licenseUrl: meta.LicenseUrl?.value ?? null,
      }
    }
  }
  return out
}

const plainText = (html = '') =>
  html
    .replace(/<(style|script)[\s\S]*?<\/\1>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90)

// Commons file name from either a Special:FilePath URL or an upload.wikimedia.org thumb URL.
export function commonsName(url) {
  if (!url) return null
  const parts = url.split('?')[0].split('/')
  const thumb = parts.indexOf('thumb')
  const raw = thumb > -1 ? parts[thumb + 3] : parts.at(-1)
  return decodeURIComponent(raw).replace(/_/g, ' ')
}

// --- merging ----------------------------------------------------------------

const slugify = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/['’.]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function group(rows) {
  const out = new Map()
  for (const row of rows) {
    if (!out.has(row.venue)) out.set(row.venue, {})
    const venue = out.get(row.venue)
    for (const [k, v] of Object.entries(row)) (venue[k] ??= new Set()).add(v)
  }
  return new Map([...out].map(([uri, v]) => [qid(uri), v]))
}

const near = (a, b) => (a ?? 9999) === (b ?? 9999) || Math.abs((a ?? 9999) - (b ?? 9999)) <= 1
const sameStay = (a, b) => near(a.start, b.start) && near(a.end, b.end)

function wikidataTenancies(rows) {
  const seen = new Set()
  const out = []
  for (const r of rows) {
    if (r.teamCountry && !COUNTRIES[qid(r.teamCountry)]) continue
    if (/\bseason$/.test(r.teamLabel)) continue
    const t = {
      venue: qid(r.venue),
      team: r.teamLabel,
      league: LEAGUES[qid(r.league)],
      start: year(r.start),
      end: year(r.end) ?? year(r.dissolved),
    }
    const key = Object.values(t).join('|')
    if (!seen.has(key)) seen.add(key), out.push(t)
  }
  return out
}

// The same stay can arrive twice, once under each name a franchise used.
function mergeOverlaps(tenancies) {
  const out = []
  for (const t of tenancies) {
    const twin = out.find((o) => o.team === t.team && o.league === t.league && o.venue === t.venue &&
      (o.start ?? 0) <= (t.end ?? 9999) && (t.start ?? 0) <= (o.end ?? 9999))
    if (!twin) {
      out.push({ ...t })
      continue
    }
    twin.start = Math.min(twin.start ?? t.start ?? 9999, t.start ?? twin.start ?? 9999)
    if (twin.start === 9999) twin.start = null
    twin.end = twin.end === null || t.end === null ? null : Math.max(twin.end, t.end)
  }
  return out
}

/** What a franchise was called when it left a venue. Each entry is [name, last year used]. */
const nameAt = (eras, end) => (end === null ? undefined : eras?.find(([, last]) => end <= last)?.[0])

export async function build() {
  const overrides = await readJson(file('data', 'overrides.json'))
  const hand = await readJson(file('data', 'data.geojson'))
  const history = await readJson(file('data', 'team-history.json'))

  const tenancyRows = await cached('tenancies', () => sparql(tenancyQuery))
  let tenancies = wikidataTenancies(tenancyRows)

  const ids = [...new Set([
    ...tenancies.map((t) => t.venue),
    ...Object.keys(overrides.venues),
    ...overrides.tenancies.map((t) => t.venue),
    ...history.stays.map((t) => t.venue),
  ])].sort()
  const venueRows = await cached('venues', () => sparql(venueQuery(ids)))
  const regionRows = await cached('regions', () => sparql(regionQuery(ids)))
  const venues = group(venueRows)
  const regions = group(regionRows)

  // Match hand-made records to Wikidata items through their Wikipedia link.
  const byArticle = new Map()
  for (const [id, v] of venues) for (const a of v.article ?? []) byArticle.set(decodeURIComponent(a), id)
  const handById = new Map()
  const warnings = []
  for (const f of hand) {
    const id = overrides.handRecords?.[f.properties.id] ?? byArticle.get(decodeURIComponent(f.properties.wikipediaUrl))
    if (id) handById.set(id, f)
    else warnings.push(`no Wikidata match for hand record ${f.properties.id} (${f.properties.name})`)
  }

  // Hand-made histories win at their venue. Wikidata only adds stays they don't already cover.
  for (const [id, f] of handById) {
    const own = (f.properties.history ?? []).map((h) => ({
      venue: id, team: h.team, league: h.league, start: h.startYear, end: h.endYear,
    }))
    const extra = tenancies.filter((t) => t.venue === id &&
      !own.some((o) => o.team === t.team || sameStay(o, t)))
    tenancies = [...tenancies.filter((t) => t.venue !== id), ...own, ...extra]
  }

  const matches = (rule, t) => rule.team === t.team &&
    (!rule.venue || rule.venue === t.venue) && (!rule.league || rule.league === t.league)
  const unused = [...overrides.ignore, ...overrides.tenancies.filter((o) => !o.add)]
    .filter((rule) => !tenancies.some((t) => matches(rule, t)))
  for (const rule of unused) warnings.push(`override no longer matches anything: ${rule.team} @ ${rule.venue}`)
  tenancies = tenancies.filter((t) =>
    !overrides.ignore.some((r) => matches(r, t)) && !overrides.tenancies.some((r) => matches(r, t)))
  for (const { venue, team, league, start, end } of overrides.tenancies)
    tenancies.push({ venue, team, league, start: start ?? null, end: end ?? null })

  // Fold separately listed eras into one franchise, then add the stays Wikidata lacks.
  tenancies = tenancies.map((t) => ({ ...t, team: history.sameTeam[t.league]?.[t.team] ?? t.team }))
  tenancies = tenancies.filter((t) =>
    !history.stays.some((s) => s.team === t.team && s.league === t.league && s.venue === t.venue))
  tenancies.push(...history.stays)
  tenancies = mergeOverlaps(tenancies)

  const drafts = []
  for (const [id, v] of venues) {
    const first = (k) => [...(v[k] ?? [])][0]
    const tenants = tenancies.filter((t) => t.venue === id)
      .map(({ team, league, start, end }) => {
        const name = nameAt(history.names[league]?.[team], end)
        return { team, ...(name && name !== team && { name }), league, start, end }
      })
      .sort((a, b) => (b.end ?? 9999) - (a.end ?? 9999) || (a.start ?? 0) - (b.start ?? 0))
    if (!tenants.some((t) => MAJOR.has(t.league))) continue

    const h = handById.get(id)
    const p = h?.properties
    const fix = overrides.venues[id]?.set ?? {}
    const caps = [...(v.cap ?? [])].map(Number)
    const point = first('coord')?.match(/-?[\d.]+/g)?.map(Number)
    const cities = [...(v.cityLabel ?? [])].filter((c) => !/^Q\d+$/.test(c))
    const venue = {
      name: p?.name ?? first('venueLabel'),
      city: p?.city ?? cities.find((c) => !/ County$/.test(c)) ?? cities[0] ?? null,
      region: p?.state ?? [...(regions.get(id)?.regionLabel ?? [])][0] ?? null,
      country: p?.country ?? COUNTRIES[qid(first('country'))] ?? null,
      capacity: p?.capacity ?? (caps.length ? Math.max(...caps) : null),
      opened: p?.openedYear ?? year(first('opened')) ?? year(first('inception')),
      closed: year(first('closed')) ?? year(first('demolished')),
      surface: p?.surfaceType ?? null,
      roof: p?.roofType ?? null,
      formerNames: (p?.formerNames ?? []).map((n) => ({ name: n.name, start: n.startYear, end: n.endYear })),
      wikipedia: p?.wikipediaUrl ?? first('article') ?? null,
      photo: commonsName(p?.image) ?? commonsName(first('img')),
      coordinates: h?.geometry.coordinates ?? point ?? null,
      ...(overrides.cities[id] && { city: overrides.cities[id] }),
      ...fix,
    }
    venue.metro = overrides.metros[`${venue.city}, ${venue.region}`] ?? venue.city
    if (!venue.coordinates) {
      warnings.push(`dropped ${venue.name} (${id}): no coordinates`)
      continue
    }
    const active = tenants.filter((t) => t.end === null && MAJOR.has(t.league))
    const order = Object.values(LEAGUES)
    const leagues = (list) => order.filter((l) => list.some((t) => t.league === l))
    drafts.push({
      id, ...venue, tenants,
      current: active.length > 0,
      leagues: leagues(tenants),
      currentLeagues: leagues(active),
    })
  }

  const names = [...new Set(drafts.map((d) => d.photo).filter(Boolean))].sort()
  const photos = await photoCredits(names)
  const slugs = new Map()
  for (const d of drafts) slugs.set(slugify(d.name), (slugs.get(slugify(d.name)) ?? 0) + 1)

  const features = drafts
    .sort((a, b) => a.name.localeCompare(b.name) || (b.opened ?? 0) - (a.opened ?? 0))
    .map(({ coordinates, photo, ...d }) => {
      const base = slugify(d.name)
      const slug = slugs.get(base) > 1 ? `${base}-${d.opened ?? d.id.toLowerCase()}` : base
      return {
        type: 'Feature',
        properties: { slug, ...d, photo: photos[photo] ?? null },
        geometry: { type: 'Point', coordinates: coordinates.map((n) => Number(n.toFixed(5))) },
      }
    })
  return { collection: { type: 'FeatureCollection', features }, warnings }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { collection, warnings } = await build()
  await mkdir(file('public'), { recursive: true })
  await writeFile(file('public', 'stadiums.geojson'), JSON.stringify(collection))
  const all = collection.features.map((f) => f.properties)
  console.log(`${all.length} venues: ${all.filter((v) => v.current).length} current, ${all.filter((v) => !v.current).length} former`)
  for (const key of ['photo', 'capacity', 'opened', 'region', 'city', 'wikipedia'])
    console.log(`  missing ${key}: ${all.filter((v) => !v[key]).length}`)
  for (const w of warnings) console.warn(`warning: ${w}`)
}
