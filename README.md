# Stadium Explorer

A map of where teams in seven North American leagues play now, and where they used to: NFL, MLB, NBA, NHL, MLS, WNBA and NWSL.

**[Open the live site](https://d-kilc.github.io/stadium-explorer/)**

Search by stadium, team or city, filter by league, switch between current and former homes, and open any venue for its photo, facts and list of past tenants. Every venue has its own link. Pins are split into one section per league, so shared arenas stand out.

## Why there is a data pipeline

I started this by typing stadium records by hand and stopped after 30 ballparks. A script now builds the dataset of more than 300 venues in three layers:

1. **Wikidata** supplies teams, home venues, dates and coordinates.
2. **The original hand-made records** take priority at their 30 ballparks.
3. **A corrections file** fixes mistakes in either one.

Wikidata alone wasn't enough. It still had the Texas Rangers in their old ballpark, for example, and the Superdome opening in 2006. The tests check team counts for every league, one current home per team, and that no team arrives before its building opened.

[docs/data.md](docs/data.md) covers the file formats, how to fix a mistake and the known gaps.

## Run it

You need Node 22 or later. There are no API keys to set up.

```sh
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Starts the development server |
| `npm run build` | Type-checks and builds the static site into `dist/` |
| `npm test` | Checks the dataset |
| `npm run data` | Rebuilds `public/stadiums.geojson` from cached sources |
| `npm run data:refresh` | Queries Wikidata again, then rebuilds |

## How it's organized

| Path | What's there |
|---|---|
| `src/App.tsx` | Page state: filters, sorting, the selected venue and its link |
| `src/venues.ts` | Venue types, loading, search, filtering and sorting |
| `src/MapView.tsx` | The MapLibre map, clusters and pins |
| `src/pins.ts` | Draws the map pins on a canvas |
| `src/VenueList.tsx`, `src/VenueDetail.tsx` | The list with its filters, and the page for one venue |
| `scripts/build-data.mjs` | The data pipeline |
| `scripts/data.test.mjs` | Dataset tests |
| `data/` | Hand-made records, corrections and cached Wikidata results |

It uses React, TypeScript, Vite and MapLibre GL, with no backend. Every push to `main` runs the tests, builds the site and publishes it to GitHub Pages.

An earlier version, built with Next.js and Mapbox, is in the commit history.

## Credits

Data from [Wikidata](https://www.wikidata.org/) (CC0). Photos from Wikimedia Commons, credited on each venue. Map tiles from [OpenFreeMap](https://openfreemap.org/), © OpenMapTiles, data from OpenStreetMap.
