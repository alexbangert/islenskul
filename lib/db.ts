import Dexie, { type EntityTable } from "dexie"
import type { LearnerGender } from "./answer/normalize"
import type { Verdict } from "./answer/check"
import type { ErrorTag, ExerciseType, Word } from "./content/schema"
import type { Format } from "./exercise/formats"
import { dueIn, firstReview, nextReview, type ReviewState } from "./review"

export interface Attempt {
  id: number
  /** A word ("hestur.noun-m") or one of its skills ("hestur.noun-m:ÞFET"). */
  exerciseId: string
  type: ExerciseType | "word"
  format: Format
  verdict: Verdict
  tags: ErrorTag[]
  at: number
}
export interface Review extends ReviewState {
  id: string
}
export interface FinishedUnit {
  id: string
  at: number
}
export interface Report {
  id: number
  exerciseId: string
  input: string
  solution: string
  at: number
}
export interface Settings {
  id: "settings"
  gender: LearnerGender
  slow: boolean
  moreTyping: boolean
}

export const db = new Dexie("islenskul") as Dexie & {
  attempts: EntityTable<Attempt, "id">
  reviews: EntityTable<Review, "id">
  finished: EntityTable<FinishedUnit, "id">
  reports: EntityTable<Report, "id">
  settings: EntityTable<StoredSettings, "id">
}
db.version(1).stores({
  attempts: "++id, exerciseId, at",
  reviews: "id, due",
  finished: "id",
  reports: "++id, exerciseId",
  settings: "id",
})

/** Only what the learner has changed. */
export type StoredSettings = Pick<Settings, "id"> & Partial<Settings>

export const DEFAULT_SETTINGS: Settings = { id: "settings", gender: "m", slow: false, moreTyping: false }

export async function saveSettings(patch: Partial<Settings>) {
  await db.transaction("rw", db.settings, async () => {
    const current = (await db.settings.get("settings")) ?? { id: "settings" as const }
    await db.settings.put({ ...current, ...patch })
  })
}

export interface Outcome {
  exerciseId: string
  type: ExerciseType | "word"
  format: Format
  verdict: Verdict
  tags: ErrorTag[]
}

/** Stores an attempt and, if the item is reviewed at all, moves it through the schedule. */
export async function recordAttempt(
  outcome: Outcome,
  mode: "unit" | "review",
  { easy, reviewed }: { easy: boolean; reviewed: boolean }
) {
  const now = Date.now()
  return db.transaction("rw", db.attempts, db.reviews, async () => {
    const attemptId = await db.attempts.add({ ...outcome, at: now })
    if (!reviewed) return { attemptId, previous: undefined }
    const { exerciseId: id } = outcome
    const review = await db.reviews.get(id)
    const correct = outcome.verdict !== "wrong"
    if (!review) {
      await db.reviews.put({ id, ...firstReview(now) })
    } else if (mode === "review" || !correct) {
      await db.reviews.put({ id, ...nextReview(review, correct, now, easy) })
    }
    return { attemptId, previous: review }
  })
}

/** Marks a unit as finished and schedules its words. */
export async function completeUnit(id: string, words: Word[]) {
  await db.finished.put({ id, at: Date.now() })
  await enrolWords(words)
}

export async function finishedUnits(): Promise<Set<string>> {
  return new Set(await db.finished.toCollection().primaryKeys())
}

const WORD_DAYS = 3

/**
 * Schedules the words of finished units, spread over a few days.
 * Words that are already scheduled keep their state.
 */
export async function enrolWords(words: Word[]) {
  const now = Date.now()
  await db.transaction("rw", db.finished, db.reviews, async () => {
    const done = await finishedUnits()
    const candidates = words.filter((w) => done.has(w.unit))
    const existing = await db.reviews.bulkGet(candidates.map((w) => w.id))
    await db.reviews.bulkPut(
      candidates.flatMap((w, i) =>
        existing[i] ? [] : [{ id: w.id, box: 0, due: dueIn(1 + (i % WORD_DAYS), now) }]
      )
    )
  })
}

/** The learner insists the answer was right: undo the mistake, keep a report. */
export async function overrideAttempt(
  attemptId: number,
  previous: Review | undefined,
  mode: "unit" | "review",
  report: Omit<Report, "id" | "at">
) {
  const now = Date.now()
  await db.transaction("rw", db.attempts, db.reviews, db.reports, async () => {
    await db.attempts.update(attemptId, { verdict: "correct", tags: [] })
    if (previous) {
      await db.reviews.put(
        mode === "review" ? { ...previous, ...nextReview(previous, true, now) } : previous
      )
    }
    await db.reports.add({ ...report, at: now })
  })
}

const TABLES = ["attempts", "reviews", "finished", "reports", "settings"] as const
const FORMAT = "islenskul-backup-1"

export async function exportData(): Promise<string> {
  const data: Record<string, unknown> = { format: FORMAT }
  for (const t of TABLES) data[t] = await db.table(t).toArray()
  return JSON.stringify(data, null, 2)
}

/** Replaces all local data. Throws before touching anything if the file is not a backup. */
export async function importData(json: string) {
  const data = JSON.parse(json)
  if (data?.format !== FORMAT || !TABLES.every((t) => Array.isArray(data[t]))) {
    throw new Error("not a backup file")
  }
  await db.transaction("rw", TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      await db.table(t).bulkAdd(data[t])
    }
  })
}
