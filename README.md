# GTA V Mission Flow

An interactive map of GTA V Story Mode: every mission, what it needs, and what it opens up. Live at [duncanwilcox.com.au/gtav](https://duncanwilcox.com.au/gtav/). The original brief is in [SPEC.md](SPEC.md).

It is a static page with no build step, no dependencies and no backend, like the website that hosts it. Progress is saved in the browser.

## Layout

```
app/                  everything that gets published
├── index.html
├── css/app.css       colours follow Ink's dark theme
├── fonts/            Archivo (OFL)
├── data/*.json       the game database: edit this to change content
└── js/
    ├── engine.js     status, prerequisites, completion, suggestions (no DOM, tested)
    ├── store.js      playthroughs, saving, undo, import and export
    ├── layout.js     rows, lanes and connectors
    ├── tree.js       draws the tree; zoom, pan, overview
    ├── panels.js     details and companion column
    ├── app.js        ties it together
    ├── text.js       labels
    └── icons.js      Bootstrap Icons (MIT)
scripts/validate.mjs  checks the database
scripts/publish.sh    copies app/ into the website repo
tests/                engine and storage tests
```

React Flow and ELK were considered. The website has no build step and the tree needs fixed character lanes, so a small lane-aware layout does the job without either.

## Commands

```bash
npm run validate      # broken references, cycles, duplicates, unreachable items, all 48 choice combinations
npm test
python3 -m http.server -d app 8000    # preview at http://localhost:8000
scripts/publish.sh ../website         # then commit and push the website repo
```

## Data

Every record has a stable `id`, `prerequisites`, `additionalConditions`, `unlocks`, `sources` and a `verificationStatus`:

| Status | Meaning |
|---|---|
| `verified` | Two or more sources agree on what it needs |
| `single-source` | One source states it |
| `conflict` | Sources disagree; `note` says how, and which reading is used |
| `uncertain` | Not confirmed by any source read |

`unlockVerification` says the same about what a story mission opens. Fandom's GTA Wiki and gta.wiki share a common origin, so agreement between only those two is weaker than it looks.

Requirement types: `mission`, `property`, `collectible` (with `min`), `group`, `any`, `all`, `version`, `propertyCount`, `eventCount`, `completion100`, `time`, `action` (something the player confirms, such as a phone call) and `uncertain` (a condition the sources mention but do not explain). Unticked `action` and `uncertain` requirements make an item Conditional.

Unlock timing is `immediate`, `action` (one more step) or `relevant` (worth knowing, not newly opened).

### Known gaps

- Story order rests mainly on GTA Master. The speedrun.com map is an image that could not be opened, and Area GTA did not respond, so neither has been cross-checked.
- What triggers the Blitz Play briefing is not explained by any source read. It is marked `uncertain`.
- Gold objectives come from one source, which does not cover every mission. Missing ones link to a walkthrough instead.
- Sources disagree on how the game weights 100% completion, so there are two weightings to choose from and the result is labelled an estimate.
- Hidden Packages' count, heist crew ratings and the Space Docker reward come from general knowledge and are marked `uncertain`.

## Cloud sync later

`store.js` takes an adapter with async `load()` and `save(doc)`, and an optional `watch(fn)`. Swap `localAdapter` for one that calls an API and nothing else changes.

---

Unofficial fan project, not connected with Rockstar Games or Take-Two. Descriptions are original. Code and data have no licence attached yet.
