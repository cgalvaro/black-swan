# Black Swan: design system (v1.0)

> **One brush, five inks.** A white sheet, black ink, one continuous stroke. This document defines how the game looks, moves and sounds. Tokens live in `src/styles/tokens.css` and are the only source of values. The living version of this system is in the app at `#/system` (tokens, type, components) and `#/ink` (every ink primitive, interactive).

## 1. Idea

The base is a clean, modern product: white, Inter Tight set tight, soft rounded cards, a faint grid, generous air. On top of it sits one gesture: sumi ink from a single brush. The result must look like a designer made it by hand, never like a template and never like a themed restaurant menu. No bamboo, no fake calligraphy fonts, no kanji used as decoration, no paper-yellow backgrounds.

**Reference for immersion, not for looks:** krillion.io. We take from it the persistent world, progress as position, the held reveal, procedural sound and the second payoff at the end. We take nothing of its pixel art, colours, copy or ocean.

## 2. Principles

1. **One brush.** Every drawn mark comes from the same brush: the swan, underlines, bars, the water line, the timer, transitions. A mark is a single stroke with thick and thin, a wet start and a dry end. If something cannot be a stroke, it is type or a hairline.
2. **Five inks.** Clear, pale, grey, dusk, black: five tones of one ink. Tone encodes rarity everywhere (swan, progress, bars, wake, share glyphs). There are no other colours.
3. **Paper is the interface.** One sheet per moment. White space is the lake. No chrome beyond a thin frame. Cards are used for secondary surfaces only (menu, ledger, settings), never around the swan.
4. **Black is earned.** Full black surfaces appear only as a reward: a Black verdict, Only one, the colophon numbers. Everything else is white.
5. **One seal.** Vermilion appears at most once per sheet, only as a pressed seal, only for something the player earned. It is never used for errors, links, buttons or warnings.
6. **Stillness, then one gesture.** Each screen has one signature motion. Everything else is a fade under 300 ms. Nothing bounces, nothing overshoots, nothing shakes.
7. **One world.** Screens are panels of one handscroll. The camera pans horizontally. The water line never breaks.

## 3. Colour

Values are in `tokens.css`. Semantic tokens only in component CSS.

| Token | Paper | Use |
|---|---|---|
| `--bg` | #FAFAFA | the desk under the sheet |
| `--sheet`, `--surface` | #FFFFFF | paper, cards |
| `--line`, `--line-2` | #E8E8EC, #D9D9DF | hairlines, borders |
| `--fg`, `--fg-2`, `--muted` | #0B0B0C, #3A3B43, #6C6D78 | text |
| `--faint` | #9A9BA5 | decoration only, never body text |
| `--stroke` | #0B0B0C | the brush line |
| `--tone-0` to `--tone-4` | clear, #D3D3D9, #9A9BA5, #494A53, #0B0B0C | the five inks as flat colour |
| `--wash-1` to `--wash-4` | .16, .38, .68, 1 | the five inks as translucent wash over grain |
| `--black` | #060607 | reward surfaces |
| `--seal` | #C8381F | the one seal |

**Scopes.** `.scope-paper` is always paper (the swan stage and the painting stay white at night). `.scope-black` is always black with light ink. `:root[data-mode="white"]` (White Swan Sunday) flips the whole page, paper included, to black with white ink. `:root[data-theme="night"]` darkens the desk and cards only. `:root[data-seal="mono"]` turns the seal to ink.

**Contrast.** Body text is `--fg` or `--muted` (5.0:1 on white). Tone 1 and tone 2 never carry text. A tier is always named in words next to its tone.

## 4. Type

Three families, loaded from Google Fonts: Inter Tight (display), Inter (UI and body), JetBrains Mono (numbers, keys, colophons).

| Role | Token | Spec |
|---|---|---|
| Colossal | `--type-colossal` | Inter Tight 700, 120 to 264 px, tracking -.065em, line-height .86. The day's metres. Tabular. |
| Hero | `--type-hero` | Inter Tight 700, 64 to 128 px, -.055em |
| Verdict | `--type-verdict` | Inter Tight 700, 52 to 92 px, -.05em. Set like a verdict: alone, left aligned, full stop. |
| Prompt | `--type-prompt` | Inter Tight 650, 32 to 50 px, -.04em, `text-wrap: balance`, max 20ch per line |
| Answer | `--type-answer` | Inter Tight 550, 26 to 36 px |
| Title | `--type-title` | Inter Tight 650, 28 px |
| Lead, body, small | `--type-lead`, `--type-body`, `--type-small` | Inter 400, 19 / 16 / 13.5 px |
| UI | `--type-ui` | Inter 600, 15 px |
| Mono | `--type-mono`, `--type-mono-lg` | JetBrains Mono, tabular figures, for metres, percentages, counts, puzzle numbers, keys |
| Colophon | `--type-colophon` | JetBrains Mono 11.5 px, tracking .08em, `writing-mode: vertical-rl`. The vertical inscription on the right edge of every sheet. |

