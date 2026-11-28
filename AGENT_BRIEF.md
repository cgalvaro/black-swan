# Brief for the lead design agent: Black Swan

**Read this first.** Everything in this folder is a **base, not the final design**. `BLACK_SWAN_SPEC.md` (mechanics, the AI Flock, the dictionary, tokens) and `black-swan-design-system.html` (a working prototype of the visual system) set the direction. Your job is to take them much further. Be **super ambitious with the style**: aim for a site that would win an Awwwards Site of the Day, not a tidy template.

## References

- **Genre reference:** https://krillion.io/ is "One in a Krillion", a daily game where rare answers score more and your diver goes deeper. Study its loop and pacing. **Do not** copy its UI, copy or ocean theme.
- **Owner's design taste:** https://github.com/cgalvaro/Finales_ICAI_122026 (open `index.html`). It shows the base he likes: white, Inter Tight with tight tracking, soft rounded cards, a faint engineering grid in the hero, generous air, a clean product feel.
- **The twist he wants on top of that base:** minimalist overall, with **very black accents** and **sumi-e / Chinese ink brush** motion. The swan is **one continuous black brush stroke** that looks beautiful. It must never feel generic or like "AI slop".

## What must survive

- A single-stroke swan drawn with a calligraphic thick and thin line. Rarity is shown as **ink filling the swan**, from White (empty) to Black (full).
- Only black and white. No accent hues. Black is the reward.
- **Desktop first**, played with the keyboard (Enter to release, Enter for the next prompt).
- The mechanics, Flock and dictionary from the spec.

## Where to push

1. **The swan as a hero object.** Hand-tune a better single-line swan: more grace in the S-neck, a better head and bill, perhaps one ruffled wing curl, all in one stroke. You can vary it by tier and by state (gliding, preening, taking off) as long as each version stays a single line.
2. **Ink as the language of the interface.**
   - Brush-drawn transitions between screens.
   - Ink bleeding into paper texture on reveals.
   - Dry-brush underlines on the active prompt.
   - Ink drops for metres gained.
   - The summary as an ink-wash scroll painting (a lake with the flock as faint strokes and your swan as the darkest one).
3. **Paper and material.** A subtle washi or rice-paper grain on the light ground, real depth in the black bands, and perhaps a red seal stamp (hanko) as the *only* non-black mark on a Black Swan day. Propose it; the owner decides.
4. **Typography moments.** Huge Inter Tight numbers for the metres, and the tier line set like a verdict.
5. **Motion choreography.** One signature sequence per screen. Everything else stays still. Respect `prefers-reduced-motion`.

## Questions (content quality)

Prompts must be **medium to hard but interesting**: easy to answer, but you have to think to answer *well*. A rare answer should make another player say "oh, nice". Follow section 6 of the spec: the daily difficulty curve, the "what makes a good prompt" rules and the example bank. Write at least **30 new prompts** (EN, plus ES written natively), tagged by difficulty and theme.

## Deliverables

1. `black-swan-design-system-v2.html`: one self-contained HTML file (Google Fonts allowed, no other external assets). It covers the full system and the desktop screens (Today, In play, Reveal, Summary, Archive), with a playable demo of the loop.
2. An updated `BLACK_SWAN_SPEC.md` with the new design rules, animation specs and the expanded prompt bank.
3. A short `DESIGN_NOTES.md`: the concept, what changed from the base, and open decisions for the owner.

Deliverables are in English. The owner talks in Spanish.
