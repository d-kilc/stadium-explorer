---
name: Stadium Explorer
description: Franchise history drawn as an airline route map
colors:
  sea: "#dfe4f2"
  land: "#ffffff"
  ink: "#15142e"
  muted: "#5d5c7a"
  route-indigo: "#3a36c9"
  on-indigo: "#ffffff"
  tint: "#eeeffa"
  country-line: "#bcc4de"
  night-sea: "#12132c"
  night-land: "#1c1e40"
  night-panel: "#24264d"
  night-ink: "#edeefb"
  night-muted: "#aeb0d6"
  night-route: "#b3b1ff"
typography:
  title:
    fontFamily: "Hanken Grotesk Variable, Helvetica Neue, Arial, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.025em"
  heading:
    fontFamily: "Hanken Grotesk Variable, Helvetica Neue, Arial, sans-serif"
    fontSize: "17px"
    fontWeight: 700
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Hanken Grotesk Variable, Helvetica Neue, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.4
  small:
    fontFamily: "Hanken Grotesk Variable, Helvetica Neue, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 500
rounded:
  control: "9px"
  card: "14px"
spacing:
  edge: "24px"
  inset: "20px"
components:
  card:
    backgroundColor: "{colors.land}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
  button:
    backgroundColor: "{colors.route-indigo}"
    textColor: "{colors.on-indigo}"
    rounded: "{rounded.control}"
    padding: "9px 16px"
  row-hover:
    backgroundColor: "{colors.tint}"
    rounded: "{rounded.control}"
---

# Design

## Overview

The map is the page. Teams that changed cities are drawn the way an airline draws its routes, and one team's journey is always the loudest thing on screen. Search, lists and filters sit on small floating cards around the edge.

## Colors

`src/theme.ts` holds every color. The page reads them as CSS variables and the map reads them directly, so the two can't drift apart.

- **Indigo** means a route, a selection or something you can press. Nothing else uses it.
- **League colors** mean leagues and nothing else. They appear on pins and in the league filter, always next to a name in lists and controls. The seven were chosen to stay distinct for common kinds of color blindness, in both themes.
- **Dark** is the same map at night, not a separate design. Land stays lighter than sea in both.

## Typography

Hanken Grotesk throughout, self-hosted. Years and seat counts use tabular numerals so columns line up. Labels drawn by the map itself (towns, streets, stadium names up close) use Noto Sans, because that is what the tile service provides.

## Layout

On a wide screen: title, search and theme along the top, a 360px panel on the right, the year slider and leagues along the bottom. The map frames its subject in the space left over. The panel can be hidden.

At 820px and below, the panel becomes a sheet over the lower half and the filters fold behind a button.

## Elevation & Depth

Two levels only: the map, and cards above it. Cards share one soft shadow that falls downward. Cards never sit inside cards.

## Shapes

Cards have 14px corners and controls inside them 9px. Pins, stops and slider handles are circles. Icons share one 1.8px rounded stroke and live in `src/icons.tsx`.

## Components

- **Pin:** a ring with one section per league. Thick for a current home, thin for a former one.
- **Route:** a line that bows north, with an open dot for each past stop and a filled dot for the latest. The same dots mark the list of stops in a team's panel.
- **Stop label:** city and arrival year. It moves to whichever side of its dot is clear of the route, other labels and the panels.
- **Row:** name first, supporting text in the muted color, and one figure on the right.

## Do's and Don'ts

- Do draw a followed team's route leg by leg. That is the one big animation, and it appears complete at once when the visitor prefers reduced motion.
- Do keep the photo credit with every photo, and the map credit visible or one tap away.
- Do offer everything on the map in the lists too, so it works from a keyboard.
- Don't bring back numbered cluster bubbles. Pins may overlap; clicking a crowd zooms in.
- Don't use a league color for decoration, or indigo for a league.
