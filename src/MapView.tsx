import { useEffect, useRef, useState } from 'react'
import { AttributionControl, type GeoJSONSource, Map as MapLibre, NavigationControl, Popup, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { drawPin, pinId } from './pins'
import { shownLeagues, type Venue } from './venues'

setWorkerUrl(workerUrl)

const STYLE = 'https://tiles.openfreemap.org/styles/positron'
const HOME: [[number, number], [number, number]] = [[-124.5, 25], [-67, 50.5]]
const FONT = ['Noto Sans Bold']

const toGeoJson = (venues: Venue[]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: venues.map((v) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: v.lngLat },
    properties: { slug: v.slug, name: v.name, pin: pinId(shownLeagues(v), v.current), rank: v.current ? 1 : 0 },
  })),
})

interface Props {
  venues: Venue[]
  visible: Venue[]
  selected: Venue | null
  onSelect: (slug: string) => void
}

export default function MapView({ venues, visible, selected, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibre | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const select = useRef(onSelect)
  select.current = onSelect

  useEffect(() => {
    let m: MapLibre
    try {
      m = new MapLibre({
        container: container.current!,
        style: STYLE,
        bounds: HOME,
        fitBoundsOptions: { padding: 24 },
        minZoom: 2,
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
    m.addControl(new AttributionControl({ compact: true }), 'bottom-right')
    m.addControl(new NavigationControl({ showCompass: false }), 'top-right')

    const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 14, className: 'pin-label' })

    m.on('load', () => {
      // On small screens the expanded credit line hides the map; it stays one tap away.
      if (m.getContainer().clientWidth < 640)
        m.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
      m.setPaintProperty('background', 'background-color', '#eef1ec')
      m.setPaintProperty('water', 'fill-color', '#cbd8d8')

      for (const v of venues) {
        const id = pinId(shownLeagues(v), v.current)
        if (!m.hasImage(id)) m.addImage(id, drawPin(shownLeagues(v), v.current), { pixelRatio: 2 })
      }

      const empty = toGeoJson([])
      m.addSource('venues', { type: 'geojson', data: empty, cluster: true, clusterRadius: 34, clusterMaxZoom: 9 })
      m.addSource('selected', { type: 'geojson', data: empty })

      m.addLayer({
        id: 'clusters',
        type: 'circle',
        source: 'venues',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#14402e',
          'circle-radius': ['step', ['get', 'point_count'], 13, 5, 16, 12, 20],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      })
      m.addLayer({
        id: 'cluster-count',
        type: 'symbol',
        source: 'venues',
        filter: ['has', 'point_count'],
        layout: { 'text-field': ['get', 'point_count'], 'text-font': FONT, 'text-size': 13, 'text-allow-overlap': true },
        paint: { 'text-color': '#ffffff' },
      })
      m.addLayer({
        id: 'pins',
        type: 'symbol',
        source: 'venues',
        filter: ['!', ['has', 'point_count']],
        layout: {
          'icon-image': ['get', 'pin'],
          'icon-allow-overlap': true,
          'symbol-sort-key': ['get', 'rank'],
        },
      })
      m.addLayer({
        id: 'pin-names',
        type: 'symbol',
        source: 'venues',
        minzoom: 9,
        filter: ['!', ['has', 'point_count']],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': FONT,
          'text-size': 12,
          'text-anchor': 'top',
          'text-offset': [0, 1.1],
          'text-max-width': 9,
        },
        paint: { 'text-color': '#10261c', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 },
      })
      m.addLayer({
        id: 'selected-halo',
        type: 'circle',
        source: 'selected',
        paint: {
          'circle-radius': 20,
          'circle-color': '#ffffff',
          'circle-stroke-color': '#14402e',
          'circle-stroke-width': 3,
        },
      })
      m.addLayer({
        id: 'selected-pin',
        type: 'symbol',
        source: 'selected',
        layout: { 'icon-image': ['get', 'pin'], 'icon-allow-overlap': true },
      })

      m.on('click', 'pins', (e) => {
        const slug = e.features?.[0]?.properties.slug
        if (slug) select.current(slug)
      })
      m.on('click', 'clusters', async (e) => {
        const feature = e.features?.[0]
        if (!feature) return
        const zoom = await m
          .getSource<GeoJSONSource>('venues')!
          .getClusterExpansionZoom(feature.properties.cluster_id)
        m.easeTo({ center: (feature.geometry as GeoJSON.Point).coordinates as [number, number], zoom: zoom + 0.3 })
      })
      for (const layer of ['pins', 'clusters']) {
        m.on('mouseenter', layer, () => (m.getCanvas().style.cursor = 'pointer'))
        m.on('mouseleave', layer, () => (m.getCanvas().style.cursor = ''))
      }
      m.on('mousemove', 'pins', (e) => {
        const feature = e.features?.[0]
        if (!feature) return
        popup
          .setLngLat((feature.geometry as GeoJSON.Point).coordinates as [number, number])
          .setText(feature.properties.name)
          .addTo(m)
      })
      m.on('mouseleave', 'pins', () => popup.remove())
      setReady(true)
    })

    return () => {
      m.remove()
      map.current = null
      setReady(false)
    }
  }, [venues])

  useEffect(() => {
    if (ready) map.current?.getSource<GeoJSONSource>('venues')?.setData(toGeoJson(visible))
  }, [ready, visible])

  useEffect(() => {
    if (!ready || !map.current) return
    map.current.getSource<GeoJSONSource>('selected')?.setData(toGeoJson(selected ? [selected] : []))
    if (selected)
      map.current.flyTo({ center: selected.lngLat, zoom: Math.max(map.current.getZoom(), 13), speed: 1.8, maxDuration: 2500 })
  }, [ready, selected])

  return (
    <div className="map">
      <div ref={container} className="map-canvas" role="region" aria-label="Map of stadiums" />
      {ready && !selected && (
        <button className="map-reset" onClick={() => map.current?.fitBounds(HOME, { padding: 24 })}>
          Show whole map
        </button>
      )}
      {failed && <p className="map-failed">The map needs WebGL, which this browser has turned off. The list still works.</p>}
    </div>
  )
}
