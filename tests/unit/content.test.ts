import { existsSync, readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { drillSchema, framesSchema, grammarTopicSchema, stageSchema, vocabularySchema, wordSchema } from "@/lib/content/schema"

const read = (p: string) => JSON.parse(readFileSync(p, "utf8"))
const files = (dir: string) => readdirSync(dir).filter((f) => f.endsWith(".json"))
const stages = files("content/stages").map((f) => stageSchema.parse(read(`content/stages/${f}`)))
const drills = drillSchema.array().parse(read("content/generated/drills.json"))
const vocabulary = vocabularySchema.parse(read("content/vocabulary.json"))

describe("content files", () => {
  it("frames and words", () => {
    framesSchema.parse(read("content/frames.json"))
    wordSchema.array().parse(read("content/generated/words.json"))
  })
  it("has six nouns per pattern, complete for drills", () => {
    const nouns = vocabulary.words.filter((w) => w.pattern)
    expect([...Map.groupBy(nouns, (w) => w.pattern).values()].map((l) => l.length)).toEqual([6, 6, 6, 6, 6])
    for (const n of nouns) expect(n.groups && n.deGender, n.is).toBeTruthy()
  })
  it("every noun goes through every skill", () => {
    const steps = stages.flatMap((s) => s.units.flatMap((u) => u.steps))
    for (const skill of ["gender", "NFET", "ÞFET"]) {
      const drilled = new Set(steps.flatMap((s) => (s.type === "drill" && s.skill === skill ? s.words : [])))
      expect(drilled.size, skill).toBe(30)
      expect(drills.filter((d) => d.skill === skill)).toHaveLength(30)
    }
  })
  it("the sentence of a case changes", () => {
    for (const d of drills.filter((d) => d.skill !== "gender")) expect(d.exercises.length, d.id).toBeGreaterThanOrEqual(3)
  })
  it("stage and unit ids are unique, numbers follow the path", () => {
    const ids = stages.flatMap((s) => [s.id, ...s.units.map((u) => u.id)])
    expect(new Set(ids).size).toBe(ids.length)
    expect(stages.map((s) => s.number).toSorted()).toEqual(stages.map((_, i) => i + 1))
  })
  it.each(files("content/grammar"))("grammar %s", (f) => {
    expect(`${grammarTopicSchema.parse(read(`content/grammar/${f}`)).id}.json`).toBe(f)
  })
  it("uses one set of terms for gender", () => {
    const all = [...["stages", "grammar"].flatMap((d) => files(`content/${d}`).map((f) => `content/${d}/${f}`)), "content/generated/drills.json", "lib/strings.ts", "lib/answer/explain.ts"]
    for (const f of all) expect(readFileSync(f, "utf8"), f).not.toMatch(/neutral|maskulin|feminin|Genus/)
  })
  it("every audio file exists", () => {
    const audio: Record<string, string> = read("content/generated/audio.json")
    expect(Object.values(audio).filter((f) => !existsSync(`public/audio/${f}`))).toEqual([])
  })
})
