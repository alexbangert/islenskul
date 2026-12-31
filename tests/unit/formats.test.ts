import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { checkAnswer } from "@/lib/answer/check"
import { explainIssue } from "@/lib/answer/explain"
import type { Drill, FormIndex, Word } from "@/lib/content/schema"
import { drillItem, drillItems } from "@/lib/exercise/drills"
import { formatsOf, isEasy, pickFormat, present, unitFormat, weightsFor, wordItem, wordOptions, type Format, type Item } from "@/lib/exercise/formats"

const read = (p: string) => JSON.parse(readFileSync(p, "utf8"))
const drills: Drill[] = read("content/generated/drills.json")
const words: Word[] = read("content/generated/words.json")
const forms: FormIndex = read("public/data/form-index.json")
const items: Item[] = drills.flatMap((d) => d.exercises.map((exercise): Item => ({ kind: "exercise", id: d.id, reviewed: true, exercise })))
const wordItems = words.map(wordItem)
const drill = (id: string) => drills.find((d) => d.id === id)!

/** Reproducible random numbers. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
}
const cloze = items.find((i) => i.kind === "exercise" && i.exercise.type === "cloze")!
const build = items.find((i) => i.kind === "exercise" && i.exercise.type === "build")!
function shares(item: Item, box: number) {
  const rng = seeded(1)
  const n = 20_000
  const count: Partial<Record<Format, number>> = {}
  for (let i = 0; i < n; i++) {
    const f = pickFormat(item, box, false, rng)
    count[f] = (count[f] ?? 0) + 100 / n
  }
  return count
}

describe("format choice", () => {
  it("follows the weights of each stage", () => {
    for (const box of [0, 1, 2, 3, 4]) {
      const got = shares(build, box)
      for (const f of ["choose", "card", "gap", "type"] as const) {
        expect(Math.abs((got[f] ?? 0) - weightsFor(box, false)[f])).toBeLessThan(1.5)
      }
    }
  })
  it("shares out the weight of missing formats", () => {
    expect(Object.keys(shares(cloze, 4))).toEqual(["gap"])
    expect(Object.keys(shares(wordItems[0], 4))).toEqual(["type"])
  })
  it("moves one stage up with more typing", () => {
    expect(weightsFor(0, true)).toEqual(weightsFor(1, false))
    expect(weightsFor(4, true)).toEqual(weightsFor(4, false))
  })
  it("treats recognition as easy", () => {
    expect(isEasy(build, "choose")).toBe(true)
    expect(isEasy(build, "gap")).toBe(false)
  })
  it("units ask for typing only if wanted", () => {
    for (const i of items) {
      if (i.kind !== "exercise") continue
      expect(unitFormat(i.exercise, false)).toBe("choose")
      expect(["gap", "type"]).toContain(unitFormat(i.exercise, true))
    }
  })
})

describe("views", () => {
  it("every item works in every format, and exactly one option is right", () => {
    const rng = seeded(7)
    for (const item of [...items, ...wordItems]) {
      for (const format of formatsOf(item)) {
        const v = present({ item, format }, words, rng)
        if (v.kind === "choice") {
          expect(new Set(v.options).size, item.id).toBe(v.options.length)
          expect(v.options.length, item.id).toBeGreaterThanOrEqual(3)
          v.options.forEach((o, i) => {
            const s = v.frame?.replace("___", o) ?? o
            expect(checkAnswer(s, v.accepted, {}).verdict === "correct", `${item.id}: ${s}`).toBe(i === v.answer)
          })
        }
        if (v.kind === "typed" && v.frame && item.kind === "exercise" && item.exercise.type === "build") {
          expect(v.frame.replace("___", v.accepted[0])).toBe(item.exercise.accepted[0])
        }
      }
    }
  })
  it("words only get options from units reached so far", () => {
    const kona = words.find((w) => w.is === "kona")!
    const reached = words.slice(0, words.findLastIndex((w) => w.unit === kona.unit) + 1).map((w) => w.is)
    const rng = seeded(3)
    for (let i = 0; i < 50; i++) for (const o of wordOptions(kona, words, rng)) expect(reached).toContain(o)
  })
})

describe("drills", () => {
  const all = new Set(words.map((w) => w.unit))
  it("a skill changes its sentence but keeps its id", () => {
    const rng = seeded(5)
    const seen = new Set<string>()
    for (let i = 0; i < 60; i++) {
      const item = drillItem(drill("hestur.noun-m:ÞFET"), all, rng)
      expect(item.id).toBe("hestur.noun-m:ÞFET")
      if (item.kind === "exercise") seen.add(item.exercise.id)
    }
    expect(seen.size).toBe(drill("hestur.noun-m:ÞFET").exercises.length)
  })
  it("only uses sentences whose words are known", () => {
    const rng = seeded(5)
    for (let i = 0; i < 60; i++) {
      const item = drillItem(drill("hestur.noun-m:NFET"), new Set(["first-words"]), rng)
      expect(item.kind === "exercise" && ["this", "here", "question"]).toContain(item.kind === "exercise" && item.exercise.id)
    }
    // Nothing known yet: still something to show.
    expect(drillItem(drill("hestur.noun-m:ÞFET"), new Set(), rng).kind).toBe("exercise")
  })
  it("a step asks each word once, in the wanted frames", () => {
    const step = { type: "drill" as const, skill: "NFET" as const, words: ["hestur.noun-m", "bók.noun-f"], frames: ["not"] }
    const got = drillItems(step, drills, all, seeded(2))
    expect(got.map((i) => i.id).toSorted()).toEqual(["bók.noun-f:NFET", "hestur.noun-m:NFET"])
    for (const i of got) expect(i.kind === "exercise" && i.exercise.id).toBe("not")
  })
})

describe("mistakes of the path", () => {
  it.each([
    ["Ég sé hestur", "Ég sé hest.", "Akkusativ"],
    ["Ég kaupi kaka", "Ég kaupi köku.", "Akkusativ"],
    ["Þetta er konu", "Þetta er kona.", "Nominativ"],
    ["Ég sé bækur", "Ég sé bók.", "Singular"],
    ["Hún eiga bók", "Hún á bók.", "3. Person Singular"],
  ])("%s", (input, solution, text) => {
    const r = checkAnswer(input, [solution], forms)
    expect(r.verdict).toBe("wrong")
    expect(explainIssue(r.issues[0])).toContain(text)
  })
})
