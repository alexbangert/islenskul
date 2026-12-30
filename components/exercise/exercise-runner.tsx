"use client"

import { Fragment, useRef, useState, type ReactNode } from "react"
import { ArrowRightIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import type { Word } from "@/lib/content/schema"
import { overrideAttempt, recordAttempt, type Review } from "@/lib/db"
import { isEasy, present, type Task, type View } from "@/lib/exercise/formats"
import { t } from "@/lib/strings"
import { ChoiceExercise } from "./choice-exercise"
import { Feedback, type Result } from "./feedback"
import { FlashCard } from "./flash-card"
import { OrderExercise } from "./order-exercise"
import { TypedExercise } from "./typed-exercise"

function ExerciseBody({ view, ...rest }: { view: View; done: boolean; onResult: (r: Result) => void }) {
  switch (view.kind) {
    case "typed":
      return <TypedExercise view={view} {...rest} />
    case "choice":
      return <ChoiceExercise view={view} {...rest} />
    case "order":
      return <OrderExercise exercise={view.exercise} {...rest} />
    case "card":
      return <FlashCard view={view} onResult={rest.onResult} />
  }
}

/** A screen without an answer to record, such as a dialogue. */
export interface StaticStep {
  key: string
  render: (onDone: () => void) => ReactNode
}
const isTask = (entry: Task | StaticStep): entry is Task => "item" in entry

const NO_WORDS: Word[] = []

/** Runs through exercises one by one; missed ones come back once at the end. */
export function ExerciseRunner({
  tasks,
  mode,
  words = NO_WORDS,
  summary,
}: {
  tasks: (Task | StaticStep)[]
  mode: "lesson" | "review"
  /** Vocabulary from which wrong options for single words are drawn. */
  words?: Word[]
  /** Shown at the end, given how many answers were right the first time. */
  summary: (firstTry: number, total: number, restart: () => void) => ReactNode
}) {
  // Options are shuffled when a task joins the queue, and stay put afterwards.
  const enqueue = (entry: Task | StaticStep) =>
    isTask(entry) ? { task: entry, view: present(entry, words, Math.random) } : { step: entry }
  const [queue, setQueue] = useState(() => tasks.map(enqueue))
  const [index, setIndex] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const [overridden, setOverridden] = useState(false)
  const [firstTry, setFirstTry] = useState(0)
  const saved = useRef<Promise<{ attemptId: number; previous?: Review }> | null>(null)

  const restart = () => {
    setQueue(tasks.map(enqueue))
    setIndex(0)
    setResult(null)
    setOverridden(false)
    setFirstTry(0)
  }

  const current = queue[index]
  if (!current) return summary(firstTry, tasks.filter(isTask).length, restart)
  const progress = <Progress value={(index / queue.length) * 100} aria-label={t.exercise.progress(index + 1, queue.length)} />
  if (current.step) {
    return (
      <div className="flex flex-col gap-4">
        {progress}
        <Fragment key={current.step.key}>{current.step.render(() => setIndex(index + 1))}</Fragment>
      </div>
    )
  }
  const { task, view } = current
  const { item, format } = task
  const isRepeat = index >= tasks.length

  const handleResult = (r: Result) => {
    // A card has shown its solution already.
    if (view.kind === "card") next()
    else setResult(r)
    // Repeats right after seeing the solution say nothing about memory.
    if (isRepeat) return
    if (r.verdict !== "wrong") setFirstTry((n) => n + 1)
    else setQueue((q) => [...q, enqueue(task)])
    saved.current = recordAttempt(
      {
        exerciseId: item.id,
        lessonId: item.lessonId,
        type: item.kind === "word" ? "word" : item.exercise.type,
        format,
        verdict: r.verdict,
        tags: [...new Set(r.issues.map((i) => i.tag))],
      },
      mode,
      isEasy(item, format)
    )
  }

  const handleOverride = async () => {
    if (!result?.input || !saved.current || overridden) return
    const { attemptId, previous } = await saved.current
    // Confirm only once it is stored.
    await overrideAttempt(attemptId, previous, mode, {
      exerciseId: item.id,
      input: result.input,
      solution: result.solution,
    })
    setOverridden(true)
    setFirstTry((n) => n + 1)
    // Drop the repeat that the wrong verdict had queued.
    setQueue((q) => q.slice(0, -1))
  }

  const next = () => {
    setResult(null)
    setOverridden(false)
    setIndex(index + 1)
  }

  return (
    <div className="flex flex-col gap-4">
      {progress}
      <Card key={index} data-format={format} data-item={item.id}>
        <CardHeader>
          <CardTitle>{t.exercise.instruction[view.instruction]}</CardTitle>
          <CardDescription>{t.exercise.progress(index + 1, queue.length)}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ExerciseBody view={view} done={result !== null} onResult={handleResult} />
          {result && <Feedback result={result} explanation={view.explanation} />}
        </CardContent>
        {result && (
          <CardFooter className="flex flex-wrap gap-2">
            <Button size="lg" onClick={next} autoFocus>
              {t.common.next}
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
            {result.verdict === "wrong" && result.input && !isRepeat && !overridden && (
              <Button size="lg" variant="ghost" onClick={handleOverride}>{t.exercise.override}</Button>
            )}
            {overridden && <Badge variant="secondary">{t.exercise.overridden}</Badge>}
          </CardFooter>
        )}
      </Card>
    </div>
  )
}
