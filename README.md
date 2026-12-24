# Jetlaggy

Hour-by-hour jet lag plans for your flights: when to seek light, avoid it, sleep and nap, with optional melatonin and caffeine timing.

Live: https://okaystephen.github.io/jetlaggy

## Features

- Add flights by city or airport code
- Plans that account for time zones and daylight saving
- Adjustable bedtime, wake time and pre-flight adjustment days
- 3D globe with flight routes
- Day and night modes
- Flights and settings saved in your browser (`localStorage`), with no backend

## Tech stack

React, Vite, react-globe.gl (three.js), airport-data-js, Lucide icons

## Getting started

Requires Node `^22.18.0` or `>=24.11.0`.

```bash
npm install
npm run dev
```

## Scripts

| Command | Action |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Build to `dist/` |
| `npm run preview` | Preview the build |
| `npm run lint` | Run oxlint |
| `npm run deploy` | Build and publish to GitHub Pages |

## How plans work

- The body clock shifts up to 1 hour a day when advancing and 1.5 hours when delaying.
- Eastward shifts over 9 hours are treated as delays.
- Light and melatonin windows are timed around your usual sleep schedule.
- Each plan assumes you start adjusted to the departure time zone.

## Disclaimer

General guidance, not medical advice. Ask a pharmacist or doctor before taking melatonin.
