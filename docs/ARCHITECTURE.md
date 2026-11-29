# Black Swan: architecture and build plan (v1.0)

## 1. Stack

**A static site with zero dependencies and no build step.** Native ES modules, plain CSS with custom properties, JSDoc types checked against `src/types.d.ts`. It runs from any static host (GitHub Pages included) and from `node tools/serve.mjs` locally.

Why: the project lives in a synced folder (no `node_modules`), the game is small and bespoke, and animation-heavy canvas and SVG work gains nothing from a framework.

| Need | Tool |
|---|---|
| Dev server | `npm run dev` (`node tools/serve.mjs --port 5173`) |
| Tests | `npm test` (`node --test`, files named `*.test.js` under `tests/`) |
| Content check | `npm run validate` |
| Type check (optional) | `npm run typecheck` (downloads TypeScript to the npm cache, not the project) |

Rules for all code:

- ES2022 modules, `// @ts-check` at the top of every file, JSDoc on exported functions, types imported from `src/types.d.ts`.
- **No npm packages, no CDN scripts, no frameworks.** The only external request is Google Fonts.
- Browser targets: current Chrome, Edge, Firefox, Safari. Desktop first, minimum 1024 × 640.
- No colour, radius, duration or easing literal in component CSS: use the tokens in `src/styles/tokens.css`.
- Class names are prefixed per owner to avoid collisions: `ui-` (kit and shell), `ink-`, `today-`, `play-`, `sum-`, `paint-`, `scroll-`, `arch-`, `duel-`, `sys-`.
- Everything random is seeded through `src/lib/rng.js`.
- All user-facing text goes through strings tables with `en` and `es`; nothing hard-coded in markup.
- Writing style for all copy and docs: plain, no em or en dashes, sentence case.

## 2. Folder map and ownership

One owner per path. Do not edit files you do not own; if you need a change, say so in your final report.

```
index.html                      shell      one page, loads fonts, app.css, src/main.js
src/main.js                     shell      boot
src/types.d.ts                  FROZEN     shared contracts
src/styles/tokens.css           FROZEN     design tokens
src/styles/app.css              shell      @imports every stylesheet below, in order
src/styles/base.css             shell      reset, type, layout primitives, scopes
src/styles/kit.css              shell      components
src/lib/                        FROZEN     rng.js, noise.js, ease.js, normalise.js
src/ink/swan-paths.js           FROZEN     the master swan
src/ink/**                      ink        index.js (the Ink contract), ink.css, lab.js (#/ink)
src/engine/**                   engine     index.js (the Engine contract) and its parts
src/content/en/**               content-en index.json, day-01.json ... day-10.json
src/content/es/**               content-es same
src/ui/**                       shell      dom.js, router.js, frame.js, keys.js, settings.js, audio.js, strings.js, kit.js, menu.js, mark.js
src/screens/system.js|.css      shell      #/system
src/screens/today.js|.css       loop       phase 2
src/screens/play.js|.css        loop       phase 2
src/screens/summary.js|.css     painting   phase 2
src/screens/ledger.js|.css      painting   phase 2
src/painting/**                 painting   phase 2
src/screens/scroll.js|.css      meta       phase 2
src/screens/archive.js|.css     meta       phase 2
src/screens/duel.js|.css        meta       phase 2
src/screens/pages.js|.css       meta       phase 2: how, about, settings sheets
tests/engine/**                 engine
tools/                          FROZEN     serve.mjs, validate-content.mjs
docs/                           FROZEN
```

Screen strings live beside the screen: `src/screens/<name>.strings.js` exporting `{ en: {...}, es: {...} }`. Common strings (tier names, verdict lines, key labels, menu) live in `src/ui/strings.js`.

## 3. Contracts

`src/types.d.ts` is the contract. In short:

- **Engine** (`src/engine/index.js`, default export and named exports matching the `Engine` interface). Pure logic, no DOM except `localStorage` and `fetch` for content. Runs under Node for tests (guard `localStorage`, inject a loader).
- **Ink** (`src/ink/index.js`, named exports matching `Ink`). All drawing primitives. No game logic, no strings.
- **Shell** (`src/ui/`). Owns the page, the frame, routing, keys, settings, audio, strings and the component kit. Gives every screen an `AppContext`.
- **Screens** (`src/screens/*.js`). Each default-exports a `ScreenMount`. A screen owns everything inside its root and must clean up in `unmount`.

### 3.1 Routes

| Hash | Module | Panel order on the scroll |
|---|---|---|
| `#/` | `screens/today.js` | 0 |
| `#/play` | `screens/play.js` | 1 to 7 (the screen pans between its own sheets) |
| `#/summary` | `screens/summary.js` | 8 |
| `#/ledger` | `screens/ledger.js` | sheet over summary |
| `#/scroll` | `screens/scroll.js` | |
| `#/archive` | `screens/archive.js` | |
| `#/duel/:code` | `screens/duel.js` | |
| `#/how`, `#/about`, `#/settings` | `screens/pages.js` (reads `ctx.params.page`) | sheets |
| `#/system` | `screens/system.js` | |
| `#/ink` | `ink/lab.js` | |

Query parameters, read by the shell into `ctx.params` and `ctx.now()`: `?date=YYYY-MM-DD` (pretend today is that Madrid date; for testing Sunday mode and archive), `?day=N` on `#/play` and `#/summary` (archive play of puzzle N), `?lang=en|es`.

The router loads screen modules with dynamic `import()`. A missing module shows a quiet "not painted yet" sheet instead of failing. Transitions between routes: `scroll` (horizontal pan, the default between Today, Play and Summary, direction by panel order), `fade` for everything else, `cut` under reduced motion.

### 3.2 Storage

`localStorage`, all keys prefixed `blackswan.`:

