# Black Swan: game design (v1.0)

> A daily word game where the rarest valid answer wins. Seven prompts a day, the same for everyone. This document is the source of truth for rules, flow, scoring and copy. Visuals live in `DESIGN_SYSTEM.md`, code structure in `ARCHITECTURE.md`, prompt writing in `CONTENT_GUIDE.md`. It supersedes `BLACK_SWAN_SPEC.md` (v0.2), which stays in the repo as history.

## 1. Concept

**One line.** Seven prompts a day. Answer what nobody else would. A common answer keeps you in the flock; a rare one sends your swan out across the lake and fills it with ink until it turns black.

**Tagline.** Think like no one else. / Piensa como nadie.

**The world.** The whole day is one long sheet of paper, a handscroll. A single brush line, the water line, runs across it from the first sheet to the last. On each sheet the line rises to draw a swan. The flock sits at the left of the lake. Every answer moves your swan to the right, away from the flock, by as many metres as the answer was rare. At the end of the day the sheet is a finished ink painting of where you ended up.

**What "ambitious" means here.** The game must feel like a place, not a quiz form:

1. **One continuous world.** Landing, the seven sheets and the summary are panels of the same scroll. The camera pans; it never cuts to a new page.
2. **Progress is position.** Metres are a real distance on the lake that you can see at all times.
3. **The reveal is a held breath.** The result is known at once but shown over about three seconds as ink rising past tier marks.
4. **A second payoff at the end.** After the score, the game shows the answer that was each prompt's black swan and what the flock said.
5. **Nothing breaks the scene.** No ads, no promos, no modals during play.

## 2. The daily loop

A session takes three to five minutes. Everything is playable from the keyboard.

| Step | What the player sees | Input |
|---|---|---|
| **Today** | The swan draws itself in one stroke. Puzzle number, date, streak, yesterday's result. | `Enter` begins |
| **Sheet 1 to 7** | The scroll pans. The prompt settles onto the paper. | type, `Tab` to seal, `Enter` to release |
| **Reveal** | A drop falls into the swan, the tide rises past the tier marks, the verdict lands, the swan drifts. | `Enter` skips, then `Enter` for the next sheet |
| **Colophon** | The scroll pans to the finished painting: metres, title, percentile, the wake of seven answers. | `S` share, `D` duel link, `L` scrolls to the ledger. One continuous page: the painting and totals, then (if the visitor arrived by a duel link) the duel comparison, then the ledger, with a quiet "Your ledger ↓" cue. |
| **Ledger** | Below the summary on the same page (and still at `#/ledger`). Per prompt: your answer, how many of the flock said it, the gem, the top of the flock. | `↑` `↓`, `Enter` expands |

A new day starts at 00:00 Europe/Madrid. Puzzle No. 1 was 2026-07-10. EN and ES have separate, natively written prompts and the same numbering.

### 2.1 One sheet, beat by beat

