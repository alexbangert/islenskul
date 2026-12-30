import type { Word } from "./schema"

/** Grammatical gender of a noun, taken from its part of speech ("noun-f"). */
export const nounGender = (word: Pick<Word, "pos">) =>
  word.pos.startsWith("noun-") ? (word.pos.slice(5) as "m" | "f" | "n") : undefined
