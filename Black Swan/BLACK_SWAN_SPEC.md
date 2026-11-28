# Black Swan: Game Spec for the Build Model (v0.2)

> You are building **Black Swan**, a daily browser word game where the rarest valid answer wins. It is played on desktop, with the keyboard. This document is the single source of truth for concept, mechanics, the answer engine, content, design and tech. The visual reference is the published design system page (`index.html`, "Black Swan · Design System"). If the spec and the page disagree, the spec wins on behaviour and the page wins on visuals. Reuse the swan paths (`POLY`, `CL`, `REG`) and the SVG filters from that page's source as they are.

---

## 1. Concept

**One line:** you get seven prompts a day, and everyone gets the same ones. The goal is to answer what nobody else would. A common answer keeps you in the flock. A rare answer fills your swan with ink until it turns black.

**Tagline:** *Think like no one else.*

**Name:** a black swan is the rare, unexpected event. Every rare answer you give is one of your own black swans.

**Core image:** a swan drawn in **one continuous brush stroke**, like sumi ink on white paper. It starts empty. Each answer fills it with ink according to how rare that answer was. When a day ends with a lot of ink, you are a Black Swan.

**Inspiration:** krillion.io, a daily rarity game built on a diving metaphor. Do not copy its UI, copy or flow beyond the shared genre.

---

## 2. Platform and daily loop

**Desktop first.** The game runs in the browser at 1280 px and above, with a minimum supported width of 1024 px. Mobile is out of scope for the MVP. On narrow screens the layout only has to stack and stay usable.

**You can play the whole game from the keyboard:**

- `Enter` on Today starts the day.
- Type the answer, then press `Enter` to release it. Answers are final.
- `Enter` on the reveal moves to the next prompt.
- `Esc` opens the menu, and `←`/`→` page through the Archive.

**Loop:**

1. **Today:** shows the puzzle number, the date, the streak, yesterday's swan and a friends leaderboard. The single CTA is *Start today's flock*.
2. **Seven prompts**, one at a time, in a two-column layout. The left column holds the prompt, the answer field and the 7-swan progress row. The right column holds the swan and the reveal.
3. **Validate** each answer (section 5.3). An invalid answer scores 0 and puts no ink in the swan.
4. **Reveal:** the tier line ("Few saw it."), the share of the flock that gave the same cluster, the metres gained, the ink rising inside the swan, and the top 4 answers with the player's own row underneath.
5. **Summary:** total metres, final title, the 7-swan row, percentile, Share and Duel buttons.
6. **New day** at 00:00 Europe/Madrid. Puzzle numbers are global and run separately for EN and ES.

A session should take 3 to 5 minutes.

---

## 3. Scoring

### 3.1 Distance

For each prompt:

- `share = flock_weight_in_cluster / total_flock_weight` (the flock is defined in section 4)
- `distance_m = round(100 * log10(1 / share))`, capped at **400 m**
- A unique valid answer (no simulated or human player in its cluster, after the dictionary check in 5.4) scores **400 m** and gets the **Only one** tier
- An invalid answer scores **0 m** and gets the **Off the lake** tier

The daily score is the sum of the seven distances. The maximum is 2,800 m.

### 3.2 Tiers and ink level

| Tier | Share | Ink level (0 to 1) | Reveal line |
|---|---|---|---|
| White | 25% or more | 0 | Safe in the flock. |
| Pale | 10% to 25% | 0.28 | Close to the flock. |
| Grey | 3% to 10% | 0.52 | Drifting away. |
| Dusk | 0.5% to 3% | 0.76 | Few saw it. |
| Black | under 0.5% | 1.0 | Black swan. |
| Only one | unique | 1.0, shown on an inverted black card | Only one. |
| Off the lake | invalid | none; the outline turns faint | That one doesn't swim. |

### 3.3 Day title

| Daily metres | Title |
|---|---|
| 0 to 499 | White Swan |
| 500 to 899 | Grey Swan |
| 900 to 1,399 | Dusk Swan |
| 1,400 and above | Black Swan |

---

## 4. The Flock: simulated players (no real players needed)

We will have no real players at launch, so the distribution of answers comes from a **panel of simulated players generated with AI**. In the UI this panel is called **the Flock**. It must feel like a real crowd, so building it well is the most important engineering task in the project.

