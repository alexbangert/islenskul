import Dexie, { type EntityTable } from "dexie"
import type { LearnerGender } from "./answer/normalize"
import type { Verdict } from "./answer/check"
import type { ErrorTag, ExerciseType, Word } from "./content/schema"
import { isReviewable, type Format } from "./exercise/formats"
import { dueIn, firstReview, nextReview, type ReviewState } from "./review"

export interface Attempt {
  id: number
  exerciseId: string
  lessonId: string
  type: ExerciseType | "word"
  /** Missing on attempts from before formats existed. */
  format?: Format
  verdict: Verdict
  tags: ErrorTag[]
  at: number
}
export interface Review extends ReviewState {
  id: string
  lessonId: string
}
export interface LessonProgress {
  lessonId: string
  /** Position in the former seven-step view; kept so that old backups stay readable. */
  step: number
  completedAt?: number
  /** Finished bites. */
  bites?: string[]
  text?: string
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

export const db = new Dexie("islenska") as Dexie & {
  attempts: EntityTable<Attempt, "id">
  reviews: EntityTable<Review, "id">
  lessonProgress: EntityTable<LessonProgress, "lessonId">
  reports: EntityTable<Report, "id">
  settings: EntityTable<StoredSettings, "id">
}
db.version(1).stores({
  attempts: "++id, exerciseId, lessonId, at",
  reviews: "id, lessonId, due",
  lessonProgress: "lessonId",
  reports: "++id, exerciseId",
  settings: "id",
})

/** The form is missing until the learner has chosen one. */
export type StoredSettings = Pick<Settings, "id"> & Partial<Settings>

export const DEFAULT_SETTINGS: Settings = { id: "settings", gender: "m", slow: false, moreTyping: false }

export async function saveSettings(patch: Partial<Settings>) {
  await db.transaction("rw", db.settings, async () => {
    const current = (await db.settings.get("settings")) ?? { id: "settings" as const }
    await db.settings.put({ ...current, ...patch })
  })
}

export async function saveProgress(
  lessonId: string,
  patch: Partial<LessonProgress>
) {
  // One transaction, so that saving text and step at once loses neither.
  await db.transaction("rw", db.lessonProgress, async () => {
    const current = (await db.lessonProgress.get(lessonId)) ?? { lessonId, step: 0 }
    await db.lessonProgress.put({ ...current, ...patch })
  })
}

export interface Outcome {
  exerciseId: string
  lessonId: string
  type: ExerciseType | "word"
  format: Format
  verdict: Verdict
  tags: ErrorTag[]
}

/** Stores an attempt and moves the exercise through the review schedule. */
export async function recordAttempt(outcome: Outcome, mode: "lesson" | "review", easy: boolean) {
  const now = Date.now()
  return db.transaction("rw", db.attempts, db.reviews, async () => {
    const attemptId = await db.attempts.add({ ...outcome, at: now })
    const { exerciseId: id, lessonId } = outcome
    const review = await db.reviews.get(id)
    const correct = outcome.verdict !== "wrong"
    if (!review) {
      await db.reviews.put({ id, lessonId, ...firstReview(now) })
    } else if (mode === "review" || !correct) {
      await db.reviews.put({ id, lessonId, ...nextReview(review, correct, now, easy) })
    }
    return { attemptId, previous: review }
  })
}

/** Marks a bite as finished, and the lesson with its last one. */
export async function completeBite(lessonId: string, bite: string, all: string[], words: Word[]) {
  await db.transaction("rw", db.lessonProgress, async () => {
    const current = (await db.lessonProgress.get(lessonId)) ?? { lessonId, step: 0 }
    const bites = [...new Set([...(current.bites ?? []), bite])]
    const completedAt = current.completedAt ?? (all.every((b) => bites.includes(b)) ? Date.now() : undefined)
    await db.lessonProgress.put({ ...current, bites, ...(completedAt && { completedAt }) })
  })
  await enrolWords(words)
}

const WORD_DAYS = 3

/**
 * Schedules the words of completed lessons and bites, spread over a few days.
 * Words that are already scheduled keep their state.
 */
export async function enrolWords(words: Word[]) {
  const now = Date.now()
  await db.transaction("rw", db.lessonProgress, db.reviews, async () => {
    const progress = await db.lessonProgress.toArray()
    const byLesson = new Map(progress.map((p) => [p.lessonId, p]))
    const learnt = (w: Word) => {
      const p = byLesson.get(w.lesson)
      return Boolean(p?.completedAt || (w.bite && p?.bites?.includes(w.bite)))
    }
    const candidates = words.filter((w) => learnt(w) && isReviewable(w))
    const existing = await db.reviews.bulkGet(candidates.map((w) => w.id))
    await db.reviews.bulkPut(
      candidates.flatMap((w, i) =>
        existing[i] ? [] : [{ id: w.id, lessonId: w.lesson, box: 0, due: dueIn(1 + (i % WORD_DAYS), now) }]
      )
    )
  })
}

/** The learner insists the answer was right: undo the mistake, keep a report. */
export async function overrideAttempt(
  attemptId: number,
  previous: Review | undefined,
  mode: "lesson" | "review",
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

const TABLES = ["attempts", "reviews", "lessonProgress", "reports", "settings"] as const
const FORMAT = "islenska-backup-1"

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
