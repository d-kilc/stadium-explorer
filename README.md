# Stadium Explorer

A map of where teams in seven North American leagues play now, where they used to, and the routes they took between cities. It covers the NFL, MLB, NBA, NHL, MLS, WNBA and NWSL.

**[Open the live site](https://d-kilc.github.io/stadium-explorer/)**

[![The map, with the Sacramento Kings' route from Rochester to Cincinnati, Kansas City and Sacramento](public/preview.jpg)](https://d-kilc.github.io/stadium-explorer/)

- **Follow a team.** Pick one of the 47 teams that changed cities and its route draws across the map, first home to last.
- **Open a stadium.** See its photo, facts, and everyone who has played there under the name they used at the time.
- **Narrow it down.** Search by stadium, team or city, including old names like "Seattle SuperSonics". Filter by league, by opening year, and by current or former homes.
- **Share it.** Every stadium and team has its own link.

Pins are split into one section per league, so shared arenas stand out. Filled pins are current homes and thin rings are former ones. There is a light and a dark version, and everything in the lists works from the keyboard.

## Why there is a data pipeline

I started this by typing stadium records by hand and stopped after 30 ballparks. A script now builds the dataset of nearly 400 venues in four layers:

1. **Wikidata** supplies teams, home venues, dates and coordinates.
2. **The original hand-made records** take priority at their 30 ballparks.
3. **A team history file** adds former homes that Wikidata lacks, and what each team was called there.
4. **A corrections file** fixes mistakes in any of them.

Wikidata alone wasn't enough. It still had the Texas Rangers in their old ballpark, for example, and the Superdome opening in 2006. It had no record of the Dodgers in Brooklyn at all. The tests check team counts for every league, one current home per team, that no team arrives before its building opened, and that well-known relocations come out in the right order.

[docs/data.md](docs/data.md) covers the file formats, how to fix a mistake and the known gaps.

## Run it

You need Node 22.18 or later. There are no API keys to set up.

```sh
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Starts the development server |
| `npm run build` | Type-checks and builds the static site into `dist/` |
| `npm test` | Checks the dataset and the routes |
| `npm run data` | Rebuilds `public/stadiums.geojson` from cached sources |
| `npm run data:refresh` | Queries Wikidata again, then rebuilds |

## How it's organized

| Path | What's there |
|---|---|
| `src/App.tsx` | Page state and layout: search, filters, and what is open |
| `src/route.ts` | Page links, Back, and returning to where you were |
| `src/venues.ts` | Venue types, loading, search, filtering and sorting |
| `src/journeys.ts` | Works out each team's homes, moves and route from the venue list |
| `src/MapView.tsx` | The MapLibre map: pins, routes, labels and camera |
| `src/basemap.ts`, `src/pins.ts` | The map's own style, and the pins drawn on a canvas |
| `src/theme.ts` | Every color, in light and dark |
| `src/Home.tsx`, `src/TeamList.tsx`, `src/VenueList.tsx` | The panel's lists and search results |
| `src/TeamDetail.tsx`, `src/VenueDetail.tsx` | The panel for one team or one stadium |
| `src/Dock.tsx` | The opening-year slider and league filters |
| `scripts/build-data.mjs` | The data pipeline |
| `scripts/*.test.mjs` | Dataset and route tests |
| `data/` | Hand-made records, team history, corrections and cached Wikidata results |

[DESIGN.md](DESIGN.md) describes the look and the rules behind it.

It uses React, TypeScript, Vite and MapLibre GL, with no backend. Every push to `main` runs the tests, builds the site and publishes it to GitHub Pages.

An earlier version, built with Next.js and Mapbox, is in the commit history.

## Credits

Data from [Wikidata](https://www.wikidata.org/) (CC0), with former homes and dates checked against [Wikipedia](https://en.wikipedia.org/). Photos from Wikimedia Commons, credited on each venue. Map tiles from [OpenFreeMap](https://openfreemap.org/), © OpenMapTiles, data from OpenStreetMap.