### 4.1 Personas

- Keep a fixed library of **1,000 personas** per language. Each one has an age band, country or region, profession, education, 2 or 3 interests, a "lateral thinking" score from 1 to 5, and a writing style (terse, verbose, typo-prone).
- Shape the distribution on purpose. Real crowds are lazy: about 70% of personas should be "first thing that comes to mind" players (lateral 1 or 2), 25% average (lateral 3), and 5% creative (lateral 4 or 5).
- Each persona keeps the same profile every day. That makes the Flock consistent over time and lets you show "your flock-mates" later.

### 4.2 Generating answers

- For each prompt, run **every persona** with a short system prompt: their profile, plus "Answer in 1 to 4 words. Say the first thing you would actually say. Do not try to be clever unless your profile says you are."
- **Mix models** to avoid a single-model monoculture. Use at least 3 model families or sizes, and set temperature from the lateral score (0.6 for lateral 1, up to 1.1 for lateral 5).
- Use the batch API, run it nightly for the next 7 days, and cache the results. The cost is about 7 prompts × 1,000 personas × 2 languages of very short completions per day.
- **Anti-cleverness guard:** LLMs drift toward "interesting" answers. After generation, compare the result to the dictionary's frequency prior (5.4). If the top cluster holds less than 12% of the Flock, re-run the lateral 1 and 2 personas at a lower temperature until the head of the distribution looks human.

### 4.3 Calibration

- Before launch, run a **human pilot**: 20 to 50 friends answer 30 prompts through a simple form. Measure the rank correlation between human and Flock cluster shares, and tune the persona mix and temperatures until Spearman ρ ≥ 0.7 on the top 10 clusters.
- Re-run the pilot every few months with fresh prompts.

### 4.4 Blending in real players later

`share = (w_ai · ai_count + w_h · human_count + α · prior) / (w_ai · N_ai + w_h · N_h + α)`

- `w_ai` starts at 1. Once a prompt has more than 300 real answers, `w_h` rises so that humans dominate.
- Until a prompt reaches 1,000 human answers, scores are **provisional**. Recompute at day close and notify the player when their tier changed ("Your 'ship in a bottle' turned black overnight").
- Be honest in the UI. The About page says: "The flock is 1,000 simulated minds plus every real player."

---

## 5. Answer engine

### 5.1 Pipeline

`raw → normalise → dictionary lookup → validate → cluster → share → tier`

### 5.2 Normalisation

Lowercase, trim, strip punctuation and articles (`a`, `an`, `the`, `el`, `la`, `los`, `las`, `un`, `una`). Fold accents only for matching, never for display. Singularise using the dictionary's lemma.

### 5.3 Validation

- **Constraint prompts** (for example "a fruit that starts with M") are checked deterministically against the dictionary's categories (5.4) first.
- **Open prompts** go to a small, cheap LLM judge, cached by `prompt_id + lemma`. It returns `{ "valid": bool, "reason": string, "canonical": string }`.
- The judge rejects nonsense, answers that ignore the prompt, offensive answers and answers that break a constraint. It should be generous with answers that are creative but defensible.

### 5.4 The giant dictionary

Build a big multilingual lexicon (EN and ES), version it and store it in Postgres. It is the backbone for normalisation, validation, clustering and rarity on long-tail answers.

**Sources:**

- Wiktionary dumps for EN and ES (lemmas, inflections, synonyms, regional variants)
- Princeton WordNet and Open Multilingual Wordnet (synsets, hypernyms)
- Wikidata labels and aliases for entities (cities, brands, films, people, foods), with the `instance of` and `subclass of` relations
- ConceptNet for loose associations
- `wordfreq` for frequency in both languages

**Schema (minimum):**

```
lexemes(id, lang, lemma, pos, freq_zipf, is_entity)
forms(lexeme_id, form)                         -- inflections, misspellings, variants
synsets(id, lang, gloss)
lexeme_synsets(lexeme_id, synset_id)
hypernyms(synset_id, parent_synset_id)         -- category tree: fruit → food → ...
entity_types(lexeme_id, type_qid)              -- from Wikidata
cross_lang(lexeme_id_en, lexeme_id_es)
```

