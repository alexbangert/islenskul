import type { Exercise, ExerciseType, Word } from "@/lib/content/schema"

/** How an item is asked. The same sentence can appear in several formats. */
export type Format = "choose" | "card" | "gap" | "order" | "type"

/** Anything that can be scheduled for review. */
export type Item = { id: string; lessonId: string } & (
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

export const exerciseItem = (exercise: Exercise): Item => ({
  kind: "exercise",
  id: exercise.id,
  lessonId: exercise.id.slice(0, 5),
  exercise,
})
export const wordItem = (word: Word): Item => ({
  kind: "word",
  id: word.id,
  lessonId: word.lesson,
  word,
})

/** Names such as "Anna" teach nothing on a card. */
export const isReviewable = (w: Word) =>
  w.is.toLowerCase() !== w.de.toLowerCase()

export function formatsOf(item: Item): Format[] {
  if (item.kind === "word") return ["choose", "card", "type"]
  switch (item.exercise.type) {
    case "dialogue-choice":
      return ["choose"]
    case "cloze":
      return ["choose", "card", "gap"]
    case "order":
      return ["choose", "card", "order", "type"]
    default:
      return ["choose", "card", "gap", "type"]
  }
}

const NEW = { choose: 55, card: 30, gap: 15, type: 0 }
const MIDDLE = { choose: 15, card: 25, gap: 40, type: 20 }
const FIRM = { choose: 0, card: 0, gap: 30, type: 70 }

export function weightsFor(box: number, moreTyping: boolean): Record<Format, number> {
  const level = Math.min((box === 0 ? 0 : box <= 2 ? 1 : 2) + (moreTyping ? 1 : 0), 2)
  const w = [NEW, MIDDLE, FIRM][level]
  // Ordering words is about as hard as filling a gap.
  return { ...w, order: w.gap }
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

/** In the lesson: choose first, type the few marked sentences last. */
export function lessonTasks(exercises: Exercise[], moreTyping: boolean): Task[] {
  const format = (e: Exercise): Format => {
    if (e.type === "order") return "order"
    if (e.type === "cloze" || e.type === "dialogue-choice") return "choose"
    if (!moreTyping && !e.typed) return "choose"
    return e.type === "inflect" ? "gap" : "type"
  }
  const tasks = exercises.map((e) => ({ item: exerciseItem(e), format: format(e) }))
  if (moreTyping) return tasks
  const typed = (x: Task) => x.format === "type" || x.format === "gap"
  return [...tasks.filter((x) => !typed(x)), ...tasks.filter(typed)]
}

/** The format under which attempts from before formats existed are counted. */
export function formatOfType(type: ExerciseType | "word"): Format {
  if (type === "cloze" || type === "dialogue-choice") return "choose"
  if (type === "inflect") return "gap"
  return type === "order" ? "order" : "type"
}

export type Instruction = ExerciseType | "choose" | "choose-heard" | "word" | "gap" | "gap-heard" | "card"

/** Texts may still contain the gender slot; components resolve it. */
interface BaseView {
  instruction: Instruction
  explanation: string
}
export interface ChoiceView extends BaseView {
  kind: "choice"
  de?: string
  /** Sentence with "___". */
  frame?: string
  /** Icelandic line to react to. */
  line?: string
  /** Only to be heard, not shown. */
  audio?: string
  options: string[]
  answer: number
  /** Full correct sentences, to name the mistake; absent if only the meaning differs. */
  accepted?: string[]
}
export interface TypedView extends BaseView {
  kind: "typed"
  de?: string
  frame?: string
  parts?: string[]
  audio?: string
  hint?: string
  lemma?: string
  accepted: string[]
}
export interface OrderView extends BaseView {
  kind: "order"
  exercise: Extract<Exercise, { type: "order" }>
}
export interface CardView extends BaseView {
  kind: "card"
  is: string
  de: string
  gender?: string
  recall: boolean
}
export type View = ChoiceView | TypedView | OrderView | CardView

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

/** The solution with its gap, and every word the accepted answers allow there. */
export function gapOf(e: Exclude<Exercise, { type: "dialogue-choice" }>) {
  if (e.type === "inflect") return { frame: e.text, fills: e.accepted }
  if (e.type === "cloze") return { frame: e.text, fills: [e.options[e.answer]] }
  const word = new RegExp(`(?<!\\p{L})${e.gap.word}(?!\\p{L})`, "u")
  const frame = e.accepted[0].replace(word, "___")
  const [before, after] = frame.split("___")
  const fills = e.accepted
    .filter((a) => a.startsWith(before) && a.endsWith(after) && a.length > before.length + after.length)
    .map((a) => a.slice(before.length, a.length - after.length))
    .filter((w) => !w.includes(" "))
  return { frame, fills }
}

const glosses = (w: Word) =>
  w.de.replace(/\([^)]*\)/g, "").split(",").map((g) => g.trim().toLowerCase())

/** Wrong options: known words of the same kind that cannot mean the same. */
export function wordOptions(word: Word, words: Word[], rng: Rng): string[] {
  const own = new Set(glosses(word))
  const kind = (w: Word) => w.pos.split("-")[0]
  const pool = words.filter(
    (w) =>
      w.lesson <= word.lesson &&
      w.is !== word.is &&
      isReviewable(w) &&
      !glosses(w).some((g) => own.has(g))
  )
  const same = shuffle(pool.filter((w) => kind(w) === kind(word)), rng)
  const other = shuffle(pool.filter((w) => kind(w) !== kind(word)), rng)
  return [...new Set([...same, ...other].map((w) => w.is))].slice(0, 3)
}

export function present({ item, format, recall = false }: Task, words: Word[], rng: Rng): View {
  if (item.kind === "word") {
    const { is, de, pos } = item.word
    const explanation = `${is} = ${de}`
    if (format === "card") {
      const gender = pos.startsWith("noun-") ? `${pos.slice(5)}.` : undefined
      return { kind: "card", instruction: "card", explanation, is, de, gender, recall }
    }
    if (format === "choose") {
      return { kind: "choice", instruction: "word", explanation, de, accepted: [is], ...mixed(is, wordOptions(item.word, words, rng), rng) }
    }
    return { kind: "typed", instruction: "word", explanation, de, accepted: [is] }
  }

  const e = item.exercise
  const { explanation } = e
  if (e.type === "dialogue-choice") {
    const right = e.options[e.answer]
    return { kind: "choice", instruction: e.type, explanation, line: e.line.is, ...mixed(right, e.options.filter((o) => o !== right), rng) }
  }
  if (e.type === "order" && format === "order") return { kind: "order", instruction: e.type, explanation, exercise: e }

  const { frame, fills } = gapOf(e)
  const accepted = e.type === "inflect" || e.type === "cloze" ? fills.map((f) => frame.replace("___", f)) : e.accepted
  // What is only heard must not be given away by its translation.
  const prompt = e.type === "listen" ? { audio: accepted[0] } : { de: e.de }

  switch (format) {
    case "card":
      return { kind: "card", instruction: "card", explanation, is: accepted[0], de: e.de, recall }
    case "choose": {
      const wrong = e.type === "cloze" ? e.options.filter((o) => o !== fills[0]) : e.gap.wrong
      if (e.type === "cloze" || e.type === "inflect") {
        return { kind: "choice", instruction: "cloze", explanation, ...prompt, frame, accepted, ...mixed(fills[0], wrong, rng) }
      }
      const options = mixed(accepted[0], wrong.map((w) => frame.replace("___", w)), rng)
      return { kind: "choice", instruction: e.type === "listen" ? "choose-heard" : "choose", explanation, ...prompt, accepted, ...options }
    }
    case "gap": {
      const lemma = e.type === "inflect" ? e.lemma : e.type === "cloze" ? undefined : e.gap.lemma
      return { kind: "typed", instruction: e.type === "listen" ? "gap-heard" : e.type === "inflect" ? "inflect" : "gap", explanation, ...prompt, frame, lemma, accepted: fills }
    }
    default:
      return {
        kind: "typed",
        instruction: e.type === "listen" || e.type === "build" ? e.type : "translate",
        explanation,
        ...prompt,
        parts: e.type === "build" ? e.parts : undefined,
        hint: e.type === "translate" ? e.hint : undefined,
        accepted,
      }
  }
}
