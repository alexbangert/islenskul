import "fake-indexeddb/auto"
import { beforeEach, describe, expect, it } from "vitest"
import type { Word } from "@/lib/content/schema"
import { completeBite, db, enrolWords, exportData, importData, recordAttempt, saveProgress, saveSettings } from "@/lib/db"

const word = (is: string, lesson = "a1-01", de = `de ${is}`): Word => ({ id: `${is}.adv`, is, pos: "adv", de, lesson, binId: null })
const WORDS = [..."abcdef"].map((w) => word(w))

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()))
})

describe("enrolling words", () => {
  it("only takes completed lessons and spreads the words over three days", async () => {
    await enrolWords(WORDS)
    expect(await db.reviews.count()).toBe(0)
    await saveProgress("a1-01", { completedAt: 1 })
    await enrolWords([...WORDS, word("x", "a1-02"), word("Anna", "a1-01", "Anna")])
    const rows = await db.reviews.toArray()
    expect(rows).toHaveLength(6)
    const perDay = Map.groupBy(rows, (r) => r.due)
    expect([...perDay.values()].map((d) => d.length)).toEqual([2, 2, 2])
  })
  it("keeps what is already scheduled", async () => {
    await saveProgress("a1-01", { completedAt: 1 })
    await db.reviews.put({ id: "a.adv", lessonId: "a1-01", box: 4, due: 5 })
    await enrolWords(WORDS)
    await enrolWords(WORDS)
    expect(await db.reviews.get("a.adv")).toMatchObject({ box: 4, due: 5 })
    expect(await db.reviews.count()).toBe(6)
  })
})

describe("bites", () => {
  const words = [{ ...word("a"), bite: "one" }, { ...word("b"), bite: "two" }]
  it("schedule their own words, and the last one completes the lesson", async () => {
    await completeBite("a1-01", "one", ["one", "two"], words)
    await completeBite("a1-01", "one", ["one", "two"], words)
    expect((await db.reviews.toArray()).map((r) => r.id)).toEqual(["a.adv"])
    expect(await db.lessonProgress.get("a1-01")).toEqual({ lessonId: "a1-01", step: 0, bites: ["one"] })
    await completeBite("a1-01", "two", ["one", "two"], words)
    expect(await db.reviews.count()).toBe(2)
    expect((await db.lessonProgress.get("a1-01"))?.completedAt).toBeGreaterThan(0)
  })
  it("leave an already completed lesson completed", async () => {
    await saveProgress("a1-01", { completedAt: 7, text: "Hæ" })
    await completeBite("a1-01", "one", ["one", "two"], words)
    expect(await db.lessonProgress.get("a1-01")).toMatchObject({ completedAt: 7, text: "Hæ", bites: ["one"] })
  })
})

describe("attempts", () => {
  it("recognition stops at the middle box, typing goes on", async () => {
    const outcome = { exerciseId: "a.adv", lessonId: "a1-01", type: "word", format: "choose", verdict: "correct", tags: [] } as const
    for (let i = 0; i < 6; i++) await recordAttempt({ ...outcome, tags: [] }, "review", true)
    expect((await db.reviews.get("a.adv"))?.box).toBe(2)
    await recordAttempt({ ...outcome, format: "type", tags: [] }, "review", false)
    expect((await db.reviews.get("a.adv"))?.box).toBe(3)
  })
  it("counts the own form as chosen only once it was chosen", async () => {
    await db.settings.clear()
    await saveSettings({ slow: true })
    expect((await db.settings.get("settings"))?.gender).toBeUndefined()
    await saveSettings({ gender: "f" })
    expect(await db.settings.get("settings")).toEqual({ id: "settings", slow: true, gender: "f" })
  })
  it("restores a backup from before formats existed", async () => {
    const old = {
      format: "islenska-backup-1",
      attempts: [{ id: 1, exerciseId: "a1-01-e02", lessonId: "a1-01", type: "translate", verdict: "correct", tags: [], at: 1 }],
      reviews: [{ id: "a1-01-e02", lessonId: "a1-01", box: 1, due: 1 }],
      lessonProgress: [], reports: [], settings: [{ id: "settings", gender: "f", slow: true }],
    }
    await importData(JSON.stringify(old))
    expect(JSON.parse(await exportData())).toEqual(old)
  })
})
