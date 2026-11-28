# Black Swan

A daily word game where the rarest valid answer wins. Seven prompts a day, the same for everyone. White paper, black ink, one brush stroke.

Play it: https://cgalvaro.github.io/black-swan/

## Run it

```
npm run dev
```

Then open http://localhost:5173/. There is nothing to install: the game is a static site with no dependencies and no build step.

| Command | What it does |
|---|---|
| `npm run dev` | serves the project on port 5173 |
| `npm test` | runs the engine tests |
| `npm run validate` | checks every prompt and flock table |

Useful URLs: `/#/system` and `/#/ink` (the living design system), `/?date=2026-11-29` (a White Swan Sunday), `/?lang=es`.

## Read first

| Document | What it covers |
|---|---|
| `docs/GAME_DESIGN.md` | rules, flow, scoring, modes, voice and copy |
| `docs/DESIGN_SYSTEM.md` | principles, tokens, type, layout, the swan, motion, sound, components |
| `docs/ARCHITECTURE.md` | stack, folder ownership, contracts, build phases |
| `docs/CONTENT_GUIDE.md` | how to write prompts and flock tables |
| `src/types.d.ts` | the contracts every module codes against |
| `src/styles/tokens.css` | the design tokens |

`BLACK_SWAN_SPEC.md`, `AGENT_BRIEF.md` and `black-swan-design-system.html` are the v0.2 base this build grew from. They are kept as history; the documents above win where they differ.
