import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { checkAnswer } from "@/lib/answer/check"
import { expandAnswers, resolveGender } from "@/lib/answer/normalize"
import type { Exercise, Word } from "@/lib/content/schema"
import {
  exerciseItem, formatsOf, isEasy, isReviewable, lessonTasks, pickFormat, present, weightsFor, wordItem,
  type Format, type Item,
} from "@/lib/exercise/formats"

const read = (p: string) => JSON.parse(readFileSync(p, "utf8"))
const lessons: Exercise[][] = readdirSync("content/lessons").map((f) => read(`content/lessons/${f}`).exercises)
const builds: Exercise[] = readdirSync("content/grammar").flatMap((f) => read(`content/grammar/${f}`).build ?? [])
const items = [...lessons.flat(), ...builds].map(exerciseItem)
const words: Word[] = read("content/generated/words.json").filter((w: Word) => w.lesson <= "a1-03")
const wordItems = words.filter(isReviewable).map(wordItem)

/** Reproducible random numbers. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
}
const byType = (type: Exercise["type"]) => items.find((i) => i.kind === "exercise" && i.exercise.type === type)!
function shares(item: Item, box: number, moreTyping = false) {
  const rng = seeded(1)
  const n = 20_000
  const count: Partial<Record<Format, number>> = {}
  for (let i = 0; i < n; i++) {
    const f = pickFormat(item, box, moreTyping, rng)
    count[f] = (count[f] ?? 0) + 100 / n
  }
  return count
}

describe("format choice", () => {
  it("follows the weights of each stage", () => {
    const t = byType("translate")
    for (const box of [0, 1, 2, 3, 4]) {
      const got = shares(t, box)
      for (const f of ["choose", "card", "gap", "type"] as const) {
        expect(Math.abs((got[f] ?? 0) - weightsFor(box, false)[f])).toBeLessThan(1.5)
      }
    }
  })
  it("shares out the weight of missing formats", () => {
    expect(shares(byType("dialogue-choice"), 4)).toEqual({ choose: expect.closeTo(100) })
    expect(Object.keys(shares(byType("cloze"), 4))).toEqual(["gap"])
    expect(Object.keys(shares(wordItems[0], 4))).toEqual(["type"])
    expect(shares(byType("order"), 3).order).toBeGreaterThan(25)
  })
  it("moves one stage up with more typing", () => {
    expect(weightsFor(0, true)).toEqual(weightsFor(1, false))
    expect(weightsFor(4, true)).toEqual(weightsFor(4, false))
  })
  it("treats recognition as easy only if something harder exists", () => {
    expect(isEasy(byType("translate"), "choose")).toBe(true)
    expect(isEasy(byType("translate"), "gap")).toBe(false)
    expect(isEasy(byType("dialogue-choice"), "choose")).toBe(false)
  })
  it.each(lessons.map((l) => [l[0].id.slice(0, 5), l] as const))("lesson %s: choices first, 2-3 typed last", (_, exercises) => {
    const formats = lessonTasks(exercises, false).map((x) => x.format)
    const typed = formats.filter((f) => f === "type" || f === "gap").length
    expect([2, 3]).toContain(typed)
    expect(formats.slice(-typed).every((f) => f === "type" || f === "gap")).toBe(true)
    expect(lessonTasks(exercises, true).filter((x) => x.format === "choose").length).toBeLessThan(5)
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
          expect(v.options.length, item.id).toBeGreaterThanOrEqual(2)
          if (!v.accepted) continue
          for (const gender of ["m", "f", "n"] as const) {
            const answers = expandAnswers(v.accepted, gender)
            v.options.forEach((o, i) => {
              const s = resolveGender(v.frame?.replace("___", o) ?? o, gender)
              expect(checkAnswer(s, answers, {}).verdict === "correct", `${item.id}: ${s}`).toBe(i === v.answer)
            })
          }
        }
        if (v.kind === "typed" && v.frame && item.kind === "exercise" && "accepted" in item.exercise && item.exercise.type !== "inflect") {
          expect(v.frame.split("___").length, item.id).toBe(2)
          expect(v.frame.replace("___", v.accepted[0])).toBe(item.exercise.accepted[0])
        }
        if (item.kind === "exercise" && item.exercise.type === "listen" && v.kind !== "card") {
          expect(v).toMatchObject({ audio: item.exercise.accepted[0] })
          expect(v).not.toHaveProperty("de")
        }
      }
    }
  })
  it("a gap takes the alternatives the solution allows", () => {
    const item = items.find((i) => i.id === "a1-02-b17")!
    const v = present({ item, format: "gap" }, words, seeded(1))
    expect(v).toMatchObject({ frame: "Er ___ ekki hér?", accepted: ["hann"] })
    const good = present({ item: items.find((i) => i.id === "a1-01-e12")!, format: "gap" }, words, seeded(1))
    expect(good).toMatchObject({ accepted: ["gott", "fínt"] })
  })
  it("words never get an option with the same meaning, nor names", () => {
    const rng = seeded(3)
    for (let i = 0; i < 50; i++) {
      const v = present({ item: wordItems.find((w) => w.id === "og.conj")!, format: "choose" }, words, rng)
      if (v.kind === "choice") expect(v.options).not.toContain("en")
    }
    expect(wordItems.map((w) => w.id)).not.toContain("Anna.name-f")
  })
})
