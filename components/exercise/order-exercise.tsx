"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { checkAnswer } from "@/lib/answer/check"
import { tokenize } from "@/lib/answer/normalize"
import type { Exercise } from "@/lib/content/schema"
import { t } from "@/lib/strings"
import type { Result } from "./feedback"

type Order = Extract<Exercise, { type: "order" }>

/** Deterministic, so server and browser render the same order. */
function scramble(words: string[]): string[] {
  const sorted = [...words].sort((a, b) => a.localeCompare(b, "is"))
  return sorted.join(" ") === words.join(" ") ? sorted.reverse() : sorted
}

export function OrderExercise({
  exercise,
  done,
  onResult,
}: {
  exercise: Order
  done: boolean
  onResult: (result: Result) => void
}) {
  const names = new Set(
    exercise.accepted[0].match(/(?<=\s)\p{Lu}\p{L}*/gu)?.map((w) => w.toLowerCase())
  )
  const words = scramble(tokenize(exercise.accepted[0])).map((w) =>
    names.has(w) || exercise.de.includes(w[0].toUpperCase() + w.slice(1))
      ? w[0].toUpperCase() + w.slice(1)
      : w
  )
  const [picked, setPicked] = useState<number[]>([])
  const complete = picked.length === words.length
  const submit = () =>
    onResult(checkAnswer(picked.map((i) => words[i]).join(" "), exercise.accepted, {}))

  return (
    <div className="flex flex-col gap-5">
      <p className="text-xl font-medium">{exercise.de}</p>
      <div className="flex min-h-14 flex-wrap items-center gap-2 border-b pb-3" aria-label={t.exercise.chosen} role="group">
        {picked.length === 0 && <span className="text-muted-foreground">{t.exercise.tapWords}</span>}
        {picked.map((i) => (
          <Button key={i} variant="secondary" size="lg" lang="is" disabled={done} onClick={() => setPicked(picked.filter((p) => p !== i))}>
            {words[i]}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {words.map((w, i) => (
          <Button key={i} variant="outline" size="lg" lang="is" disabled={done || picked.includes(i)} onClick={() => setPicked([...picked, i])}>
            {w}
          </Button>
        ))}
      </div>
      {!done && (
        <div className="flex gap-2">
          <Button size="lg" disabled={!complete} onClick={submit}>{t.common.check}</Button>
          <Button size="lg" variant="ghost" disabled={picked.length === 0} onClick={() => setPicked([])}>{t.exercise.reset}</Button>
        </div>
      )}
    </div>
  )
}
