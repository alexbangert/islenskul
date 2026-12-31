import type { Drill, UnitStep } from "@/lib/content/schema"
import { isReviewed } from "@/lib/review"
import { shuffle, type Item, type Rng } from "./formats"

export const drillId = (word: string, skill: Drill["skill"]) => `${word}:${skill}`

/** The skill as something to ask, with one of the sentences whose words are known. */
export function drillItem(drill: Drill, finished: ReadonlySet<string>, rng: Rng, frames?: string[]): Item {
  const known = drill.exercises.filter((e) => finished.has(e.unit))
  const fitting = known.filter((e) => !frames || frames.includes(e.id))
  // A unit left halfway schedules its skills before its words count as learnt.
  const pool = [fitting, known, drill.exercises.slice(0, 1)].find((list) => list.length > 0)!
  return { kind: "exercise", id: drill.id, reviewed: isReviewed(drill.skill), exercise: pool[Math.floor(rng() * pool.length)] }
}

/** One exercise for each word of a step, in random order. */
export function drillItems(
  step: Extract<UnitStep, { type: "drill" }>,
  drills: Drill[],
  finished: ReadonlySet<string>,
  rng: Rng
): Item[] {
  const byId = new Map(drills.map((d) => [d.id, d]))
  return shuffle(step.words, rng).map((w) => drillItem(byId.get(drillId(w, step.skill))!, finished, rng, step.frames))
}
