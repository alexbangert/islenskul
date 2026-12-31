import "server-only"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import {
  stageSchema,
  vocabularySchema,
  type Drill,
  type Exercise,
  type GrammarTopic,
  type Stage,
  type Word,
} from "./schema"

/** Reads the JSON content at build time. Nothing here reaches the browser. */

const CONTENT = path.join(process.cwd(), "content")
const read = (file: string) =>
  JSON.parse(readFileSync(path.join(CONTENT, file), "utf8"))

/** "voice:text" -> URL */
export type AudioMap = Record<string, string>

export const getStages = (): Stage[] =>
  readdirSync(path.join(CONTENT, "stages"))
    .map((file) => stageSchema.parse(read(`stages/${file}`)))
    .sort((a, b) => a.number - b.number)

/** All words in teaching order. */
export const getWords = (): Word[] => read("generated/words.json")

export const getDrills = (): Drill[] => read("generated/drills.json")

export const getPatterns = () => vocabularySchema.parse(read("vocabulary.json")).patterns

export const getGrammarTopics = (): GrammarTopic[] =>
  read("generated/grammar.json")

/** The audio entries for exactly the texts that occur in `content`. */
export function getAudio(content: unknown): AudioMap {
  const texts = new Set<string>()
  const collect = (value: unknown) => {
    if (typeof value === "string") {
      texts.add(value)
    } else if (Array.isArray(value)) {
      value.forEach(collect)
    } else if (value && typeof value === "object") {
      const e = value as Partial<Exercise> & Record<string, unknown>
      if (typeof e.text === "string" && e.text.includes("___")) {
        const fills = (e.options as string[]) ?? []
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