Target size: at least 500k lexemes plus entity labels per language. Pre-compute embeddings for every lemma.

**How it is used:**

1. **Spell-correct and lemmatise** against `forms` and `lexemes`, with an edit distance of 2 or less, ranked by frequency.
2. **Validate constraints** through the hypernym and entity-type trees.
3. **Merge synonyms** through shared synsets, so that "car", "auto" and "automobile" form one cluster.
4. **Estimate rarity** for valid answers the Flock never produced: use a long-tail prior from word frequency and how central the answer is in its category. Such an answer still scores at least Black, and Only one when nobody has it.
5. **Generate prompts:** a prompt is only accepted if the dictionary finds 200 or more valid answers for it.

### 5.5 Clustering

- Embed the canonical answer with a multilingual embedding model and store it with pgvector.
- Merge clusters automatically when they share a synset. Otherwise merge when cosine similarity is 0.88 or higher. Between 0.82 and 0.88, ask the LLM judge to confirm.
- Each language keeps its own clusters.

### 5.6 Anti-cheat

- The distribution for a prompt only appears after the player answers it.
- The share output never contains answers.
- Rate-limit by account and by device.

---

## 6. Content

### 6.1 Difficulty: medium to hard, always interesting

The prompts are the product. They should feel like a good pub quiz crossed with a lateral thinking puzzle: easy enough to answer, but you have to think to answer well. A prompt is good if the first answer is easy, a rare answer needs knowledge or a sideways jump, and you want to see what other people said.

**Daily curve (7 prompts):**

1. **Warm-up (1):** a wide open space, gentle. "Something people keep in a drawer for ten years."
2. **Medium (3):** needs a little knowledge or a precise constraint.
3. **Hard (2):** a double constraint, or a domain where most people know only 3 or 4 answers but hundreds exist.
4. **Lateral closer (1):** a reframing or riddle-like prompt with many valid readings.

**What makes a good prompt:**

- **Asymmetric knowledge:** everyone knows the obvious answers, and an expert knows 50 more. ("A country whose flag has no red, white or blue.")
- **A precise constraint that opens doors:** "A word that sounds rude but isn't." "A city with a name shorter than four letters." "An animal smaller than a mouse that isn't an insect."
- **A cross-domain jump:** "Something both a chef and a surgeon use." "A job that existed in 1900 and still exists exactly the same."
- **A hidden playground:** "A famous thing that was invented by accident." "Something that was illegal in your country 50 years ago and isn't now."
- **The answer is a story:** a rare answer should make another player say "oh, nice", not "what?".

**Avoid:**

- Pure trivia with a single answer.
- Lists that are too easy, where the top answer goes over 60% (colours, days of the week).
- Spaces that are too narrow: under 200 valid answers in the dictionary, or under 30 clusters in the Flock.
- Prompts that reward nonsense.
- Anything offensive, political or about tragedy.

### 6.2 Example bank (EN)

- **Medium:**
  - Something both a chef and a surgeon use.
  - A word that sounds rude but isn't.
  - A country whose flag has no red in it.
  - An invention older than most people think.
  - Something you'd find in a central banker's office.
  - A food named after a place.
  - A sport where you move backwards to win.
- **Hard:**
  - An animal smaller than a mouse that isn't an insect.
  - A capital city that isn't its country's largest city.
  - A famous thing invented by accident.
  - A chemical element you could find in a kitchen.
  - A painting everyone recognises but nobody can name the painter of.
  - A job that existed in 1900 and still exists unchanged.
- **Lateral:**
  - Something that gets wetter the more it dries.
  - Something black and white that isn't a zebra.
  - Something with teeth that can't bite.
  - Something you break by saying its name.
  - A thing that is bigger when it's upside down.

Spanish prompts are written natively, not translated (for example "Una palabra que suena a insulto pero no lo es", "Un país cuya bandera no tiene rojo").

### 6.3 Themes

Markets, Startups, Food, Travel, Science, History, Culture, Sport, Language, Everyday and Lateral. Each prompt shows its theme as a chip.

### 6.4 Pipeline

