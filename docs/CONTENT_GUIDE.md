# Black Swan: content guide (v1.0)

The prompts are the product. This guide tells you how to write a day of prompts and the flock table behind each one. Check your work with `node tools/validate-content.mjs <lang>`; it must report 0 errors.

## 1. What a good prompt is

A pub quiz crossed with a lateral thinking puzzle. Anyone can answer; answering *well* takes knowledge or a sideways step. A rare answer should make another player say "oh, nice", not "what?".

A prompt is good when:

- the first answer is easy and comes in a second;
- there are hundreds of valid answers and most people know only a handful;
- there is **asymmetric knowledge**: an expert, a traveller or a cook knows fifty more;
- a precise constraint opens doors instead of closing them ("A capital city that isn't its country's largest city.");
- you want to see what everyone else said.

Shapes that work: a cross-domain jump ("Something both a chef and a surgeon use."), a hidden playground ("A famous thing invented by accident."), a tight constraint ("An animal smaller than a mouse that isn't an insect."), a riddle with many readings ("Something with teeth that can't bite.").

Never write:

- trivia with one right answer;
- lists so small the top answer passes 40% (colours, days, planets);
- spaces so narrow there are fewer than about 60 defensible answers;
- prompts that reward nonsense or private in-jokes;
- anything political, religious, sexual, about tragedy, illness or real living people's failings;
- prompts whose answers depend on the current year or go stale.

Text rules: sentence case, ends with a period, at most 90 characters, no en or em dashes, no question form ("Something that...", "A word that...", not "What is...?").

## 2. A day

Seven prompts, in this order of difficulty:

| Position | Level | Feel |
|---|---|---|
| 1 | `warm` | Wide open, gentle, everyday. Everyone has an answer. |
| 2, 3, 4 | `medium` | A little knowledge or one precise constraint. |
| 5, 6 | `hard` | A double constraint, or a domain where people know three or four answers and hundreds exist. |
| 7 | `lateral` | A reframing or riddle with many valid readings. `kind` and `theme` are both `lateral`. |

Within a day: at least five different themes, no two prompts on the same subject, at least one `constraint` prompt. Across the ten days: no repeated prompt, and no theme used more than about ten times.

Themes: `everyday`, `food`, `travel`, `science`, `history`, `culture`, `sport`, `language`, `markets`, `nature`, `lateral`. Kinds: `open`, `constraint`, `lateral`.

## 3. The flock table

For every prompt you write the answers of **2,000 simulated people**. You are simulating a real crowd, and real crowds are lazy: about 70% say the first thing that comes to mind, 25% think for a second, 5% think sideways. Do not make the flock clever. The head of the table must look like what people on a bus would actually say.

```json
{
  "id": "en-01-5",
  "theme": "history",
  "kind": "open",
  "level": "hard",
  "text": "A famous thing that was invented by accident.",
  "clusters": [
    { "a": "Penicillin", "w": 472, "alt": ["penicilin", "antibiotics", "the antibiotic"] },
    { "a": "The microwave oven", "w": 242, "alt": ["microwave", "microwaves"], "note": "A radar engineer noticed the chocolate bar in his pocket had melted." },
    { "a": "Post-it notes", "w": 196, "alt": ["post it", "postit", "sticky notes", "post-its"] },
    { "a": "Play-Doh", "w": 4, "alt": ["playdoh", "play doh", "plasticine"], "gem": true, "note": "It was sold as wallpaper cleaner until children got hold of it." }
  ],
  "rejects": [
    { "match": ["the wheel", "fire"], "why": "Nobody knows how that one happened." }
  ]
}
```

### 3.1 Rules the validator enforces

- At least **40 clusters** per prompt (aim for 45 to 60).
- Weights `w` are integers of at least 0 (at least one above 0), sorted descending, and **sum to exactly 2,000**.
- The top cluster holds **12% to 40%** (`w` 240 to 800).
- At least **14 clusters with `w` of 6 or less** (0.3%), and at least **6 with `w` of 2 or less** (0.1%): this long tail is where black swans live.
- A cluster with `w` 0 (nobody in the simulation said it) still matches by answer, alias and fuzzy, and shows its note, but scores as uncharted like a lexicon answer and is left out of the flock distribution, top answers and the percentile.
- **Exactly one `gem`**, with `w` of 4 or less (0.2%) and a `note`.
- Cluster text `a`: at most 32 characters, sentence case, as you would display it ("The microwave oven", "Ship in a bottle").
- No answer or alias may collide with another cluster's after normalisation (the normaliser lowercases, strips accents, punctuation and leading articles, and crudely singularises, so "Keys", "the key" and "key" are the same).
- Notes at most 110 characters, reject reasons at most 80. No en or em dashes anywhere.
- A warning if fewer than 8 clusters have a note.