Rules: sentence case everywhere; no uppercase labels; no italics; numbers always mono or colossal with `font-variant-numeric: tabular-nums`; a line of display type never exceeds two lines except prompts (three).

**Type moments.** The colossal metres on the colophon. The verdict line. The puzzle number on Today set in mono beside a hero headline. That is all; everything else is quiet.

## 5. Layout

The app is a fixed stage, `100dvh`, minimum 1024 × 640, designed at 1440 × 900. No page scroll during play.

```
┌────────────────────────────────────────────────────────────────────┬──┐
│ ◣ Black Swan   No. 142                         Sheet 3 of 7   ▢▢▣  │  │  frame top, 64 px
├────────────────────────────────────────────────────────────────────┤c │
│                                                                    │o │
│   prompt, field, seal            │        swan stage               │l │
│   (5 columns)                    │        (7 columns)              │o │
│                                                                    │p │
│ ───────────────── water line, one stroke across the sheet ──────── │h │
├────────────────────────────────────────────────────────────────────┤o │
│ flock ∴∴ ·····◗········◗····🦢 620 m          Enter release  Tab seal│n │  frame bottom, 72 px
└────────────────────────────────────────────────────────────────────┴──┘
```

- **Grid:** 12 columns, max width `--content` (1320), margin `--margin`, gutter 24.
- **Frame top:** brand mark and name at left, the pill after it, status and the three seal blanks at right. Height 64. No border; a hairline appears only when content scrolls under it.
- **Colophon:** a 40 px column on the right edge with vertical mono text: `No. 142 · 28 XI 2026 · EN`. It is the inscription of a scroll painting.
- **Frame bottom:** the lake strip at left and centre, key hints at right.
- **The lake strip** is the persistent progress display. A hairline water line 0 to 2,400 m with a tick every 400 m. The flock is a cluster of pale dots at 0. The player's swan is a mini swan at the current total. Each finished sheet leaves a tone dot where the swan was. The total in mono sits beside the swan. On each reveal the swan glides to its new place (900 ms, `--ease-scroll`).
- **Practice grid:** the faint 32 px grid of the original system stays behind the hero and the answer field, masked with a radial fade. It reads as an engineering grid and as calligraphy practice paper.
- **Narrow screens** (under 1024): columns stack, swan above, prompt below, lake strip hidden behind the total. It only has to stay usable.

## 6. Material

- **Paper grain.** A static SVG turbulence texture at 3 to 4% opacity over `--sheet` and `--bg`, plus a few long fibres. One tile, cached, never animated. It must be invisible at a glance and visible when you look for it.
- **Ink behaviour.** Ink is wet at the start of a stroke and dry at the end. Wet ink has a soft bleed (a blurred copy at 28%). Dry ink breaks into streaks (flying white). A wash is darker at its edge than in its middle, because pigment gathers where water stops. These three behaviours are what make it read as ink; apply them everywhere, with restraint.
- **Depth.** `--shadow-2` on cards, none on the sheet. Black bands are flat `--black`.

## 7. The swan

The master drawing lives in `src/ink/swan-paths.js`: `POLY` (the stroke as a variable-width ribbon), `CL` (its centreline, from the far left of the water line to the tail), `REG` (the closed body region). It is the identity of the product. Do not redraw it. Improve how it is rendered.

| Variant | Size | Effects |
|---|---|---|
| hero | up to 980 px wide | brush texture, bleed, draw-on, flick drops, full wash |
| stage | fills the right column | the same, plus the gauge |
| mini | 40 to 56 px wide | flat fill, tone only, no filters |
| mark | 34 × 20 | the logo, flat |

**Tone and tide.** Rarity is shown twice. The **tide** is how high the ink stands in the body (0, .28, .52, .76, 1). The **tone** is how dense that ink is (the five inks). A Pale answer leaves a low, dilute wash; a Black answer fills the swan with solid black. Minis show tone only, as a flat full-body fill, so seven of them in a row read like the share glyphs.

