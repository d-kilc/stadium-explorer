import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl'
import { colorsOf, type Theme } from './theme'

const REGULAR = ['Noto Sans Regular']
export const BOLD = ['Noto Sans Bold']

const byZoom = (...stops: number[]) =>
  ['interpolate', ['exponential', 1.5], ['zoom'], ...stops] as unknown as ExpressionSpecification

const roads = (id: string, classes: string[], minzoom: number, width: ExpressionSpecification): LayerSpecification => ({
  id,
  type: 'line',
  source: 'base',
  'source-layer': 'transportation',
  minzoom,
  filter: ['in', ['get', 'class'], ['literal', classes]],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-width': width },
})

/** A quiet map of our own: land, water and state lines, with streets only once you are close. */
const LAYERS: LayerSpecification[] = [
  { id: 'land', type: 'background' },
  { id: 'park', type: 'fill', source: 'base', 'source-layer': 'park', minzoom: 9 },
  { id: 'water', type: 'fill', source: 'base', 'source-layer': 'water', filter: ['!=', ['get', 'brunnel'], 'tunnel'] },
  { id: 'building', type: 'fill', source: 'base', 'source-layer': 'building', minzoom: 13 },
  roads('road-minor', ['minor', 'service', 'track'], 13, byZoom(13, 0.6, 18, 10)),
  roads('road-middle', ['secondary', 'tertiary'], 11, byZoom(11, 0.6, 18, 16)),
  roads('road-main', ['motorway', 'trunk', 'primary'], 7, byZoom(7, 0.5, 12, 2.4, 18, 22)),
  {
    id: 'state',
    type: 'line',
    source: 'base',
    'source-layer': 'boundary',
    filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
    paint: { 'line-width': byZoom(3, 0.9, 8, 1.6) },
  },
  {
    id: 'country',
    type: 'line',
    source: 'base',
    'source-layer': 'boundary',
    filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
    paint: { 'line-width': byZoom(3, 1.2, 8, 2) },
  },
  {
    id: 'street-names',
    type: 'symbol',
    source: 'base',
    'source-layer': 'transportation_name',
    minzoom: 13,
    layout: {
      'symbol-placement': 'line',
      'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
      'text-font': REGULAR,
      'text-size': 11,
    },
  },
  {
    id: 'town-names',
    type: 'symbol',
    source: 'base',
    'source-layer': 'place',
    minzoom: 5.5,
    maxzoom: 14,
    filter: [
      'match', ['get', 'class'],
      'city', true,
      'town', ['>=', ['zoom'], 9],
      ['suburb', 'village'], ['>=', ['zoom'], 11.5],
      false,
    ],
    layout: {
      'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
      'text-font': REGULAR,
      'text-size': ['match', ['get', 'class'], 'city', 13, 11.5],
      'text-max-width': 8,
      'symbol-sort-key': ['get', 'rank'],
    },
  },
]

/** Theme colours by layer. Switching theme replays these, so the map fades from day to night. */
export function basePaint(theme: Theme): Record<string, Record<string, string | number>> {
  const c = colorsOf(theme)
  const label = { 'text-color': c.muted, 'text-halo-color': c.land, 'text-halo-width': 1.4 }
  return {
    land: { 'background-color': c.land },
    park: { 'fill-color': c.park },
    water: { 'fill-color': c.sea },
    building: { 'fill-color': c.building },
    'road-minor': { 'line-color': c.road },
    'road-middle': { 'line-color': c.road },
    'road-main': { 'line-color': c.road },
    state: { 'line-color': c.line },
    country: { 'line-color': c.country },
    'street-names': label,
    'town-names': label,
  }
}

export function mapStyle(theme: Theme): StyleSpecification {
  const paint = basePaint(theme)
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { base: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    layers: LAYERS.map((l) => ({ ...l, paint: { ...l.paint, ...paint[l.id] } }) as LayerSpecification),
  }
}
