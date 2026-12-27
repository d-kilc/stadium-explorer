import { useEffect, useRef, useState } from 'react'
import {
  AttributionControl, type GeoJSONSource, type LngLatBoundsLike, Map as MapLibre, type MapMouseEvent, Marker, Popup,
  setWorkerUrl,
} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { basePaint, BOLD, mapStyle } from './basemap'
import Icon from './icons'
import { arc, type Journey, type Team } from './journeys'
import { drawPin, pinId } from './pins'
import { colorsOf, type Theme } from './theme'
import { shownLeagues, type Venue } from './venues'

setWorkerUrl(workerUrl)

const HOME: LngLatBoundsLike = [[-123.5, 25.2], [-68, 50]]
const THEMES: Theme[] = ['light', 'dark']
/** Closer than this, pins that still touch are opened instead of zoomed into. */
const CLOSE_UP = 10
/** Long enough to follow, short enough not to wait for. */
const FLIGHT = 1500

const collection = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features })

const venuePoints = (venues: Venue[]) =>
  collection(venues.map((v) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: v.lngLat },
    properties: {
      slug: v.slug,
      name: v.name,
      pin: pinId(shownLeagues(v), v.current),
      rank: (v.current ? 10 : 0) + shownLeagues(v).length,
    },
  })))

const lineOf = (coordinates: [number, number][], properties = {}): GeoJSON.Feature => ({
  type: 'Feature',
  geometry: { type: 'LineString', coordinates },
  properties,
})

const routeLines = (teams: Team[]) =>
  collection(teams.flatMap((team) =>
    team.moves.map(({ from, to, year }) =>
      lineOf(arc(from.venue.lngLat, to.venue.lngLat), {
        team: team.slug,
        name: team.name,
        note: `${from.venue.metro} to ${to.venue.metro}, ${year}`,
      }))))

/** The first part of a line, for drawing it a little at a time. */
function partOf(points: [number, number][], share: number) {
  if (share >= 1) return points
  const at = share * (points.length - 1)
  const i = Math.floor(at)
  const [a, b] = [points[i], points[i + 1]]
  return [...points.slice(0, i + 1), [a[0] + (b[0] - a[0]) * (at - i), a[1] + (b[1] - a[1]) * (at - i)] as [number, number]]
}

const boundsOf = (points: [number, number][]): LngLatBoundsLike => {
  const [lngs, lats] = [points.map((p) => p[0]), points.map((p) => p[1])]
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]]
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface Label {
  element: HTMLElement
  box: { width: number; height: number }
  lngLat: [number, number]
}

type Rect = [number, number, number, number]

/** Puts each place name on whichever side of its dot is still free, clear of the route and the panels. */
function arrangeLabels(map: MapLibre, labels: Label[], route: [number, number][], safe: Rect) {
  const path = route.map((p) => map.project(p))
  const dots = labels.map((l) => map.project(l.lngLat))
  const taken: Rect[] = dots.map((d) => [d.x - 9, d.y - 9, d.x + 9, d.y + 9])
  const overlap = (a: Rect, b: Rect) =>
    Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
  labels.forEach(({ element, box: { width: w, height: h } }, i) => {
    const { x, y } = dots[i]
    const sides: [string, Rect][] = [
      ['below', [x - w / 2, y + 12, x + w / 2, y + 12 + h]],
      ['above', [x - w / 2, y - 12 - h, x + w / 2, y - 12]],
      ['right', [x + 14, y - h / 2, x + 14 + w, y + h / 2]],
      ['left', [x - 14 - w, y - h / 2, x - 14, y + h / 2]],
    ]
    const cost = (r: Rect) =>
      taken.reduce((sum, t, j) => (j === i ? sum : sum + overlap(r, t)), 0) +
      path.filter((p) => p.x > r[0] && p.x < r[2] && p.y > r[1] && p.y < r[3]).length * 40 +
      ((r[2] - r[0]) * (r[3] - r[1]) - overlap(r, safe)) * 3
    const best = sides.reduce((a, b) => (cost(b[1]) < cost(a[1]) ? b : a))
    element.dataset.side = best[0]
    taken.push(best[1])
  })
}

