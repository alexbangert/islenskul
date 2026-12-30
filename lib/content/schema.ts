import { z } from "zod"

/** Single source of truth for all authored and generated content. */

export const posSchema = z.enum([
  "noun-m",
  "noun-f",
  "noun-n",
  "name-m",
  "name-f",
  "name-n",
  "verb",
  "adj",
  "adv",
  "prep",
  "conj",
  "pron",
  "num",
  "intj",
  "phrase",
])
export type Pos = z.infer<typeof posSchema>

export const errorTagSchema = z.enum([
  "accent",
  "typo",
  "wrong-case",
  "wrong-person",
  "wrong-number",
  "wrong-gender",
  "wrong-definiteness",
  "wrong-form",
  "word-order",
  "missing-word",
  "extra-word",
  "wrong-word",
  "comprehension",
])
export type ErrorTag = z.infer<typeof errorTagSchema>

export const pairSchema = z.object({
  is: z.string().min(1),
  de: z.string().min(1),
  note: z.string().optional(),
})
export type Pair = z.infer<typeof pairSchema>

export const voiceSchema = z.enum(["steinn", "salka", "bui", "ugla"])

/**
 * Icelandic answers may contain one gender slot: "Ég er {þreyttur|þreytt|þreytt}."
 * The three parts are the masculine, feminine and neuter form.
 */
const answersSchema = z.array(z.string().min(1)).min(1)

const exerciseBase = {
  id: z.string().regex(/^a1-\d{2}-[eb]\d{2}$/),
  explanation: z.string().min(1),
}

/** One word of the solution and wrong alternatives; yields choices and typed gaps. */
const gapSchema = z.object({
  word: z.string().min(1),
  /** Base form, shown as a hint when the gap is typed. */
  lemma: z.string().optional(),
  wrong: z.array(z.string().min(1)).min(2).max(3),
})

const gapped = {
  ...exerciseBase,
  gap: gapSchema,
  /** Typed already in the lesson; everything else is chosen there. */
  typed: z.boolean().optional(),
}

const choice = {
  options: z.array(z.string().min(1)).min(2).max(4),
  answer: z.number().int().nonnegative(),
}

/**
 * Sentence from base forms. Belongs to a grammar topic; the id names the
 * lesson whose vocabulary it needs ("a1-03-b01").
 */
const buildSchema = z.object({
  ...gapped,
  type: z.literal("build"),
  parts: z.array(z.string().min(1)).min(2),
  de: z.string(),
  accepted: answersSchema,
})

export const exerciseSchema = z.discriminatedUnion("type", [
  z.object({
    ...gapped,
    type: z.literal("translate"),
    de: z.string(),
    hint: z.string().optional(),
    accepted: answersSchema,
  }),
  // Typed gap: the learner inflects `lemma`.
  z.object({
    ...gapped,
    type: z.literal("inflect"),
    text: z.string().includes("___"),
    de: z.string(),
    lemma: z.string(),
    accepted: answersSchema,
  }),
  // Gap with given options.
  z.object({
    ...exerciseBase,
    type: z.literal("cloze"),
    text: z.string().includes("___"),
    de: z.string(),
    ...choice,
  }),
  z.object({
    ...gapped,
    type: z.literal("order"),
    de: z.string(),
    accepted: answersSchema,
  }),
  z.object({
    ...gapped,
    type: z.literal("listen"),
    de: z.string(),
    accepted: answersSchema,
  }),
  buildSchema,
  z.object({
    ...exerciseBase,
    type: z.literal("dialogue-choice"),
    line: pairSchema,
    ...choice,
  }),
])
export type Exercise = z.infer<typeof exerciseSchema>
export type ExerciseType = Exercise["type"]

/**
 * One screen of a bite. Exercises, dialogue lines, speaking and writing refer
 * to the lesson, so no text exists twice.
 */
export const biteStepSchema = z.discriminatedUnion("type", [
  // Work out a rule from examples; the rule is shown after the guess.
  z.object({
    type: z.literal("guess"),
    examples: z.array(pairSchema).min(1).max(3),
    question: z.string(),
    ...choice,
    optionsLang: z.enum(["is", "de"]),
    solution: pairSchema,
    rule: z.string(),
    note: z.string().optional(),
  }),
  z.object({ type: z.literal("words") }),
  z.object({ type: z.literal("pairs") }),
  z.object({ type: z.literal("exercise"), id: z.string() }),
  // Dialogue lines from..to; the learner chooses the lines of `you`.
  z.object({
    type: z.literal("chat"),
    from: z.number().int().nonnegative(),
    to: z.number().int().nonnegative(),
    you: z.string(),
    /** Line index -> wrong answers. */
    wrong: z.record(
      z.string(),
      z.array(z.object({ is: z.string(), why: z.string() })).min(1).max(3)
    ),
  }),
  /** Asks which form the learner uses for themselves; needed before any "{m|f|n}" answer. */
  z.object({ type: z.literal("self") }),
  /** Shows the table of a grammar topic's section. */
  z.object({ type: z.literal("table"), topic: z.string(), section: z.number().int().nonnegative() }),
  z.object({ type: z.literal("dialogue") }),
  z.object({ type: z.literal("speaking") }),
  z.object({ type: z.literal("writing") }),
])
export type BiteStep = z.infer<typeof biteStepSchema>

