import type { Drill, ErrorTag, Pattern, Skill } from "./content/schema"
import type { Attempt } from "./db"

export function countTags(attempts: Attempt[]): { tag: ErrorTag; count: number }[] {
  const counts = new Map<ErrorTag, number>()
  for (const a of attempts) for (const tag of a.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count)
}

/** Share of answers that were not wrong, in percent. */
export function accuracy(attempts: Attempt[]): number {
  if (attempts.length === 0) return 0
  return Math.round((attempts.filter((a) => a.verdict !== "wrong").length / attempts.length) * 100)
}

/** Accuracy per pattern and skill; null where nothing was answered yet. */
export function skillMatrix(attempts: Attempt[], drills: Pick<Drill, "id" | "pattern" | "skill">[]) {
  const byId = new Map(drills.map((d) => [d.id, d]))
  return (pattern: Pattern, skill: Skill): number | null => {
    const own = attempts.filter((a) => {
      const d = byId.get(a.exerciseId)
      return d?.pattern === pattern && d.skill === skill
    })
    return own.length ? accuracy(own) : null
  }
}
