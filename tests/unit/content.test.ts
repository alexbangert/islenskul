import { existsSync, readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { curriculumSchema, grammarTopicSchema, lessonSchema } from "@/lib/content/schema"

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
  it("every audio file exists", () => {
    const audio: Record<string, string> = read("content/generated/audio.json")
    expect(Object.values(audio).filter((f) => !existsSync(`public/audio/${f}`))).toEqual([])
  })
})