### 3.2 Shaping a believable distribution

- The curve is steep, then long. A typical shape for 50 clusters: 440, 280, 190, 140, 110, 90, 76, 64, 54, 46, 40, 34, 30, 26, 22, 20, 18, 16, 14, 12, 12, 10, 10, 8, 8, 8, 6, 6, 6, 6, 4, 4, 4, 4, 4, 4, 4, 2, 2, 2 ... Vary it by prompt: a riddle with a famous answer has a taller head; a wide-open warm-up is flatter.
- The top answers are the obvious ones, not the best ones.
- Put the wonderful answers in the tail at `w` 2 to 10 (0.1% to 0.5%). The current counts are interim, scaled from the earlier tables; a later simulation will give true counts, down to 1 (0.05%, which scores 330 m; only the "only one" tier scores the 400 m cap).
- Think about who knows what: regional answers, professional answers, generational answers each get a few people.
- For Spanish, simulate a Spanish-speaking flock (mostly Spain, some Latin America). Answers, brands, foods and references must be the ones that crowd would give. Write natively; do not translate the English days.

### 3.3 Aliases (`alt`)

Generous aliases are what make the game feel fair. For each cluster list the other ways a person would type it: spelling variants and common misspellings, with and without brand punctuation, synonyms that mean the same answer, shorter and longer phrasings, and for Spanish the regional words. Do not list plural or article variants, the normaliser handles them. Two different answers must stay two clusters ("Piano keys" and "Keys" are not aliases). Typical: 2 to 6 aliases for head clusters, 0 to 3 in the tail.

### 3.4 Notes

A note is one line shown when a player lands on that cluster: the story that makes the answer delightful. Write notes for the gem (required) and for at least 8 other clusters, favouring the tail.

- Only write a note you are **certain is true**. If you are not sure of a fact, leave the note out. A wrong fact is worse than no note.
- Dry and short. A fact, not a compliment. "It was sold as wallpaper cleaner until children got hold of it." Not "Great answer!".

### 3.5 Traps (`trap: true`)

The famously obscure answer that everyone reaches for to look clever, and that therefore is not rare: "tomato" for a fruit that passes as a vegetable, "Canberra" for a capital that is not the largest city. Flag at most one or two per prompt, only where it is real, and give it the weight it deserves (usually 3% to 15%).

### 3.6 The gem (`gem: true`)

The answer you would be proudest to have given: real, verifiable, surprising, and obviously right once you hear it. One per prompt, `w` 20 or less, with its story as the note.

### 3.7 Rejects

Answers that look plausible but are wrong, with a dry reason: the thing the prompt excludes ("zebra" for "black and white that isn't a zebra"), a common misconception, an answer that ignores the constraint. Two to six per prompt where they exist. A reject must not collide with any accepted answer.

### 3.8 The lexicon (`lexicon`, optional)

The answer list is closed: a typed answer counts only if it is a cluster answer, an alias, or an entry of the prompt's `lexicon`. The lexicon holds extra valid answers that none of the two thousand simulated players gave, so a real, sensible answer is not rejected just because the flock missed it. A lexicon hit scores as uncharted (150 m, provisional), never from the flock. Entries also feed the autocomplete.

```json
"lexicon": ["Ice cube tray", "Broken umbrella", "Spare fuse"]
```

Rules (the validator enforces them): an array of non-empty strings, display form in sentence case, at most 32 characters and 5 words each, no en or em dashes, no duplicates after normalisation. An entry that duplicates a cluster answer or alias is only a warning (the cluster wins), as is one on the reject list (the reject wins). Aim for the answers a thoughtful person might defensibly type; hundreds per prompt are fine. The field may be missing or empty: everything works without it, with a closed list of just the clusters.

## 4. Files

```
src/content/<lang>/index.json        {"lang": "en", "days": 10}
src/content/<lang>/day-01.json       {"lang": "en", "day": 1, "prompts": [ ...7 ]}
...
src/content/<lang>/day-10.json
```

Prompt ids are `<lang>-<day, two digits>-<position 1 to 7>`. UTF-8, two-space indentation, one cluster per line.

## 5. Example prompts (do not reuse more than five of these per language)

Warm: Something people keep in a drawer for ten years. · Something you'd grab if the house was on fire. · A smell that takes you straight back to childhood.

Medium: Something both a chef and a surgeon use. · A food named after a place. · A word that sounds rude but isn't. · A country whose flag has no red in it. · A sport where you move backwards to win.

Hard: An animal smaller than a mouse that isn't an insect. · A capital city that isn't its country's largest city. · A chemical element you could find in a kitchen. · A job that existed in 1900 and still exists unchanged.

Lateral: Something that gets wetter the more it dries. · Something black and white that isn't a zebra. · Something with teeth that can't bite. · Something you break by saying its name.
