# The dataset

The site reads one file, `public/stadiums.geojson`. It is generated, so don't edit it by hand. `scripts/build-data.mjs` builds it from the files in `data/`.

## Sources, in order of priority

| Layer | File | What it holds |
|---|---|---|
| 1. Overrides | `data/overrides.json` | Corrections to any source below |
| 2. Team history | `data/team-history.json` | Former homes and dates Wikidata lacks, and past team names |
| 3. Hand-made records | `data/data.geojson` | The original 30 MLB ballparks, kept as first written, mistakes included |
| 4. Wikidata | `data/cache/*.json` | Teams, home venues, dates, coordinates, photo names |

Hand-made records are matched to Wikidata through their Wikipedia link. At those 30 venues the hand-made tenant list wins, and Wikidata only adds stays it doesn't already cover.

`data/cache/` is committed so that a build gives the same result offline and in CI. It also stores photo credits from Wikimedia Commons. Those rarely change, so a refresh only asks for photos it hasn't seen before.

## Fixing a mistake

1. Find the venue's Wikidata ID. It is the `id` field in `public/stadiums.geojson`.
2. Add an entry to `data/overrides.json`.
3. Run `npm run data`, then `npm test`.

If the entry introduces a venue that isn't in the cache yet, run `npm run data:refresh` instead.

### `cities`

Replaces a city name. Wikidata often gives a county, a neighborhood or only the state.

```json
"Q463345": "Dallas"
```

### `metros`

Names the metro area for a suburb. A team only counts as having moved when its metro area changes, so the Cowboys going from Irving to Arlington is not drawn as a route.

```json
"Irving, Texas": "Dallas"
```

### `venues`

Replaces any field on a venue.

```json
"Q756452": { "set": { "opened": 1975 }, "why": "Wikidata gives the 2006 reopening" }
```

### `tenancies`

Replaces every stay by that team at that venue. Leave `end` as `null` for a current home. Set `"add": true` when neither source has the stay yet; otherwise the build warns that the entry matches nothing.

```json
{ "team": "Buffalo Bills", "league": "NFL", "venue": "Q16251517", "start": 2026, "end": null, "why": "Moved in 2026", "add": true }
```

When a team moves, you need two entries: one that ends the old stay and one that adds the new one.

### `ignore`

Drops a team's stay at a venue, or everywhere if `venue` is left out. Used for planned moves and teams that haven't started playing.

## Team history

Wikidata is missing many former homes, and it files most past stays under a team's present name. `data/team-history.json` fills both gaps.

- **`stays`** adds a team's time at a venue. `team` is the present-day name. An entry replaces anything Wikidata or the hand-made records say about the same team at the same venue. After adding a venue that is new to the dataset, run `npm run data:refresh`.
- **`names`** lists what a team used to be called, as `[name, last year used]`, oldest first. The build picks the name from the year the team left a venue.
- **`sameTeam`** joins records that Wikidata keeps apart, such as the Montreal Expos and the Washington Nationals.

Most stays come from Wikipedia's lists of former venues, linked at the top of the file. Start years for current homes, WNBA and NWSL stays, and all past names were checked against the team and venue pages on Wikipedia in December 2026.

## Fields in `stadiums.geojson`

| Field | Meaning |
|---|---|
| `slug` | Used in the page link, such as `#fenway-park` |
| `id` | Wikidata ID |
| `name`, `city`, `region`, `country` | `region` is the state or province |
| `metro` | The metro area, used to tell a relocation from a move across town |
| `capacity` | Largest configuration on record, or `null` |
| `opened`, `closed` | Years, or `null` when unknown or still open |
| `surface`, `roof`, `formerNames` | Only filled in for the 30 hand-made records |
| `tenants` | `{ team, name, league, start, end }`, current teams first. `name` is only there if the team was called something else when it left |
| `current` | Whether a team in one of the seven leagues plays there now |
| `leagues`, `currentLeagues` | Leagues that have ever played there, and those there now |
| `photo` | Image link, source page, credit and license, or `null` |

## What the tests check

`npm test` fails if the generated file is out of date, an override no longer matches anything, a league has the wrong number of teams, a team has more than one current home, a place or date is impossible, or a photo has no credit.

It also checks a few well-known relocations end to end, such as the Kings from Rochester to Sacramento.

New York City FC is the one exception to the single-home rule, because it splits games between two ballparks.

Team counts are set at the top of `scripts/data.test.mjs`. Update them when a league expands.

## Known gaps

- Current homes were checked against Wikipedia in December 2026. Former homes were compared with Wikipedia's lists of former venues for the NFL, MLB, NBA, NHL and MLS. There is no such list for the WNBA and NWSL, so a former home could still be missing there.
- Left out on purpose: one-off and occasional venues, 19th-century parks used for a season or two, most NFL teams that folded in the 1920s, and venues outside the US and Canada.
- Only a team's main names are listed. Short-lived ones, like the Brooklyn Robins or Boston Bees, appear under the better-known name for that city.
- Seasons in an earlier league, such as the AFL, count toward the present league when the team later joined it.
- Routes use metro areas, so the New Jersey Devils show as New York.
- Some venues have no photo, capacity or opening year. `npm run data` prints the counts.
