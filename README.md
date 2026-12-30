# Polis & Purse

World politics and economics from the source: headlines, official figures, elections and leaders.

- `node server.mjs` serves http://localhost:4190 and keeps the data fresh while it runs (headlines every 10 minutes).
- `node collect/run.mjs all` collects once. Also takes `news`, `markets`, `politics` or `world`.
- `node --test` checks the parsers. `node test/live.mjs` compares the collected numbers with separate queries to the sources.
- `npm install && npm run setup` rebuilds the map, country list and fonts. Only needed after changing `collect/setup.mjs` or `collect/feeds.mjs`.

`collect/feeds.mjs` lists the newsrooms and `collect/indicators.mjs` the yearly figures. `public/` is the whole website. Its only library is a trimmed three.js in `public/vendor`, used by `public/globe.js` for the 3D globe and loaded only on pages that show it.

The globe sleeps when nothing moves. Visitors who ask their device for less motion get a still version, there is a switch in the footer, and devices without WebGL get the flat map.

`.github/workflows/publish.yml` collects fresh data and publishes the site on GitHub Pages about every 20 minutes: https://vyra01.github.io/polis-and-purse/

Rules: show headlines and links only, never article text. Every figure keeps its date and a link to its source.