interface Props {
  venues: Venue[]
  visible: Venue[]
  selected: Venue | null
  /** Ringed on the map while its row is pointed at. */
  hinted: Venue | null
  /** Teams whose routes are drawn faintly in the background. */
  routes: Team[]
  hintedTeam: string | null
  journey: Journey | null
  /** True when the journey is the subject, so the map should frame it. */
  following: boolean
  theme: Theme
  panelOpen: boolean
  onVenue: (slug: string) => void
  onTeam: (slug: string) => void
}

export default function MapView(props: Props) {
  const { venues, visible, selected, hinted, routes, hintedTeam, journey, following, theme, panelOpen } = props
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibre | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const latest = useRef(props)
  latest.current = props
  /** Where the visitor left the overview, so Back can return them to it. */
  const overview = useRef<{ center: [number, number]; zoom: number } | null>(null)
  const wasHome = useRef(true)

  /** The part of the map not covered by the panel, search and slider. */
  const padding = () => {
    const { clientWidth: w, clientHeight: h } = container.current!
    if (w <= 820) return { top: 128, right: 14, bottom: h * 0.46 + 14, left: 14 }
    return { top: 104, right: latest.current.panelOpen ? 408 : 56, bottom: 136, left: 90 }
  }
  const showWhole = (animate = true) => map.current?.fitBounds(HOME, { padding: padding(), duration: FLIGHT, animate: animate && !calm() })

  useEffect(() => {
    let m: MapLibre
    try {
      m = new MapLibre({
        container: container.current!,
        style: mapStyle(latest.current.theme),
        bounds: HOME,
        fitBoundsOptions: { padding: padding() },
        minZoom: 1,
        maxZoom: 18,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      })
    } catch {
      setFailed(true)
      return
    }
    map.current = m
    m.touchZoomRotate.disableRotation()
    m.keyboard.disableRotation()
    const small = m.getContainer().clientWidth <= 820
    m.addControl(new AttributionControl({ compact: small }), small ? 'top-left' : 'bottom-right')

    const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 12, className: 'tip', maxWidth: '260px' })

    m.on('load', () => {
      // On small screens the expanded credit line hides the map; it stays one tap away.
      m.getContainer().querySelector('.maplibregl-ctrl-attrib.maplibregl-compact')?.classList.remove('maplibregl-compact-show')

      for (const v of venues) {
        const leagues = shownLeagues(v)
        for (const t of THEMES) {
          const id = `${t}-${pinId(leagues, v.current)}`
          if (!m.hasImage(id)) m.addImage(id, drawPin(leagues, v.current, t), { pixelRatio: 3 })
        }
      }

      const empty = collection([])
      for (const id of ['venues', 'selected', 'routes', 'journey']) m.addSource(id, { type: 'geojson', data: empty, tolerance: 0.1 })

      const round = { 'line-cap': 'round', 'line-join': 'round' } as const
      m.addLayer({ id: 'routes', type: 'line', source: 'routes', layout: round, paint: { 'line-width': 1.2 } }, 'town-names')
      m.addLayer({ id: 'routes-hint', type: 'line', source: 'routes', layout: round, filter: ['==', ['get', 'team'], ''], paint: { 'line-width': 2.6 } }, 'town-names')
      m.addLayer({ id: 'routes-hit', type: 'line', source: 'routes', maxzoom: 9, paint: { 'line-width': 12, 'line-opacity': 0 } }, 'town-names')
      m.addLayer({ id: 'halo', type: 'circle', source: 'selected', paint: { 'circle-radius': 17, 'circle-stroke-width': 3 } })
      const icon = {
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.42, 4, 0.58, 7, 0.85, 11, 1.1],
        'symbol-sort-key': ['get', 'rank'],
      } as const
      m.addLayer({ id: 'pins', type: 'symbol', source: 'venues', layout: icon as never })
      m.addLayer({ id: 'selected-pin', type: 'symbol', source: 'selected', layout: { ...icon, 'icon-size': 1.1 } as never })
      m.addLayer({
        id: 'pin-names',
        type: 'symbol',
        source: 'venues',
        minzoom: 9,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': BOLD,
          'text-size': 12.5,
          'text-anchor': 'top',
          'text-offset': [0, 1.2],
          'text-max-width': 9,
        },
        paint: { 'text-halo-width': 1.6 },
      })
      m.addLayer({
        id: 'selected-name',
        type: 'symbol',
        source: 'selected',
        layout: {
          'text-field': ['get', 'name'],
          'text-font': BOLD,
          'text-size': 14,
          'text-anchor': 'top',
          'text-offset': [0, 1.6],
          'text-allow-overlap': true,
        },
        paint: { 'text-halo-width': 2 },
      })
      m.addLayer({ id: 'journey-edge', type: 'line', source: 'journey', layout: round, paint: { 'line-width': 9 } })
      m.addLayer({ id: 'journey', type: 'line', source: 'journey', layout: round, paint: { 'line-width': 4 } })

      const pinsAt = ({ point: { x, y } }: MapMouseEvent, reach: number) => {
        const found = new Map(
          m.queryRenderedFeatures([[x - reach, y - reach], [x + reach, y + reach]], { layers: ['pins', 'selected-pin'] })
            .map((f) => [f.properties.slug as string, f]),
        )
        return [...found.values()]
      }
      const routesAt = (e: MapMouseEvent) => m.queryRenderedFeatures(e.point, { layers: ['routes-hit'] })
      const pointOf = (f: GeoJSON.Feature) => (f.geometry as GeoJSON.Point).coordinates as [number, number]

      m.on('click', (e) => {
        const pins = pinsAt(e, 5)
        if (pins.length > 1 && m.getZoom() < CLOSE_UP) {
          const span = boundsOf(pins.map(pointOf))
          m.fitBounds(span, { padding: padding(), maxZoom: Math.max(CLOSE_UP + 0.5, m.getZoom() + 2), duration: FLIGHT, animate: !calm() })
        } else if (pins.length) latest.current.onVenue(pins[0].properties.slug)
        else {
          const [route] = routesAt(e)
          if (route) latest.current.onTeam(route.properties.team)
        }
      })

      const tip = (at: [number, number], title: string, note?: string) => {
        const body = document.createElement('div')
        body.append(Object.assign(document.createElement('strong'), { textContent: title }))
        if (note) body.append(Object.assign(document.createElement('span'), { textContent: note }))
        popup.setLngLat(at).setDOMContent(body).addTo(m)
      }
      const point = (team: string) => m.setFilter('routes-hint', ['==', ['get', 'team'], team])
      m.on('mousemove', (e) => {
        const pins = pinsAt(e, 2)
        const [route] = pins.length ? [] : routesAt(e)
        m.getCanvas().style.cursor = pins.length || route ? 'pointer' : ''
        point(route?.properties.team ?? latest.current.hintedTeam ?? '')
        if (pins.length) {
          const more = pins.length - 1
          tip(pointOf(pins[0]), pins[0].properties.name, more ? `and ${more} more here` : undefined)
        } else if (route) tip([e.lngLat.lng, e.lngLat.lat], route.properties.name, route.properties.note)
        else popup.remove()
      })
      m.on('movestart', () => popup.remove())
      m.on('mouseout', () => {
        popup.remove()
        point(latest.current.hintedTeam ?? '')
      })
      setReady(true)
    })

    return () => {
      m.remove()
      map.current = null
      setReady(false)
    }
  }, [venues])

  useEffect(() => {
    const m = map.current
    if (!ready || !m) return
    const c = colorsOf(theme)
    const paint = {
      ...basePaint(theme),
      routes: { 'line-color': c.accent },
      'routes-hint': { 'line-color': c.accent, 'line-opacity': 0.75 },
      halo: { 'circle-color': c.land, 'circle-stroke-color': c.accent },
      'pin-names': { 'text-color': c.ink, 'text-halo-color': c.land },
      'selected-name': { 'text-color': c.ink, 'text-halo-color': c.land },
      'journey-edge': { 'line-color': c.land, 'line-opacity': 0.85 },
      journey: { 'line-color': c.accent },
    }
    for (const [layer, values] of Object.entries(paint))
      for (const [name, value] of Object.entries(values)) m.setPaintProperty(layer, name as never, value as never)
    for (const layer of ['pins', 'selected-pin'])
      m.setLayoutProperty(layer, 'icon-image', ['concat', `${theme}-`, ['get', 'pin']])
  }, [ready, theme])

  useEffect(() => {
    if (ready) map.current?.getSource<GeoJSONSource>('venues')?.setData(venuePoints(visible))
  }, [ready, visible])

  useEffect(() => {
    const ringed = selected ?? hinted
    if (!ready) return
    map.current?.getSource<GeoJSONSource>('selected')?.setData(venuePoints(ringed ? [ringed] : []))
    map.current?.setFilter('pin-names', ['!=', ['get', 'slug'], ringed?.slug ?? ''])
  }, [ready, selected, hinted])

  useEffect(() => {
    if (ready) map.current?.getSource<GeoJSONSource>('routes')?.setData(routeLines(routes))
  }, [ready, routes])

  useEffect(() => {
    if (ready) map.current?.setFilter('routes-hint', ['==', ['get', 'team'], hintedTeam ?? ''])
  }, [ready, hintedTeam])

  // Background routes step back while one team is being followed, and fade out up close.
  useEffect(() => {
    if (!ready) return
    const strength = following ? 0.1 : 0.3
    map.current?.setPaintProperty('routes', 'line-opacity', ['interpolate', ['linear'], ['zoom'], 6, strength, 9, 0])
  }, [ready, following])

  // The route names its own cities, so the map's town names wait until you zoom in.
  useEffect(() => {
    if (ready)
      map.current?.setPaintProperty('town-names', 'text-opacity', journey ? ['interpolate', ['linear'], ['zoom'], 8.5, 0, 9.5, 1] : 1)
  }, [ready, journey])

  // The same goes for other stadiums while a team is being followed.
  useEffect(() => {
    if (ready)
      map.current?.setPaintProperty('pin-names', 'text-opacity', following ? ['interpolate', ['linear'], ['zoom'], 12, 0, 12.5, 1] : 1)
  }, [ready, following])

  useEffect(() => {
    const m = map.current
    if (!ready || !m) return
    const home = !selected && !following
    const pad = padding()
    if (selected) {
      m.flyTo({
        center: selected.lngLat,
        zoom: Math.max(m.getZoom(), 13.5),
        offset: [(pad.left - pad.right) / 2, (pad.top - pad.bottom) / 2],
        duration: FLIGHT * 1.4,
        animate: !calm(),
      })
    } else if (following && journey) {
      // Leave room for the names beside the outermost stops.
      const side = container.current!.clientWidth > 820 ? 84 : 46
      m.fitBounds(boundsOf(journey.places.map((p) => p.venue.lngLat)), {
        padding: { ...pad, top: pad.top + 34, left: pad.left + side - 38, right: pad.right + side },
        maxZoom: 11,
        duration: FLIGHT,
        animate: !calm(),
      })
    } else if (!wasHome.current) {
      if (overview.current) m.flyTo({ ...overview.current, duration: FLIGHT, animate: !calm() })
      else showWhole()
    }
    wasHome.current = home
    if (!home) return
    const remember = () => {
      const { lng, lat } = m.getCenter()
      overview.current = { center: [lng, lat], zoom: m.getZoom() }
    }
    m.on('moveend', remember)
    return () => void m.off('moveend', remember)
    // The journey changes only with the team, so its slug stands in for it.
  }, [ready, selected, following, following && journey?.team.slug])

  // Draw the route leg by leg, naming each place as the line arrives.
  useEffect(() => {
    const m = map.current
    if (!ready || !m) return
    const source = m.getSource<GeoJSONSource>('journey')!
    if (!journey) {
      source.setData(collection([]))
      return
    }
    const { places, legs, team } = journey
    const labels: Label[] = []
    const markers = places.map((place, i) => {
      const element = document.createElement('button')
      element.className = 'stop'
      // The panel lists the same stops, so the keyboard goes there instead.
      element.tabIndex = -1
      element.setAttribute('aria-hidden', 'true')
      if (i === places.length - 1) element.dataset.last = ''
      const name = document.createElement('span')
      name.append(
        Object.assign(document.createElement('b'), { textContent: place.label }),
        Object.assign(document.createElement('i'), { textContent: place.years.join(', ') }),
      )
      element.append(name)
      element.onclick = (e) => {
        e.stopPropagation()
        if (latest.current.following) latest.current.onVenue(place.venue.slug)
        else latest.current.onTeam(team.slug)
      }
      const marker = new Marker({ element }).setLngLat(place.venue.lngLat).addTo(m)
      labels.push({ element, box: { width: name.offsetWidth, height: name.offsetHeight }, lngLat: place.venue.lngLat })
      return marker
    })
    const line = legs.flatMap((l) => l.points)
    const arrange = () => {
      const { clientWidth: w, clientHeight: h } = m.getContainer()
      const pad = padding()
      arrangeLabels(m, labels, line, [8, pad.top - 24, w - pad.right + (w > 820 ? 16 : 8), h - pad.bottom + 16])
    }
    arrange()
    m.on('moveend', arrange)

    const arrive = (progress: number) => {
      const shown = new Set(legs.length ? [legs[0].from] : places.map((_, i) => i))
      legs.forEach((leg, i) => progress >= i + 0.92 && shown.add(leg.to))
      labels.forEach(({ element }, i) => element.classList.toggle('on', shown.has(i)))
      source.setData(collection(
        legs.slice(0, Math.ceil(progress)).map((leg, i) => lineOf(partOf(leg.points, Math.min(1, progress - i)))),
      ))
    }

    let frame = 0
    if (calm() || !legs.length) arrive(legs.length)
    else {
      const perLeg = Math.min(900, 3200 / legs.length)
      const start = performance.now() + 350
      const step = (now: number) => {
        const at = Math.max(0, (now - start) / perLeg)
        const leg = Math.min(Math.floor(at), legs.length)
        const progress = leg >= legs.length ? legs.length : leg + 1 - (1 - (at - leg)) ** 3
        arrive(progress)
        if (progress < legs.length) frame = requestAnimationFrame(step)
      }
      arrive(0)
      frame = requestAnimationFrame(step)
    }
    return () => {
      cancelAnimationFrame(frame)
      m.off('moveend', arrange)
      for (const marker of markers) marker.remove()
    }
  }, [ready, journey])

  const zoom = (by: number) => map.current?.easeTo({ zoom: map.current.getZoom() + by, animate: !calm() })

  return (
    <div className="map" data-panel={panelOpen || undefined}>
      <div ref={container} className="map-canvas" role="region" aria-label="Map of stadiums and the routes teams took" />
      {ready && (
        <div className="zoom card" role="group" aria-label="Map view">
          <button aria-label="Zoom in" onClick={() => zoom(1)}><Icon name="plus" /></button>
          <button aria-label="Zoom out" onClick={() => zoom(-1)}><Icon name="minus" /></button>
          <button aria-label="Show whole map" title="Show whole map" onClick={() => showWhole()}><Icon name="whole" /></button>
        </div>
      )}
      {failed && (
        <p className="map-failed card">The map needs WebGL, which this browser has turned off. The list still works.</p>
      )}
    </div>
  )
}
