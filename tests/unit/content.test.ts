import { existsSync, readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { curriculumSchema, grammarTopicSchema, lessonSchema, type Word } from "@/lib/content/schema"
import { isReviewable, lessonFormat } from "@/lib/exercise/formats"

const read = (p: string) => JSON.parse(readFileSync(p, "utf8"))
const files = (dir: string) => readdirSync(dir).filter((f) => f.endsWith(".json"))

describe("content files", () => {
  it("curriculum", () => {
    curriculumSchema.parse(read("content/curriculum.json"))
  })
  it.each(files("content/lessons"))("lesson %s", (f) => {
    const lesson = lessonSchema.parse(read(`content/lessons/${f}`))
    expect(`${lesson.id}.json`).toBe(f)
    const ids = lesson.exercises.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const l of lesson.dialogue.lines) expect(lesson.dialogue.speakers).toHaveProperty(l.speaker)
  })
  it.each(files("content/lessons"))("bites cover %s once, words first, typing last", (f) => {
    const { id, bites, exercises } = lessonSchema.parse(read(`content/lessons/${f}`))
    const done = bites.flatMap((b) => b.steps.flatMap((s) => (s.type === "exercise" ? [s.id] : [])))
    expect(done.toSorted()).toEqual(exercises.map((e) => e.id).toSorted())

    const words: Word[] = read("content/generated/words.json").filter((w: Word) => w.lesson === id)
    const taught = bites.flatMap((b) => b.words.map((w) => w.id))
    expect(taught.toSorted()).toEqual(words.filter((w) => isReviewable(w)).map((w) => w.id).toSorted())
    for (const w of words) expect(w.bite, w.id).toBe(bites.find((b) => b.words.some((x) => x.id === w.id))?.id)

    const isTyped = (exercise: string) => ["type", "gap"].includes(lessonFormat(exercises.find((e) => e.id === exercise)!, false))
    for (const b of bites) {
      if (b.words.length > 0) expect(b.steps[0].type, b.id).toBe("words")
      const typed = b.steps.map((s) => s.type === "exercise" && isTyped(s.id))
      if (typed.includes(true)) expect(typed.indexOf(true), b.id).toBe(typed.length - 1)
    }
  })
  it.each(files("content/grammar"))("grammar %s", (f) => {
    expect(`${grammarTopicSchema.parse(read(`content/grammar/${f}`)).id}.json`).toBe(f)
  })
  it("sentence-building ids are unique", () => {
    const ids = files("content/grammar").flatMap((f) =>
      grammarTopicSchema.parse(read(`content/grammar/${f}`)).build.map((e) => e.id)
    )
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBeGreaterThan(0)
  })
  it("uses one set of terms for gender", () => {
    const all = [...files("content/lessons").map((f) => `content/lessons/${f}`), ...files("content/grammar").map((f) => `content/grammar/${f}`), "lib/strings.ts", "lib/answer/explain.ts"]
    for (const f of all) expect(readFileSync(f, "utf8"), f).not.toMatch(/neutral|maskulin|feminin|Genus/)
  })
  it("every audio file exists", () => {
    const audio: Record<string, string> = read("content/generated/audio.json")
    expect(Object.values(audio).filter((f) => !existsSync(`public/audio/${f}`))).toEqual([])
  })
})