export const biteSchema = z.object({
  id: z.string().regex(/^[a-z-]+$/),
  title: z.string(),
  /** What the learner can do afterwards. */
  can: z.string(),
  /** Grammar topic to look things up. */
  topic: z.string().optional(),
  /** New words ("heita.verb"), each in a sentence unless it stands alone. */
  words: z.array(z.object({ id: z.string(), example: pairSchema.optional() })).max(5),
  steps: z.array(biteStepSchema).min(1).max(10),
})
export type Bite = z.infer<typeof biteSchema>

export const lessonSchema = z.object({
  id: z.string().regex(/^a1-\d{2}$/),
  intro: z.object({
    text: z.string(),
    phrases: z.array(pairSchema).min(3),
  }),
  dialogue: z.object({
    title: z.string(),
    setting: z.string(),
    speakers: z.record(
      z.string(),
      z.object({ name: z.string(), voice: voiceSchema })
    ),
    lines: z.array(pairSchema.extend({ speaker: z.string() })).min(4),
    questions: z
      .array(z.object({ question: z.string(), ...choice }))
      .min(1),
  }),
  exercises: z.array(exerciseSchema).min(10),
  writing: z.object({
    prompt: z.string(),
    hints: z.array(z.string()),
    sample: pairSchema,
    checklist: z.array(z.string()).min(2),
  }),
  speaking: z.object({
    setting: z.string(),
    partner: z.object({ name: z.string(), voice: voiceSchema }),
    turns: z
      .array(
        z.object({
          partner: pairSchema,
          task: z.string(),
          options: z
            .array(
              pairSchema.extend({
                ok: z.boolean(),
                feedback: z.string(),
              })
            )
            .min(2),
        })
      )
      .min(3),
    closing: pairSchema.optional(),
  }),
  /** The lesson in small portions: meet the words, find the rule, use both. */
  bites: z.array(biteSchema).min(1),
})
export type Lesson = z.infer<typeof lessonSchema>

export const curriculumSchema = z.object({
  chapters: z.array(
    z.object({
      id: z.number().int(),
      title: z.string(),
      lessons: z.array(
        z.object({
          id: z.string(),
          title: z.string(),
          goals: z.array(z.string()).min(1),
          grammar: z.array(z.string()),
          /** For content authors only. */
          notes: z.string().optional(),
          /** "lemma|pos|German" */
          words: z.array(z.string().regex(/^[^|]+\|[^|]+\|[^|]+$/)),
        })
      ),
    })
  ),
})
export type Curriculum = z.infer<typeof curriculumSchema>

/** Authored table request; the forms are filled in from BÍN. */
export const tableSpecSchema = z.object({
  title: z.string(),
  columns: z.array(z.string()),
  rows: z.array(
    z.object({
      label: z.string(),
      /** Each cell: "lemma|pos|BÍN tag", or "=text" for a literal. */
      cells: z.array(z.string()),
    })
  ),
})

export const grammarTopicSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  sections: z.array(
    z.object({
      heading: z.string(),
      paragraphs: z.array(z.string()),
      table: tableSpecSchema.optional(),
      examples: z.array(pairSchema).default([]),
    })
  ),
  pitfalls: z.array(
    z.object({ wrong: z.string(), right: z.string(), why: z.string() })
  ),
  build: z.array(buildSchema).default([]),
})

export interface GrammarTable {
  title: string
  columns: string[]
  /** `quiz` cells come from BÍN and can be practised. */
  rows: { label: string; cells: { text: string; quiz: boolean }[] }[]
}
/** Generated topic: like the authored one, with table forms filled in. */
export type GrammarTopic = Omit<z.infer<typeof grammarTopicSchema>, "sections"> & {
  sections: {
    heading: string
    paragraphs: string[]
    table?: GrammarTable
    examples: Pair[]
  }[]
}

export const wordSchema = z.object({
  id: z.string(),
  is: z.string(),
  pos: posSchema,
  de: z.string(),
  lesson: z.string(),
  binId: z.number().nullable(),
  /** The bite that introduces the word. */
  bite: z.string().optional(),
  /** Feminine form of an adjective, if it differs and adjective forms are known by then. */
  feminine: z.string().optional(),
})
export type Word = z.infer<typeof wordSchema>

/** form (lowercase) -> [lemma, BÍN tag][] */
export type FormIndex = Record<string, [lemma: string, tag: string][]>
