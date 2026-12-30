import "server-only"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import {
  curriculumSchema,
  lessonSchema,
  type Exercise,
  type GrammarTopic,
  type Lesson,
  type Word,
} from "./schema"

/** Reads the JSON content at build time. Nothing here reaches the browser. */

const CONTENT = path.join(process.cwd(), "content")
const read = (file: string) =>
  JSON.parse(readFileSync(path.join(CONTENT, file), "utf8"))

/** "voice:text" -> URL */
export type AudioMap = Record<string, string>

export interface LessonMeta {
  id: string
  number: number
  title: string
  grammar: string[]
  available: boolean
  bites?: { id: string; title: string }[]
}
export interface Chapter {
  id: number
  title: string
  lessons: LessonMeta[]
}

const lessonFile = (id: string) => `lessons/${id}.json`

export function getChapters(): Chapter[] {
  return curriculumSchema.parse(read("curriculum.json")).chapters.map((c) => ({
    id: c.id,
    title: c.title,
    lessons: c.lessons.map((l) => ({
      id: l.id,
      number: Number(l.id.slice(3)),
      title: l.title,
      grammar: l.grammar,
      ...(existsSync(path.join(CONTENT, lessonFile(l.id)))
        ? { available: true, bites: getLesson(l.id).bites.map(({ id, title }) => ({ id, title })) }
        : { available: false }),
    })),
  }))
}

export const getLessonMetas = () => getChapters().flatMap((c) => c.lessons)
export const getAvailableLessons = () =>
  getLessonMetas().filter((l) => l.available)

export const getLesson = (id: string): Lesson =>
  lessonSchema.parse(read(lessonFile(id)))

export const getWords = (lessonId: string): Word[] =>
  (read("generated/words.json") as Word[]).filter((w) => w.lesson === lessonId)

/** Vocabulary of all lessons that exist, in teaching order. */
export const getAvailableWords = (): Word[] =>
  getAvailableLessons().flatMap((l) => getWords(l.id))

export const getGrammarTopics = (): GrammarTopic[] =>
  read("generated/grammar.json")

/** The audio entries for exactly the texts that occur in `content`. */
export function getAudio(content: unknown): AudioMap {
  const texts = new Set<string>()
  const collect = (value: unknown) => {
    if (typeof value === "string") {
      texts.add(value)
      const slot = /\{([^}]*)\}/.exec(value)
      if (slot) {
        for (const p of slot[1].split("|")) texts.add(value.replace(slot[0], p))
      }
    } else if (Array.isArray(value)) {
      value.forEach(collect)
    } else if (value && typeof value === "object") {
      const e = value as Partial<Exercise> & Record<string, unknown>
      if (typeof e.text === "string" && e.text.includes("___")) {
        const fills = [
          ...((e.accepted as string[]) ?? []),
          ...((e.options as string[]) ?? []),
        ]
        for (const f of fills) texts.add(e.text.replace("___", f))
      }
      Object.values(value).forEach(collect)
    }
  }
  collect(content)
  const all: Record<string, string> = read("generated/audio.json")
  return Object.fromEntries(
    Object.entries(all)
      .filter(([key]) => texts.has(key.slice(key.indexOf(":") + 1)))
      .map(([key, file]) => [key, `/audio/${file}`])
  )
}

export const getAllAudioUrls = (): string[] =>
  Object.values(read("generated/audio.json") as Record<string, string>).map(
    (f) => `/audio/${f}`
  )