**Details.**
- The wash is clipped to `REG`. Its top edge is turbulent and keeps moving very slightly. A darker 2 px tide line marks the edge.
- The eye is a 3.6 unit dot; it switches to `--eye-on-ink` once the tide passes .7.
- **Provisional** (Uncharted): the wash is broken into horizontal dry-brush streaks.
- **Trap** (Too clever): one irregular blot of over-ink sits on the wash edge.
- **Off the lake:** the stroke drops to 32% opacity, the eye disappears, any ink drains.
- **Only one:** the whole sheet floods black and the swan becomes a white line on it.
- **The gauge** (stage only): four hairline ticks to the right of the body at the tide levels, each with a mono label (Pale, Grey, Dusk, Black). A tick turns from `--faint` to `--fg` as the tide passes it.
- **Breathing:** when idle the stage swan drifts 2 px vertically over 6 s. Nothing else moves.

## 8. Motion

Three curves and a short list of durations (tokens). `--ease-ink` settles, `--ease-brush` draws, `--ease-scroll` pulls the scroll. No spring, no overshoot.

### 8.1 Signature per screen

| Screen | The one gesture |
|---|---|
| Today | The swan paints itself in one stroke, 3.4 s, water line first, flick drops at the tail. Returning visitors get 1.2 s. |
| Sheet arrive | The scroll pans one panel, 900 ms. The water line is continuous across the seam. A dry-brush rule sweeps under the prompt, 520 ms. |
| Reveal | The drop and the tide (below). |
| Colophon | The painting paints itself back to front in about 5 s, then the metres count up. `Enter` completes it. |
| Scroll | The handscroll glides under `←` `→` with inertia. |
| Menu | A paper sheet slides down 280 ms. No signature. |

### 8.2 The reveal, beat by beat

`t = 0` is the accepted `Enter`. The verdict is already known; it is withheld on purpose.

| t (ms) | What happens | Sound |
|---|---|---|
| 0 | The field text settles to 60%, the caret stops. The drying line freezes. | `release` |
| 80 to 620 | A drop of ink leaves the end of the answer and arcs to the swan's body. | `drop` at landing |
| 620 | One thin ripple spreads on the water line where the drop landed. | |
| 700 to 3300 | **The tide.** Ink rises from the water line. It slows as it nears each gauge mark, as if it might stop there, then passes or settles. Each passed mark darkens and ticks. Tone deepens as it rises. A White answer: the tide swells 6% and sinks back. | `tide` under it, `mark` at each tick |
| settle | The tide stops. 180 ms of stillness. | |
| +180 | The verdict line appears: clip-revealed from its baseline, 420 ms. Then the sub-line. | `verdict`, or `black` for Black and Only one |
| +400 | Metres count up in mono, 700 ms, ease-out. | |
| +600 | The distribution: four brushed bars and the player's row, 70 ms apart. The player's row comes last after a 200 ms pause. | |
| +900 | If sealed and correct: the seal is pressed beside the verdict (scale 1.12 to 1, 140 ms, 4° off axis), and the metres tick up by the bonus. | `seal` |
| +1000 | The lake strip: the mini swan glides to the new total and leaves a tone dot. | |
| +1200 | The note (if the cluster has one) fades in under the distribution. The "Next sheet" hint appears. | |

Total about 3.4 s for a Black answer and 2.2 s for a White one: rarer answers take longer, which is the suspense. `Enter` at any time jumps to the final state. With reduced motion the final state appears at once with a 120 ms fade.

**Black:** when the tide reaches the top, the stage floods black from the swan's body (the veil, 700 ms) and the swan remains as a white line. **Only one:** the veil covers the whole sheet. Both recede when the scroll pans on.

**Rejected answer:** no reveal. The field text gets a single dry-brush strike-under (240 ms), the note fades in, the text is selected. No shake.

### 8.3 Ambient

Idle motion is almost none: the swan's 2 px breath, the slow slide of the wash edge, the drying line. If the tab is hidden, all loops pause.

### 8.4 Reduced motion

`:root[data-motion="reduced"]`: strokes appear complete, tides sit at their level, pans become 120 ms cross-fades, no drops, no ripples, no breathing. The game must be fully playable and lose no information.

## 9. Sound

