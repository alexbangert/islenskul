"use client"

import { useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { ExerciseRunner } from "@/components/exercise/exercise-runner"
import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import type { Drill, Skill } from "@/lib/content/schema"
import { db, finishedUnits } from "@/lib/db"
import { drillItem } from "@/lib/exercise/drills"
import { shuffle, unitFormat, type Task } from "@/lib/exercise/formats"
import { isReviewed } from "@/lib/review"
import { t } from "@/lib/strings"

const SESSION_SIZE = 10

/** Free practice of one skill with the nouns learnt so far. */
export function DrillPractice({ skill, drills }: { skill: Skill; drills: Drill[] }) {
  const [session, setSession] = useState<Task[] | null>(null)
  const [round, setRound] = useState(0)
  const learnt = useLiveQuery(async () => {
    const reviews = await db.reviews.bulkGet(drills.map((d) => d.word))
    return drills.filter((_, i) => reviews[i])
  }, [drills])
  if (!learnt) return null

  const start = async () => {
    const finished = await finishedUnits()
    // New nouns first, then the ones that are due soonest; without a schedule, chance decides.
    const reviews = await db.reviews.bulkGet(learnt.map((d) => d.id))
    const due = new Map(learnt.map((d, i) => [d.id, reviews[i]?.due ?? 0]))
    const next = shuffle(learnt, Math.random).sort((a, b) => due.get(a.id)! - due.get(b.id)!).slice(0, SESSION_SIZE)
    setSession(
      next.map((d) => {
        const item = drillItem(d, finished, Math.random)
        return { item, format: item.kind === "exercise" ? unitFormat(item.exercise, true) : "type" }
      })
    )
    setRound((r) => r + 1)
  }

  return (
    <section className="flex flex-col gap-4">
      {session ? (
        <ExerciseRunner
          key={round}
          tasks={session}
          mode="unit"
          summary={(ok, total) => (
            <Card>
              <CardHeader>
                <CardTitle>{t.grammar.drillDone}</CardTitle>
                <CardDescription>{t.grammar.drillSummary(ok, total)}{isReviewed(skill) && ` ${t.grammar.drillAgain}`}</CardDescription>
              </CardHeader>
              <CardFooter>
                <Button size="lg" variant="outline" onClick={start}>{t.common.again}</Button>
              </CardFooter>
            </Card>
          )}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t.grammar.drill[skill]}</CardTitle>
            <CardDescription>{learnt.length > 0 ? t.grammar.drillText(learnt.length) : t.grammar.drillNone}</CardDescription>
          </CardHeader>
          {learnt.length > 0 && (
            <CardFooter>
              <Button size="lg" onClick={start}>{t.common.start}</Button>
            </CardFooter>
          )}
        </Card>
      )}
    </section>
  )
}
