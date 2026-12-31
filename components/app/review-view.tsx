"use client"

import { useEffect, useState } from "react"
import { AudioProvider } from "@/components/audio"
import { ExerciseRunner } from "@/components/exercise/exercise-runner"
import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import type { AudioMap } from "@/lib/content/load"
import type { Drill, Word } from "@/lib/content/schema"
import { db, DEFAULT_SETTINGS, enrolWords, finishedUnits } from "@/lib/db"
import { drillItem } from "@/lib/exercise/drills"
import { pickFormat, shuffle, wordItem, type Task } from "@/lib/exercise/formats"
import { t } from "@/lib/strings"

const SESSION_SIZE = 20

export function ReviewView({ drills, words, audio }: { drills: Drill[]; words: Word[]; audio: AudioMap }) {
  // A fixed snapshot: the session must not shrink while answers are being saved.
  const [session, setSession] = useState<Task[] | null>(null)
  const [round, setRound] = useState(0)

  const load = async (onlyDue: boolean) => {
    await enrolWords(words)
    const { moreTyping } = { ...DEFAULT_SETTINGS, ...(await db.settings.get("settings")) }
    const rows = await (onlyDue
      ? db.reviews.where("due").belowOrEqual(Date.now()).sortBy("due")
      : db.reviews.orderBy("due").toArray())
    const finished = await finishedUnits()
    // A skill comes with another sentence each time.
    const byId = new Map([...drills.map((d) => drillItem(d, finished, Math.random)), ...words.map(wordItem)].map((i) => [i.id, i]))
    // The longest overdue items make the session, in random order and format.
    const tasks = rows
      .flatMap(({ id, box }) => {
        const item = byId.get(id)
        return item ? [{ item, format: pickFormat(item, box, moreTyping, Math.random), recall: box > 0 }] : []
      })
      .slice(0, SESSION_SIZE)
    return shuffle(tasks, Math.random)
  }
  useEffect(() => {
    let active = true
    load(true).then((s) => active && setSession(s))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one snapshot per visit
  }, [])

  const more = async () => {
    setSession(await load(false))
    setRound((r) => r + 1)
  }

  if (!session) return null
  return (
    <AudioProvider audio={audio}>
      {session.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t.review.empty}</CardTitle>
            <CardDescription>{t.review.emptyText}</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button size="lg" variant="outline" onClick={more}>{t.review.more}</Button>
          </CardFooter>
        </Card>
      ) : (
        <ExerciseRunner
          key={round}
          tasks={session}
          words={words}
          mode="review"
          summary={(ok, n) => (
            <Card>
              <CardHeader>
                <CardTitle>{t.review.done}</CardTitle>
                <CardDescription>{t.review.doneText(ok, n)}</CardDescription>
              </CardHeader>
            </Card>
          )}
        />
      )}
    </AudioProvider>
  )
}