On by default, with a visible toggle in the frame and `M`. All sounds are synthesised with the Web Audio API; there are no audio files. Quiet (master gain about 0.25), dry, short. Audio starts only after the first user gesture.

| Id | When | Recipe |
|---|---|---|
| `brush` | a stroke draws (hero, rules) | band-passed noise, 900 to 2,400 Hz sweep, soft attack, length of the stroke |
| `key` | a character typed | 30 ms noise tick, very quiet, slight random pitch |
| `release` | accepted Enter | brush swish, 180 ms |
| `drop` | the drop lands | sine 620 to 310 Hz, 140 ms, plus a tiny noise click |
| `tide` | the tide rises | low-passed noise swell under 400 Hz, follows the tide |
| `mark` | a gauge mark is passed | wood-block tick: sine 880 Hz, 40 ms; each mark one step lower than the last |
| `verdict` | verdict lands | soft low tok: sine 180 to 120 Hz, 160 ms |
| `black` | Black or Only one | a struck bowl: sines at 196, 293.7 and 392 Hz, 2.4 s decay |
| `seal` | the seal is pressed | thock: sine 90 Hz, 120 ms, plus a click |
| `reject` | rejected answer | dry short brush, 90 ms |
| `tick` | last 5 s of the drying line | wood-block, once a second, quiet |
| `page` | the scroll pans | paper slide: band-passed noise 300 to 1,200 Hz, 600 ms |

