"use client"

import { useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { ExerciseRunner } from "@/components/exercise/exercise-runner"
import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import type { Exercise } from "@/lib/content/schema"
import { db } from "@/lib/db"
import { exerciseItem } from "@/lib/exercise/formats"
import { unlocked } from "@/lib/review"
import { t } from "@/lib/strings"

const SESSION_SIZE = 10

/** Builds sentences for one grammar topic, using only vocabulary already learnt. */
export function SentenceBuilder({ exercises }: { exercises: Exercise[] }) {
  const [session, setSession] = useState<Exercise[] | null>(null)
  const [round, setRound] = useState(0)
  const completed = useLiveQuery(async () =>
    (await db.lessonProgress.toArray()).filter((p) => p.completedAt).map((p) => p.lessonId)
  )
  if (!completed) return null
  const open = unlocked(exercises, completed)
  const locked = exercises.length - open.length

  const start = async () => {
    // New sentences first, then the ones that are due soonest.
    const reviews = await db.reviews.bulkGet(open.map((e) => e.id))
    const due = new Map(open.map((e, i) => [e.id, reviews[i]?.due ?? 0]))
    setSession([...open].sort((a, b) => due.get(a.id)! - due.get(b.id)!).slice(0, SESSION_SIZE))
    setRound((r) => r + 1)
  }

  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-lg font-medium">{t.grammar.build}</h3>
      {session ? (
        <ExerciseRunner
          key={round}
          tasks={session.map((e) => ({ item: exerciseItem(e), format: "type" }))}
          mode="lesson"
          summary={(ok, total) => (
            <Card>
              <CardHeader>
                <CardTitle>{t.grammar.buildDone}</CardTitle>
                <CardDescription>{t.lesson.practiceSummary(ok, total)}</CardDescription>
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
            <CardTitle>{t.exercise.instruction.build}</CardTitle>
            <CardDescription>
              {t.grammar.buildText(open.length)}
              {locked > 0 && ` ${t.grammar.buildLocked(locked)}`}
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button size="lg" onClick={start}>{t.common.start}</Button>
          </CardFooter>
        </Card>
      )}
    </section>
  )
}