1. **Arrive** (0.9 s pan). The prompt fades up and a dry-brush rule sweeps under it. The answer field is focused.
2. **Compose.** The player reads, thinks and types. One answer, 1 to 40 characters, up to 5 words, from the lake's closed list. From the second letter up to five suggestions appear under the line (see 3.3).
3. **The drying line** (soft timer, on by default, can be turned off). A brushed line under the field holds 30 seconds of ink, with the seconds left shown as a number under it. It starts drying on the first keystroke, or 6 seconds after the prompt appears, whichever comes first. It fades from black to pale, left to right. Nothing turns red, nothing shakes.
4. **Seal** (optional). `Tab` cycles a call: none, White, Pale, Grey, Dusk, Black. See 3.4.
5. **Release.** `Enter`. The judge answers at once:
   - **Rejected** (empty, too long, on the prompt's reject list, or not on the answer list at all): a dry one-line note appears under the field ("Not on our list." with the closest suggestions, when the answer is simply unknown), the text stays selected, the line keeps drying. It costs nothing. Try again.
   - **Accepted:** the answer is final. The reveal starts.
6. **Time runs out.** If the field holds an acceptable answer it is released automatically. Otherwise the sheet is a miss: Off the lake, 0 m.
7. **Reveal** (about 3.4 s, skippable with `Enter` at any moment, see `DESIGN_SYSTEM.md` section 8.2).
8. **Rest.** The game waits. `Enter` pulls the scroll to the next sheet.

With the timer off the sheet simply waits for `Enter`.

## 3. Scoring

### 3.1 The flock

Every prompt ships with a flock table: the answers of 2,000 simulated minds, grouped into clusters with counts (see `CONTENT_GUIDE.md`). `share = cluster count / 2,000`.

### 3.2 Distance

`metres = round(100 × log10(1 / share))`, capped at 400.

| Share | Metres |
|---|---|
| 40% | 40 |
| 25% | 60 |
| 10% | 100 |
| 3% | 152 |
| 0.5% | 230 |
| 0.1% (2 of 2,000) | 300 |
| 0.05% (1 of 2,000) | 330 |
| nobody (the "only one" tier) | 400 |

### 3.3 Tiers: the five inks

Ink painting works with five tones of one ink. They are the tiers.

| Tier | Share | Tone | Tide level | Verdict line (EN / ES) |
|---|---|---|---|---|
| White | 25% or more | 0 clear | 0 | Safe in the flock. / A salvo en la bandada. |
| Pale | 10% to 25% | 1 pale | 0.28 | Close to the flock. / Cerca de la bandada. |
| Grey | 3% to 10% | 2 grey | 0.52 | Drifting away. / A la deriva. |
| Dusk | 0.5% to 3% | 3 dusk | 0.76 | Few saw it. / Pocos lo vieron. |
| Black | under 0.5% | 4 black | 1.0 | Black swan. / Cisne negro. |
| Only one | nobody in the flock (verified answers only, see below) | 4 black | 1.0, the whole sheet inverts | Only one. / Solo tú. |
| Uncharted | on the answer list, but nobody in the flock said it | 2 grey, dry-brush | 0.52 | Uncharted water. / Aguas sin cartografiar. |
| Off the lake | a miss | none, outline turns faint | 0 | That one doesn't swim. / Ese no nada. |

**The closed list.** Every answer must come from the lake's own list: the flock's answers (with their variants) plus a lexicon of further valid answers nobody in the flock gave. While you type, up to five suggestions appear under the line. Arrow keys move through them, Tab or a click fills the field, Enter releases the highlighted one (or what you typed), Esc closes the list. Suggestions are ordered by how well they match what you typed, then alphabetically, never by how common an answer is, so they say nothing about what is rare. A word that is not on the list is not accepted: the lake says "Not on our list." / "No está en nuestra lista.", offers the closest suggestions, costs nothing, and you may try again while the ink lasts.

**Uncharted.** An answer on the list that the flock never said cannot be placed on the tide, and this build has no language-model judge to confirm it. It scores a flat **150 m**, is marked provisional and is painted as dry-brush streaks instead of a solid wash. Its sub-line says so plainly: "The flock never said it. Counted as grey, unconfirmed." When a remote judge is connected later (see `ARCHITECTURE.md` section 7) it resolves to Only one (400 m) or a rejection. So in this build Only one is awarded only when a remote judge confirms a lexicon answer; without one, the top tier a player can reach is Black (300 m).

**Too clever.** Some clusters are flagged as traps: the famously obscure answer everybody reaches for ("tomato" for a fruit people think is a vegetable). Scoring does not change, the share already punishes it. The verdict line is replaced by "Too clever." / "Demasiado listo." and the wash is painted with a blot.

**The gem.** Each prompt has one designated black swan: a real, verifiable, delightful answer that 1 or 2 of the flock gave. Landing on it shows its note and a small swan mark. It is revealed to everyone in the ledger at the end.

### 3.4 The seal: three calls a day

Before releasing, the player may stamp a **call**: the tone they think the answer will land on. They have **three seals a day** for seven sheets.

- A correct call makes the sheet worth **25% more** metres (rounded). The seal is pressed in vermilion beside the verdict.
- A wrong call wastes the seal. No other penalty.
- Calling Black covers Black and Only one. Uncharted counts as Grey. A miss wastes the seal.
- A seal is only spent when an answer is accepted, never on a rejection.

Day maximum without a judge: 4 × 300 + 3 × 375 = 2,325 m.

### 3.5 Day title

| Day metres | Title (EN / ES) |
|---|---|
| 0 to 399 | White swan / Cisne blanco |
| 400 to 699 | Pale swan / Cisne pálido |
| 700 to 999 | Grey swan / Cisne gris |
| 1,000 to 1,399 | Dusk swan / Cisne del ocaso |
| 1,400 and above | Black swan / Cisne negro |

A Black swan day is the only time the painting receives the large vermilion seal.

### 3.6 Percentile

The engine simulates the day totals of the 2,000 flock minds (70% answer the first thing that comes to mind, 25% are average, 5% think sideways) and reports "Further out than N% of the flock." The simulation is seeded by day, so everyone sees the same curve.

### 3.7 Streak

Consecutive Madrid days with a finished daily. Archive plays do not count.

## 4. Modes

| Mode | Rules |
|---|---|
| **Daily** | The seven sheets of the day. One run. A refresh resumes where you were. |
| **Archive** | The previous days that have content. Free to replay, no streak, marked as archive. |
| **White Swan Sunday** | Every Sunday the page inverts: black paper, white ink. The most common answer wins. `metres = round(400 × sqrt(share / top share))`. The tide is white ink and rises the closer you are to the flock. Verdicts: "Heart of the flock.", "In formation.", "On the edge.", "Straggler.", "Alone out there." (ES: "En el corazón de la bandada.", "En formación.", "En el borde.", "Rezagado.", "Solo ahí fuera."). Seals work the same way. An uncharted answer scores 20 m. |
| **Duel by link** | After finishing, `D` copies a link that carries the player's result without answers. Opening it shows both days side by side, sheet by sheet, or invites the visitor to play first; the link is remembered (`blackswan.duel`, latest only, scoped to its puzzle) so the comparison appears on the summary under the totals when they finish. |
| **The scroll** | Every finished day is a painting. The profile joins them into one long handscroll, most recent first, with stats. |

Out of scope for this build: accounts, real-player blending, live multiplayer, themed packs.

## 5. Share

Three lines, no answers. A fourth line with the link is optional (setting).

```
Black Swan No. 142
◑●○●●◐◌
1,180 m from the flock · Dusk swan
```

Glyphs: ○ White, ◑ Pale, ◐ Grey, ◕ Dusk, ● Black or Only one, ◍ Uncharted, ◌ Off the lake. A sealed sheet that hit adds nothing to the glyphs (the metres carry it). `S` copies the text; `P` saves the painting as a PNG.

## 6. Voice

Short, dry, calm. The game speaks in the language of the lake and the brush: flock, drift, ink, sheet, seal, water. Never quiz language (correct, wrong, points, round, level). Sentence case, full stops, no exclamation marks, no emoji in the UI. Spanish is written natively, never translated word for word, and uses "tú".

### 6.1 Core strings

| Key | EN | ES |
|---|---|---|
| tagline | Think like no one else. | Piensa como nadie. |
| today.headline | Seven prompts. Same for everyone. | Siete preguntas. Las mismas para todos. |
| today.lead | The rarer your answer, the further you drift and the darker your swan. About four minutes. | Cuanto más rara tu respuesta, más te alejas y más se oscurece tu cisne. Unos cuatro minutos. |
| today.cta | Begin | Empezar |
| today.done | You drifted {m} today. Come back tomorrow. | Hoy te alejaste {m}. Vuelve mañana. |
| play.placeholder | Your answer | Tu respuesta |
| play.hint | One answer. No take-backs. | Una respuesta. Sin vuelta atrás. |
| play.sheet | Sheet {n} of 7 | Hoja {n} de 7 |
| seal.label | Seal your call | Sella tu apuesta |
| seal.left | {n} seals left | Quedan {n} sellos |
| seal.hit | Sealed. A quarter more. | Sellado. Un cuarto más. |
| seal.miss | The seal smudged. | El sello se corrió. |
| reveal.share | {pct} of the flock said the same. | El {pct} de la bandada dijo lo mismo. |
| reveal.count | {n} of 2,000 | {n} de 2.000 |
| reveal.only | Nobody else on the lake said this. | Nadie más en el lago dijo esto. |
| reveal.uncharted | The flock never said it. Counted as grey, unconfirmed. | La bandada no lo dijo. Cuenta como gris, sin confirmar. |
| reveal.trap | Too clever. | Demasiado listo. |
| reveal.gem | That was today's black swan. | Ese era el cisne negro de hoy. |
| reveal.next | Next sheet | Siguiente hoja |
| reject.empty | Nothing to release. | Nada que soltar. |
| reject.gibberish | That isn't a word the lake knows. | El lago no conoce esa palabra. |
| reject.unknown (play screen) | Not on our list. | No está en nuestra lista. |
| reject.echo | That's the question, not an answer. | Esa es la pregunta, no una respuesta. |
| reject.too-long | Shorter. One answer. | Más corto. Una respuesta. |
| miss | Time dried up. | Se secó la tinta. |
| summary.drifted | You drifted | Te alejaste |
| summary.from | from the flock. | de la bandada. |
| summary.percentile | Further out than {n}% of the flock. | Más lejos que el {n}% de la bandada. |
| summary.next | Next sheet in {time} | Próxima hoja en {time} |
| ledger.title | The ledger | El registro |
| ledger.gem | The black swan was | El cisne negro era |
| ledger.said | {n} of 2,000 said it | {n} de 2.000 lo dijeron |
| about.flock | The flock is 2,000 simulated minds. They answered every prompt before you did. | La bandada son 2.000 mentes simuladas. Respondieron a cada pregunta antes que tú. |

Tier names: White, Pale, Grey, Dusk, Black, Only one, Uncharted, Off the lake / Blanco, Pálido, Gris, Ocaso, Negro, Único, Sin cartografiar, Fuera del lago.

Numbers: EN `1,180 m` and `0.4%`; ES `1.180 m` and `0,4 %`.

## 7. Keyboard map

| Key | Where | Action |
|---|---|---|
| `Enter` | Today | begin (or resume) |
| letters | Sheet | type the answer |
| `Tab` / `Shift+Tab` | Sheet, before release | cycle the seal call |
| `Enter` | Sheet | release; during reveal, skip; after reveal, next sheet |
| `Esc` | anywhere | open or close the menu |
| `M` | anywhere outside the field | music on or off |
| `S` `P` `D` `L` | Colophon | share text, save painting, copy duel link, open ledger |
| `←` `→` | Scroll, archive | move along the scroll |
| `?` | anywhere outside the field | how it works |

## 8. First run

No tutorial modal. Today carries three short lines under the headline the first time (seven prompts, answer what nobody else would, rare answers fill your swan). The first sheet shows the key hints in the bottom bar. The first time the seal is available a one-line hint appears beside it and never again.

## 9. Honesty

The About sheet says what the flock is (simulated), that uncharted answers are unconfirmed, and that results stay in the browser. No tracking, no accounts, no network calls beyond the fonts.