`depth` (0 to 1, the day's progress) lowers the pitch of `drop`, `mark` and `verdict` by up to a fourth, so the day sounds deeper as it goes on.

## 10. Components

All components use tokens, have a visible focus ring (2 px `--fg`, offset 3 px) and a minimum hit height of 44 px.

| Component | Spec |
|---|---|
| **Button** | Height 46, radius 12, Inter 600 15 px. Variants: `ink` (filled `--fg`), `line` (1 px `--line-2`), `quiet` (text only). On black scope the tokens flip by themselves. Hover: 1 px lift, 160 ms. Carries an optional key hint at its right. |
| **Kbd** | Mono 11.5 px, 1 px border with a 2 px bottom, radius 6. Used for every key hint. |
| **Pill** | Radius 999, 1 px `--line`, 13.5 px, a 7 px ink dot. Puzzle number and date. |
| **Chip** | Radius 999, 12.5 px 600, 1 px `--line-2`. The prompt's theme. |
| **Answer field** | No box. The text sits on a brushed rule (the drying line). Inter Tight 550, 26 to 36 px. The caret is a 3 px ink bar with a slow blink (1.2 s). Placeholder in `--faint`. A character count in mono appears only past 30. |
| **Drying line** | A `bold` brush rule under the field. Its ink fades from `--tone-4` to `--tone-1` left to right over 30 s, with the seconds left in mono under its right end. With the timer off it is a static rule. |
| **Seal picker** | Under the field: five tone dots (clear to black) with the tier name in mono under the selected one, and the seals left. `Tab` cycles. The selected dot gets a square outline like an uninked seal. Disabled look when no seals are left. |
| **Seal blanks** | Three 14 px squares in the frame. Unused: 1 px outline. Hit: filled vermilion. Missed: outline with one diagonal dry stroke. |
| **Verdict** | Verdict line, sub-line in `--muted`, metres in `--type-mono-lg` aligned right on the same baseline. |
| **Distribution** | Five rows: answer (ellipsis past 16ch), brushed bar in the row's tone, percentage in mono. The player's row is 650 weight and has a small swan mark instead of a bullet. |
| **Note** | One line in `--fg-2`, 15 px, with a 16 px dry-brush dash before it. |
| **Progress row** | Seven minis, 44 px wide, tone filled. Not yet played: 32% outline. Current: full outline with the water line under it. |
| **Lake strip** | See section 5. |
| **Menu** | A paper sheet over a 40% black scrim, 560 px wide, list of large Inter Tight items with key hints. `Esc` closes. Focus is trapped. |
| **Toast** | Black pill at bottom centre, 14 px, mini swan at left, 2.4 s. One at a time. |
| **Segmented control, toggle** | For settings. Radius 12, the selected segment is filled `--fg`. |
| **Ledger row** | Prompt in 19 px, the player's answer with its tone dot and metres, the gem in 650 with its note, expandable to the flock's top ten as brushed bars. |

## 11. The seal

A square with slightly irregular edges, vermilion, with the swan mark reversed out in paper white. Pressed ink is never even: 6 to 10% of it is missing in small specks, heavier along one edge. It sits 4° off axis.

- **Small** (28 px): beside a verdict when a call was right.
- **Large** (96 px): on the painting, under the colophon, on a Black swan day only.
- **Blank** (14 px outline): unused seals in the frame.

## 12. The painting

The summary is a painting on a 21:9 sheet, generated from the day and the player's result, the same for the same inputs. Back to front:

1. Paper grain.
2. **Far hills:** one to three ridge washes in pale ink (8 to 18%), each fading to nothing at its foot, like mist.
3. **The moon:** a thin pale circle. On a Black swan day it is a solid black disc.
4. **The water line:** one long dry-brush stroke at 62% of the height, with gaps of flying white.
5. **The flock:** 40 to 90 small two-stroke swan marks gathered in the left third, pale to grey, slightly smaller toward the back.
6. **The wake:** seven tone dots along the water from the flock to the player's swan, one per sheet, each at the cumulative distance and in that sheet's tone.
7. **The player's swan:** the master drawing, at a distance from the flock proportional to the day's metres (2,400 m reaches the right margin), filled in the tone of the day's title.
8. **Reeds:** five to nine fast upward strokes in a lower corner, dark, with a few leaves.
9. **Colophon and seal:** vertical mono inscription at the far right (`No. 142 · 28 XI 2026 · 1,180 m`), and the large seal beneath it when earned.

The painting paints itself in that order. It exports as a 2,520 × 1,080 PNG. On White Swan Sunday it is white ink on black paper. In the scroll, paintings sit side by side and their water lines join.

## 13. Screens

| Screen | Composition |
|---|---|
| **Today** `#/` | Left 6 columns: pill, hero headline, lead, Begin with `Enter` hint, streak and yesterday's line in mono. Right: the hero swan on the practice grid. The first panel of the scroll. |
| **Sheet** `#/play` | Left 5 columns: progress row, theme chip, prompt with its brushed rule, then at the bottom the field on its drying line, the seal picker and the hint. Right 7 columns: verdict at the top (empty before release), the stage swan with gauge in the middle sitting on the full-width water line, distribution and note below. |
| **Colophon** `#/summary` | The painting fills the sheet. Colossal metres at bottom left over the empty water, with "You drifted" above and the title and percentile under it. The seven-mini row. Actions at bottom right: Share `S`, Save painting `P`, Duel link `D`, Ledger `L`. Countdown to the next day in mono. |
| **Ledger** `#/ledger` | A paper sheet over the painting: seven ledger rows and the flock's score curve drawn as a brushed histogram with the player marked. |
| **Scroll** `#/scroll` | Stats in mono at the top (streak, best, played, average, black days). The handscroll of paintings below, full width, most recent at the left. |
| **Archive** `#/archive` | A row of day cards (number, date, mini painting or blank sheet). `Enter` plays one. |
| **Duel** `#/duel/:code` | Two columns of seven minis facing each other, metres per sheet between them, both totals in colossal at half size. |
| **Menu** | Today, The scroll, Archive, How it works, Settings, About the flock. |
| **How, About, Settings** | Paper sheets from the menu. Settings: language, theme, motion, sound, timer, seal colour, share link. |
| **System** `#/system`, **Ink lab** `#/ink` | The living design system. |

## 14. Accessibility

- WCAG AA contrast for all text.
- Every tier is named in text; tone is never the only signal.
- Everything is reachable and operable by keyboard; focus is always visible; focus moves to the answer field on every sheet and to the next action after a reveal.
- The verdict region is `aria-live="polite"` and reads: verdict, share, metres.
- Decorative ink is `aria-hidden`. The swan has a label only where it carries meaning ("Your swan: grey ink, half full").
- `prefers-reduced-motion` is honoured by default and can be overridden in settings.
- Sound is never the only signal.

## 15. Do and do not

| Do | Do not |
|---|---|
| Leave the sheet mostly empty | Fill space with cards, icons or illustrations |
| Use one stroke with a wet start and a dry end | Use uniform-width lines or perfect shapes for drawn marks |
| Let rare outcomes take longer and go darker | Add confetti, glows, gradients, shakes or bounces |
| Use the seal once, when earned | Use vermilion for emphasis or state |
| Write in the voice: short, dry, of the lake | Write "Correct!", "Oops", "Round 3", or anything with an exclamation mark |
| Keep numbers in mono, tabular | Animate layout or let numbers jitter in width |
