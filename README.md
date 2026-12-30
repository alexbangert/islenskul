# Íslenska – Meine Isländisch-Akademie

Icelandic course (A1) for German speakers. Installable PWA, works offline, no server logic and no LLM at runtime.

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
| `content/curriculum.json` | Words and grammar topics per lesson, in teaching order |
| `content/lessons/`, `content/grammar/` | Authored texts |
| `build` in `content/grammar/*.json` | Sentence-building tasks; the id names the lesson whose vocabulary they need (`a1-03-b01`) |
| `gap` in every exercise | One word of the solution plus wrong forms; choices and typed gaps are built from it |
| `typed` in a lesson exercise | Typed in the lesson already (2–3 per lesson); the rest is chosen |
| `bites` in a lesson | Small portions (at most 5 new words, 10 screens) that refer to the texts of the lesson. Words come first, each with an `example`; the validator rejects anything, wrong options included, that uses a word before it was introduced. Dialogue, speaking and writing wait for the last bite |
| `self` and `table` steps | Ask how learners speak of themselves (required before any `{m\|f\|n}` answer); show a grammar table |
| `lib/exercise/formats.ts` | Which format an item is asked in, weighted by its review box |
| `content/generated/`, `public/data/`, `public/audio/` | Generated, do not edit |
| `lib/content/schema.ts` | Format of all content files |

`npm run content` fills in forms from BÍN, validates every sentence and renders missing audio. Set up once:

```bash
python3 -m venv pipeline/.venv
pipeline/.venv/bin/pip install -r pipeline/requirements.txt
mkdir -p pipeline/voices && cd pipeline/voices
for v in salka steinn ugla bui; do for e in onnx onnx.json; do
  curl -fLO "https://huggingface.co/rhasspy/piper-voices/resolve/main/is/is_IS/$v/medium/is_IS-$v-medium.$e"
done; done
```

`pipeline/test_validate.py` proves that the validator catches typical mistakes.