1. An LLM drafts 50 prompts a week, each tagged with a difficulty.
2. The dictionary rejects prompts with fewer than 200 valid answers.
3. The Flock runs on each prompt, which must give a top cluster between 12% and 60% and at least 30 clusters.
4. A human curates 49 prompts and builds each day's difficulty curve.
5. A dashboard flags prompts whose distributions turned out odd.

## 7. Modes

- **MVP:** Daily, Archive (replay past days; doesn't count for streaks), Share.
- **V2:**
  - **Call it:** the player bets on their tier before the reveal; a correct call gives +15% distance.
  - **Duel:** a friend plays the same day, with a side-by-side reveal.
  - **White Swan Sunday:** once a week the most common answer wins, with an inverted, black page.
  - **Themed packs** and **Unlimited** mode.

**Share text** (it never includes answers):

```
Black Swan #142
◐●○●●◑◌
1,180 m from the flock · Dusk
blackswan.game
```

Glyphs: ○ White, ◌ Off the lake, ◑ Pale, ◐ Grey, ◕ Dusk, ● Black or Only one.

---

## 8. Design direction

**Mood:** a white page, black ink. The base is a clean, modern study app: Inter Tight, soft rounded cards and a faint grid behind the hero. On top of it sits one gesture that feels Japanese: sumi ink drawn with a single brush. It is minimal, with very black accents.

**Rules:**

1. **One stroke.** Every illustration is a single continuous calligraphic line, thick and thin like a broad nib held at about −35°. Nothing gets a fill unless something is rare.
2. **Black is the reward.** Black bands, black buttons and black ink mark the moments that matter. Greys only support. There are no other colours. Do not use red, blue or any accent hue.
3. **Quiet motion, ink-like.** The line draws itself once, ink blooms and rises slowly, and the numbers settle. Nothing bounces.

### 8.1 Tokens

```css
--black:   #060607;  /* full-bleed bands, toasts, share card, Only-one card */
--ink:     #0B0B0C;  /* text, stroke, buttons */
--graphite:#3A3B43;
--muted:   #6C6D78;
--faint:   #9A9BA5;
--line:    #E8E8EC;  /* hairlines, card borders */
--line-2:  #D9D9DF;
--sunk:    #F4F4F6;
--paper:   #FAFAFB;  /* section grounds */
--white:   #FFFFFF;  /* cards, swan stage */
--shadow:  0 1px 2px rgba(16,17,22,.04), 0 10px 30px -16px rgba(16,17,22,.22);
```

Night theme: paper and white become `#0B0C0F` and `#15161B`, text becomes `#F3F3F6`, and the black bands stay black. The swan stage stays a white card even at night, because it is paper.

### 8.2 Type

- **Display:** Inter Tight 650 to 700, letter-spacing −0.04em to −0.055em, line-height 0.95 to 1.05. Hero 104, section 46, prompt 34, tier line 52.
- **UI and body:** Inter 400 to 600, 16 px, line-height 1.6.
- **Numbers:** JetBrains Mono with tabular figures, for metres, percentages and puzzle numbers.
- Use sentence case everywhere. No uppercase eyebrows.

### 8.3 Shape and layout

- Controls have a radius of 12 and a minimum height of 46 px. Cards have a radius of 16 to 20, a 1 px `--line` border and `--shadow`. Chips are pills.
- The game layout uses two columns of equal width split by a hairline: prompt on the left, swan and reveal on the right. The content width is 1180 px.
- The hero sits over a 32 px grid at 5% ink, masked by a radial fade, as in the reference page.

### 8.4 The swan

- Use the single source paths from the reference page: `POLY` (the stroke as a variable-width ribbon), `CL` (the centreline, for the draw animation) and `REG` (the closed body region, for the ink).
- The eye is a 3.6 px dot that turns white once ink is at 0.7 or more.
- Ink fill: a clipPath of `REG` holds a wave-topped rectangle, translated on Y to `471 − level × 382` in viewBox units.
- Small swans (progress row, logo, toasts) are the same drawing without filters.

### 8.5 Sumi-ink animation (the signature)

Build every effect with plain SVG filters and CSS. No libraries are needed.

- **Brush draw:** a mask that holds the centreline with `pathLength=1`, animating `stroke-dashoffset` from 1 to 0 over 3.4 s with `cubic-bezier(.55,.05,.25,1)`. The mask stroke goes through a low-frequency `feTurbulence` plus `feDisplacementMap` (scale 18), so the leading edge looks like a wet brush and not a clean wipe.
- **Dry-brush edge:** the stroke itself goes through a fine `feTurbulence` (baseFrequency 0.8) plus a displacement of scale 3. A blurred copy at 28% opacity (`stdDeviation` 2.6) gives the paper bleed.
- **Ink wash:** the rising ink is filtered with turbulence (baseFrequency 0.011 0.022, 4 octaves) plus a displacement of scale 74 and a blur of 2.2. A second "halo" copy 60 units higher uses a displacement of 90, a blur of 14 and 50% opacity, so the ink seems to soak upward into the paper before the solid part arrives. The rise lasts 4.6 s on the hero and 1.6 s on reveals. The wave path also slides sideways forever, so the wash edge keeps moving gently.
- **Flick drops:** when the stroke ends at the tail, 3 or 4 small ink drops appear one after another over 50 to 80 ms each.
- **Reduced motion:** the stroke shows complete, the ink sits at its level, and there are no drops or waves.
- **Performance:** only the large swans (hero, reveal stage, summary, footer) use filters, never the minis.

### 8.6 Voice

The voice is short and dry. Examples: "Seven prompts. Same for everyone." · "Few saw it." · "Only 0.4% of the flock said the same." · "That one doesn't swim." · "You drifted 1,180 m from the flock."

---

## 9. Tech stack

- **Frontend:** Next.js (App Router) + TypeScript. Map the tokens to CSS variables (Tailwind is optional). Swans are inline SVG components, `<Swan level fx draw />`.
- **Backend:** Supabase (Postgres, Auth, RLS, Edge Functions) with pgvector.
- **Jobs:**
  - nightly: freeze the next set, then run the Flock for D+7
  - hourly: recompute provisional shares
  - day close: final scores and tier-change notifications
- **LLM:** a mix of models for the Flock, a small model for the judge, and a large model offline for drafting prompts.
- **Dictionary build:** a separate ETL repo that loads the dumps into Postgres and is versioned, for example `lexicon-2026-12`.

### 9.1 Data model

```
users(id, handle, lang, streak, best_streak)
days(id, puzzle_no, date, lang, status)
prompts(id, day_id, position, theme, text, constraints_json)
personas(id, lang, profile_json, lateral, model, temperature)
flock_answers(prompt_id, persona_id, raw, lexeme_id, cluster_id)
clusters(id, prompt_id, canonical, embedding, ai_count, human_count, prior)
answers(id, user_id, prompt_id, raw, lexeme_id, cluster_id, valid, distance_m, tier, provisional)
day_results(user_id, day_id, total_m, title, percentile, share_text)
+ dictionary tables (5.4)
```

### 9.2 API

- `GET /api/today` returns the day meta and the prompt texts.
- `POST /api/answer {prompt_id, raw}` returns `{valid, tier, ink, share, distance_m, provisional, top4[], me_row}`.
- `GET /api/day/:id/summary`

---

## 10. Screens (desktop, match the reference page)

1. **Today:** a two-column layout. The left column has the pill (No. 142 and the date), the big headline and the CTA with an `Enter` key hint. The right column has yesterday's swan and the friends' leaderboard.
2. **In play:** the left column has the progress swans, theme chip, prompt and answer field. The right column has the tier line, the metres, the swan with its ink, and the distribution.
3. **Summary:** the left column is a black panel with the metres, title, swan row, Share and Duel. The right column is a white paper card with the final swan.
4. **Archive**, **Profile** (streak, best day, swan collection) and **Settings** (language, theme, reduced motion).

---

## 11. MVP checklist

- [ ] Dictionary v1 loaded (EN and ES), with lemmatising, synonyms and categories working
- [ ] Persona library (1,000 per language) and a nightly Flock run with the anti-cleverness guard
- [ ] Human pilot calibration with ρ ≥ 0.7
- [ ] Daily loop end to end, fully playable from the keyboard
- [ ] Validation, clustering, long-tail prior and provisional scoring
- [ ] Swan component with brush draw, ink wash and drops, plus a reduced-motion fallback
- [ ] Share text, streaks and archive
- [ ] WCAG AA: tier names always shown as text, visible focus, keyboard only