| Key | Owner | Content |
|---|---|---|
| `blackswan.settings` | shell | `Settings` |
| `blackswan.results.v1` | engine | `{ [lang:puzzleNo]: DayResult }` |
| `blackswan.session.v1` | engine | `{ [lang:puzzleNo]: Session }` |
| `blackswan.seen` | shell | first-run flags |

### 3.3 Engine behaviour that is not in the types

- **Calendar.** Madrid date via `Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' })`. `puzzleNo = days since 2026-07-10 + 1`. `mode = 'white'` on Sundays. `contentDay = ((puzzleNo - 1) mod days) + 1` where `days` comes from `src/content/<lang>/index.json`. The archive lists the previous `days - 1` puzzles.
- **The closed list and matching order** for `judge`. Valid answers are the clusters (canonical text and aliases) plus the prompt's optional `lexicon` (extra valid answers nobody in the flock gave). Order: (1) reject list, by normalised key; (2) exact cluster, alias or lexicon key; (3) token-set equality (same words, any order); (4) fuzzy: Damerau-Levenshtein distance 1 for keys of 5 to 8 letters, 2 for longer, never for shorter, best distance wins; (5) containment: the input contains a whole-word key of 4+ letters and the leftover words are at most two. Each step looks at clusters and lexicon together, and a cluster always wins a tie with a lexicon entry (then canonical beats alias, then the heavier cluster). A cluster hit is scored from the flock. A lexicon hit returns `unlistedVerdict` (**uncharted**: 150 m, tone 2, level .52, provisional) with the lexicon entry as `display`. Anything else is rejected as `unknown`, which costs nothing. Empty input is `empty`; over 40 characters or 5 words (and not on the list) is `too-long`. There is no plausibility test: `xyz` is `unknown`. `promptIndex` precomputes every key (clusters, aliases, lexicon) once per prompt.
- **Suggestions** for autocomplete: `engine.suggest(prompt, lang, text, limit = 5)` returns display strings. Candidates are each cluster's canonical `a` (an alias match returns its cluster's canonical text) and the lexicon entries. Nothing under 2 typed letters. Matching is on folded text: prefix of the whole answer first, then prefix of any word, then fuzzy with the judge's distance rules. Results are deduplicated and ranked by match quality, then alphabetically. Weight is never used to rank or filter, so suggestions do not reveal which answers are rare.
- **Tiers** from share: 25%, 10%, 3%, 0.5% boundaries (see `GAME_DESIGN.md` 3.3). Metres `round(100 * log10(1/share))`, cap 400. Uncharted: 150 m, tone 2, level .52, provisional. Miss: tier `off`, 0 m, level 0.
- **White mode.** `closeness = share / topShare`; metres `round(400 * sqrt(closeness))`; level and tone by closeness: `>= .7` → 1 and tone 4; `>= .35` → .76 and 3; `>= .12` → .52 and 2; `>= .03` → .28 and 1; else 0 and 0. `tier` stays the rarity tier. Uncharted: 20 m.
- **Seal.** A call hits when `call === tone of the rarity tier` (white 0, pale 1, grey 2, dusk 3, black and only 4, uncharted 2). Hit: `metres = round(baseMetres * 1.25)`. In white mode the call is still about the rarity tier.
- **Flock simulation** for the percentile: 2,000 minds, lateral score 1 to 5 with probabilities .40, .30, .25, .04, .01; each mind samples one cluster per prompt with weights `w ^ gamma`, gamma 1.35, 1.15, 1, .7, .45; seeded by `lang:puzzleNo`.
- **Duel code:** base64url of a compact string; must round-trip and reject garbage by returning null.
- **Remote judge hook:** `engine.setJudge(async (prompt, raw, lang) => ({ valid, canonical }))` is optional and unused by default; when set, uncharted answers resolve through it. Document it; do not build a server.

## 4. Build phases

Each phase runs its agents in parallel. Agents own disjoint paths.

**Phase 1: foundations**

| Agent | Delivers |
|---|---|
| engine | `src/engine/**`, `tests/engine/**`, all green |
| content-en | 10 days of English prompts and flock tables, validator clean |
| content-es | 10 days of native Spanish prompts and flock tables, validator clean |
| ink | `src/ink/**` and the ink lab at `#/ink` |
| shell | `index.html`, `src/main.js`, `src/ui/**`, base and kit CSS, `#/system` |

**Phase 2: the game**

| Agent | Delivers |
|---|---|
| loop | Today and Play (sheets, drying line, seal, reveal choreography) |
| painting | the painting generator, Summary (colophon) and Ledger |
| meta | Scroll, Archive, Duel, How, About, Settings |

**Phase 3: integration.** A full play-through in the browser in both languages, a Sunday (`?date=2026-11-29`), reduced motion, night theme, refresh mid-day, then polish.

## 5. Definition of done (every agent)

1. Your module honours its contract in `src/types.d.ts` exactly.
2. No console errors or warnings on your screens.
3. Works with `data-motion="reduced"`, `data-theme="night"` and `data-mode="white"`.
4. Keyboard only. Visible focus.
5. EN and ES.
6. You verified it yourself: tests for logic, the browser for anything visual. Report what you could not verify.
7. Final report: what you built, the public API with any deviations, how you verified, known gaps.

## 6. Quality bar

The target is a site that could win a design award. The agent building a piece is expected to look at it in the browser, compare it against `DESIGN_SYSTEM.md`, and iterate until it is beautiful, not merely working. Prefer fewer things done exquisitely to many done roughly. When in doubt, remove.

## 7. Later, not now

Supabase (accounts, real players blended into the flock, provisional scores), a language-model judge behind `engine.setJudge`, nightly flock generation with personas, the lexicon. The adapter seams for these are `engine.loadDay`, `engine.setJudge` and `engine.store`.
