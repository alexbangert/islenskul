# Íslenska – Meine Isländisch-Akademie

Learn Icelandic grammar with everyday words, for German speakers. The grammar is the path (gender, nominative, accusative, ...), the vocabulary is its material. Installable PWA, works offline, no server logic and no LLM at runtime.

## Run

```bash
npm install
npm run dev                       # development, without service worker
npm run build && npm run start    # production, with offline support
```

## Checks

```bash
npm test               # answer checker, review schedule, content schema
npm run test:e2e       # browser tests against the production build
npm run typecheck && npm run lint
```

## Content

| Path | Purpose |
| --- | --- |
| `content/vocabulary.json` | All words with their level. Nouns also have a declension `pattern`, `groups` that decide which sentences make sense, and their German gender |
| `content/frames.json` | Sentences with a place for a noun ("Ég sé ___."), the case they need and the `groups` that fit |
| `content/stages/` | The path: stages made of small units (at most 6 new words, 10 steps). The validator rejects anything, wrong options included, that uses a word before it was introduced |
| `drill` steps | One exercise per word for a skill: `gender`, `NFET` (nominative) or `ÞFET` (accusative). `frames` limits the sentences |
| `content/generated/drills.json` | Every noun in every frame that fits, built by `pipeline/drills.py`. A skill (`hestur.noun-m:ÞFET`) is reviewed as a whole, with a changing sentence. The nominative is not reviewed, as it is the word itself (`isReviewed` in `lib/review.ts`) |
| `content/grammar/` | Topics to look up; `skill` adds free practice with the nouns learnt so far |
| `lib/exercise/formats.ts` | Which format an item is asked in, weighted by its review box |
| `content/generated/`, `public/data/`, `public/audio/` | Generated, do not edit |
| `lib/content/schema.ts` | Format of all content files |

`npm run content` fills in forms from BÍN, builds the drills, validates every sentence and renders missing audio. Set up once:

```bash
python3 -m venv pipeline/.venv
pipeline/.venv/bin/pip install -r pipeline/requirements.txt
mkdir -p pipeline/voices && cd pipeline/voices
for v in salka; do for e in onnx onnx.json; do
  curl -fLO "https://huggingface.co/rhasspy/piper-voices/resolve/main/is/is_IS/$v/medium/is_IS-$v-medium.$e"
done; done
```

To add nouns: enter them in `vocabulary.json`, teach them in a unit, use them in `drill` steps and run `npm run content`.

`pipeline/test_validate.py` proves that the validator catches typical mistakes. `pipeline/validate.py --list` prints every sentence with its translation, `--options` the wrong options that no rule proves wrong.
