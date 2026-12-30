# Polis & Purse

World politics and economics from the source: headlines, official figures, elections and leaders.

- `node server.mjs` serves http://localhost:4190 and keeps the data fresh while it runs (headlines every 10 minutes).
- `node collect/run.mjs all` collects once. Also takes `news`, `markets`, `politics` or `world`.
- `node --test` checks the parsers. `node test/live.mjs` compares the collected numbers with separate queries to the sources.
- `npm install && npm run setup` rebuilds the map, country list and fonts. Only needed after changing `collect/setup.mjs` or `collect/feeds.mjs`.

`collect/feeds.mjs` lists the newsrooms and `collect/indicators.mjs` the yearly figures. `public/` is the whole website and has no dependencies.
`.github/workflows/publish.yml` can publish it on GitHub Pages. It is switched off: it only runs by hand, and has not been run yet.

Rules: show headlines and links only, never article text. Every figure keeps its date and a link to its source.
