import { nounGender } from "@/lib/content/gender"
import type { Exercise, Word } from "@/lib/content/schema"
import { t } from "@/lib/strings"

/** How an item is asked. The same sentence can appear in several formats. */
export type Format = "choose" | "card" | "gap" | "type"

/** Anything that can be asked. */
export type Item = {
  id: string
  /** Comes back for review. */
  reviewed: boolean
} & (
  | { kind: "exercise"; exercise: Exercise }
  | { kind: "word"; word: Word }
)
export interface Task {
  item: Item
  format: Format
  /** Cards ask for recognition first and for recall later. */
  recall?: boolean
}
export type Rng = () => number

export const wordItem = (word: Word): Item => ({ kind: "word", id: word.id, reviewed: true, word })

export function formatsOf(item: Item): Format[] {
  if (item.kind === "word") return ["choose", "card", "type"]
  // A card would show the very pronoun that is asked for.
  return item.exercise.type === "cloze" ? ["choose", "gap"] : ["choose", "card", "gap", "type"]
}

const NEW = { choose: 55, card: 30, gap: 15, type: 0 }
const MIDDLE = { choose: 15, card: 25, gap: 40, type: 20 }
const FIRM = { choose: 0, card: 0, gap: 30, type: 70 }

export function weightsFor(box: number, moreTyping: boolean): Record<Format, number> {
  const level = Math.min((box === 0 ? 0 : box <= 2 ? 1 : 2) + (moreTyping ? 1 : 0), 2)
  return [NEW, MIDDLE, FIRM][level]
}

export function pickFormat(item: Item, box: number, moreTyping: boolean, rng: Rng): Format {
  const formats = formatsOf(item)
  const weights = weightsFor(box, moreTyping)
  const total = formats.reduce((sum, f) => sum + weights[f], 0)
  if (total === 0) return formats[formats.length - 1]
  let r = rng() * total
  for (const f of formats) {
    r -= weights[f]
    if (r < 0) return f
  }
  return formats.findLast((f) => weights[f] > 0)!
}

const EASY: ReadonlySet<Format> = new Set<Format>(["choose", "card"])

/** Recognising is not knowing, unless the item offers nothing harder. */
export const isEasy = (item: Item, format: Format) =>
  EASY.has(format) && formatsOf(item).some((f) => !EASY.has(f))

/** Units never ask for typing, unless the learner wants more of it. */
export const unitFormat = (e: Exercise, moreTyping: boolean): Format =>
  moreTyping ? (e.type === "cloze" ? "gap" : "type") : "choose"

export type Instruction = "build" | "cloze" | "choose" | "word" | "gap" | "card"

interface BaseView {
  instruction: Instruction
  explanation: string
}
export interface ChoiceView extends BaseView {
  kind: "choice"
  de: string
  /** Sentence with "___". */
  frame?: string
  options: string[]
  answer: number
  /** Full correct sentences, to name the mistake. */
  accepted: string[]
}
export interface TypedView extends BaseView {
  kind: "typed"
  de: string
  frame?: string
  parts?: string[]
  lemma?: string
  accepted: string[]
}
export interface CardView extends BaseView {
  kind: "card"
  is: string
  de: string
  gender?: "m" | "f" | "n"
  recall: boolean
}
export type View = ChoiceView | TypedView | CardView

export function shuffle<T>(list: T[], rng: Rng): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function mixed(right: string, wrong: string[], rng: Rng) {
  const options = shuffle([right, ...wrong], rng)
  return { options, answer: options.indexOf(right) }
}

/** The sentence with a gap for the word in question. */
export function gapOf(e: Exercise) {
  if (e.type === "cloze") return { frame: e.text, fill: e.options[e.answer] }
  const word = new RegExp(`(?<!\\p{L})${e.gap.word}(?!\\p{L})`, "u")
  return { frame: e.accepted[0].replace(word, "___"), fill: e.gap.word }
}

const glosses = (w: Word) =>
  w.de.replace(/\([^)]*\)/g, "").split(",").map((g) => g.trim().toLowerCase())

/** Wrong options: known words of the same kind that cannot mean the same. `words` is in teaching order. */
export function wordOptions(word: Word, words: Word[], rng: Rng): string[] {
  const own = new Set(glosses(word))
  const kind = (w: Word) => w.pos.split("-")[0]
  const known = words.slice(0, words.findLastIndex((w) => w.unit === word.unit) + 1)
  const pool = known.filter((w) => w.is !== word.is && !glosses(w).some((g) => own.has(g)))
  const same = shuffle(pool.filter((w) => kind(w) === kind(word)), rng)
  const other = shuffle(pool.filter((w) => kind(w) !== kind(word)), rng)
  return [...new Set([...same, ...other].map((w) => w.is))].slice(0, 3)
}

export function present({ item, format, recall = false }: Task, words: Word[], rng: Rng): View {
  if (item.kind === "word") {
    const { is, de } = item.word
    const gender = nounGender(item.word)
    const explanation = `${is} = ${de}${gender ? ` (${t.gender[gender]})` : ""}`
    if (format === "card") return { kind: "card", instruction: "card", explanation, is, de, gender, recall }
    if (format === "choose") {
      return { kind: "choice", instruction: "word", explanation, de, accepted: [is], ...mixed(is, wordOptions(item.word, words, rng), rng) }
    }
    return { kind: "typed", instruction: "word", explanation, de, accepted: [is] }
  }

  const e = item.exercise
  const { explanation, de } = e
  const { frame, fill } = gapOf(e)
  const accepted = e.type === "cloze" ? [frame.replace("___", fill)] : e.accepted
  switch (format) {
    case "card":
      return { kind: "card", instruction: "card", explanation, is: accepted[0], de, recall }
    case "choose":
      if (e.type === "cloze") {
        return { kind: "choice", instruction: "cloze", explanation, de, frame, accepted, options: e.options, answer: e.answer }
      }
      return {
        kind: "choice", instruction: "choose", explanation, de, accepted,
        ...mixed(accepted[0], e.gap.wrong.map((w) => frame.replace("___", w)), rng),
      }
    case "gap":
      return { kind: "typed", instruction: "gap", explanation, de, frame, lemma: e.type === "build" ? e.gap.lemma : undefined, accepted: [fill] }
    default:
      return { kind: "typed", instruction: "build", explanation, de, parts: e.type === "build" ? e.parts : undefined, accepted }
  }
}
