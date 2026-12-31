import "fake-indexeddb/auto"
import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it } from "vitest"
import type { Drill, Skill, Word } from "@/lib/content/schema"
import { completeUnit, db, enrolWords, exportData, finishedUnits, importData, overrideAttempt, recordAttempt } from "@/lib/db"
import { drillItem } from "@/lib/exercise/drills"

const word = (is: string, unit = "one"): Word => ({ id: `${is}.adv`, is, pos: "adv", de: `de ${is}`, level: "A1", stage: "nouns", unit })
const WORDS = [..."abcdef"].map((w) => word(w))

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()))
})

describe("enrolling words", () => {
  it("only takes finished units and spreads the words over three days", async () => {
    await enrolWords(WORDS)
    expect(await db.reviews.count()).toBe(0)
    await completeUnit("one", [...WORDS, word("x", "two")])
    const rows = await db.reviews.toArray()
    expect(rows).toHaveLength(6)
    const perDay = Map.groupBy(rows, (r) => r.due)
    expect([...perDay.values()].map((d) => d.length)).toEqual([2, 2, 2])
  })
  it("keeps what is already scheduled", async () => {
    await db.reviews.put({ id: "a.adv", box: 4, due: 5 })
    await completeUnit("one", WORDS)
    await enrolWords(WORDS)
    expect(await db.reviews.get("a.adv")).toMatchObject({ box: 4, due: 5 })
    expect(await db.reviews.count()).toBe(6)
  })
})

describe("units", () => {
  const words = [word("a", "one"), word("b", "two")]
  it("schedule their own words, once", async () => {
    await completeUnit("one", words)
    await completeUnit("one", words)
    expect((await db.reviews.toArray()).map((r) => r.id)).toEqual(["a.adv"])
    expect(await finishedUnits()).toEqual(new Set(["one"]))
    await completeUnit("two", words)
    expect(await db.reviews.count()).toBe(2)
  })
})

describe("attempts", () => {
  it("recognition stops at the middle box, typing goes on", async () => {
    const outcome = { exerciseId: "a.adv", type: "word", format: "choose", verdict: "correct", tags: [] } as const
    for (let i = 0; i < 6; i++) await recordAttempt({ ...outcome, tags: [] }, "review", { easy: true, reviewed: true })
    expect((await db.reviews.get("a.adv"))?.box).toBe(2)
    await recordAttempt({ ...outcome, format: "type", tags: [] }, "review", { easy: false, reviewed: true })
    expect((await db.reviews.get("a.adv"))?.box).toBe(3)
  })
  it("the nominative is recorded but never scheduled", async () => {
    const drills: Drill[] = JSON.parse(readFileSync("content/generated/drills.json", "utf8"))
    const answer = (skill: Skill, verdict: "correct" | "wrong") => {
      const item = drillItem(drills.find((d) => d.skill === skill)!, new Set(), Math.random)
      return recordAttempt({ exerciseId: item.id, type: "build", format: "type", verdict, tags: [] }, "unit", { easy: false, reviewed: item.reviewed })
    }
    await answer("NFET", "correct")
    const { attemptId, previous } = await answer("NFET", "wrong")
    await overrideAttempt(attemptId, previous, "unit", { exerciseId: "x", input: "a", solution: "b" })
    expect(await db.attempts.count()).toBe(2)
    expect(await db.reviews.count()).toBe(0)
    await answer("gender", "correct")
    await answer("ÞFET", "wrong")
    expect((await db.reviews.toArray()).map((r) => r.id.split(":")[1]).toSorted()).toEqual(["gender", "ÞFET"])
  })
  it("a backup restores everything; foreign files change nothing", async () => {
    await completeUnit("one", WORDS)
    const backup = await exportData()
    await Promise.all(db.tables.map((table) => table.clear()))
    await importData(backup)
    expect(await exportData()).toBe(backup)
    await expect(importData('{"format":"other"}')).rejects.toThrow()
    expect(await exportData()).toBe(backup)
  })
})
