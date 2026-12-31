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
])
export type ErrorTag = z.infer<typeof errorTagSchema>

export const pairSchema = z.object({
  is: z.string().min(1),
  de: z.string().min(1),
  note: z.string().optional(),
})
export type Pair = z.infer<typeof pairSchema>

/** What a drill practises: replacing a noun by its pronoun, or putting it into a case (BÍN tag). */
export const skillSchema = z.enum(["gender", "NFET", "ÞFET"])
export type Skill = z.infer<typeof skillSchema>

export const patternSchema = z.enum(["m-strong", "m-i", "f-a", "f-none", "n"])
export type Pattern = z.infer<typeof patternSchema>

export const vocabularySchema = z.object({
  /** How a noun changes; one example stands for each pattern. */
  patterns: z.record(patternSchema, z.object({ title: z.string(), example: z.string() })),
  /** "Anna|name-f": may appear in any sentence without being taught. */
  names: z.array(z.string().regex(/^[^|]+\|name-[mfn]$/)),
  words: z.array(
    z.object({
      is: z.string(),
      pos: posSchema,
      de: z.string(),
      level: z.enum(["A1", "A2", "B1", "B2"]),
      /** The rest is for nouns only. */
      pattern: patternSchema.optional(),
      /** Decides which sentence frames make sense. */
      groups: z.array(z.enum(["person", "family", "animal", "thing", "food", "place"])).optional(),
      deGender: z.enum(["m", "f", "n"]).optional(),
      /** German accusative, if the noun changes ("Jungen"). */
      deAcc: z.string().optional(),
    })
  ),
})

/** A sentence with a place for a noun. */
export const framesSchema = z.array(
  z.object({
    id: z.string().regex(/^[a-z-]+$/),
    case: skillSchema.exclude(["gender"]),
    is: z.string().includes("___"),
    de: z.string().regex(/\{k?ein\}/),
    /** Base forms of the other words. */
    parts: z.array(z.string()).min(1),
    groups: z.array(z.string()).min(1),
  })
)

const exerciseBase = {
  /** Unique within its drill. */
  id: z.string(),
  /** The unit from which all its words are known. */
  unit: z.string(),
  de: z.string(),
  explanation: z.string().min(1),
}

export const exerciseSchema = z.discriminatedUnion("type", [
  // Gap with given options.
  z.object({
    ...exerciseBase,
    type: z.literal("cloze"),
    text: z.string().includes("___"),
    options: z.array(z.string().min(1)).min(2).max(4),
    answer: z.number().int().nonnegative(),
  }),
  // Sentence from base forms.
  z.object({
    ...exerciseBase,
    type: z.literal("build"),
    parts: z.array(z.string().min(1)).min(2),
    accepted: z.array(z.string().min(1)).min(1),
    /** One word of the solution and wrong alternatives; yields choices and typed gaps. */
    gap: z.object({
      word: z.string().min(1),
      /** Base form, shown as a hint when the gap is typed. */
      lemma: z.string(),
      wrong: z.array(z.string().min(1)).min(2).max(3),
    }),
  }),
])
export type Exercise = z.infer<typeof exerciseSchema>
export type ExerciseType = Exercise["type"]

/** One skill of one word ("hestur.noun-m:ÞFET"), reviewed as a whole with changing sentences. */
export const drillSchema = z.object({
  id: z.string(),
  word: z.string(),
  skill: skillSchema,
  pattern: patternSchema,
  exercises: z.array(exerciseSchema).min(1),
})
export type Drill = z.infer<typeof drillSchema>

/** One screen of a unit, or a series of exercises. */
export const unitStepSchema = z.discriminatedUnion("type", [
  // Work out a rule from examples; the rule is shown after the guess.
  z.object({
    type: z.literal("guess"),
    examples: z.array(pairSchema).min(1).max(3),
    question: z.string(),
    options: z.array(z.string().min(1)).min(2).max(4),
    answer: z.number().int().nonnegative(),
    optionsLang: z.enum(["is", "de"]),
    solution: pairSchema,
    rule: z.string(),
    note: z.string().optional(),
  }),
  z.object({ type: z.literal("words") }),
  z.object({ type: z.literal("pairs") }),
  /** Shows the table of a grammar topic's section. */
  z.object({ type: z.literal("table"), topic: z.string(), section: z.number().int().nonnegative(), text: z.string() }),
  /** One exercise per word. */
  z.object({
    type: z.literal("drill"),
    skill: skillSchema,
    words: z.array(z.string()).min(1).max(10),
    /** Only these sentence frames, if given. */
    frames: z.array(z.string()).optional(),
  }),
])
export type UnitStep = z.infer<typeof unitStepSchema>

export const unitSchema = z.object({
  id: z.string().regex(/^[a-z-]+$/),
  title: z.string(),
  /** What the learner can do afterwards. */
  can: z.string(),
  /** Grammar topic to look things up. */
  topic: z.string(),
  /** New words ("eiga.verb"), each in a sentence. */
  words: z.array(z.object({ id: z.string(), example: pairSchema })).max(6),
  steps: z.array(unitStepSchema).min(1).max(10),
})
export type Unit = z.infer<typeof unitSchema>

export const stageSchema = z.object({
  id: z.string().regex(/^[a-z-]+$/),
  number: z.number().int().positive(),
  title: z.string(),
  goal: z.string(),
  units: z.array(unitSchema).min(1),
})
export type Stage = z.infer<typeof stageSchema>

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
  order: z.number().int(),
  /** Can be practised freely with the nouns learnt so far. */
  skill: skillSchema.optional(),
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
  level: z.string(),
  stage: z.string(),
  /** The unit that introduces the word. */
  unit: z.string(),
})
export type Word = z.infer<typeof wordSchema>

/** form (lowercase) -> [lemma, BÍN tag][] */
export type FormIndex = Record<string, [lemma: string, tag: string][]>
