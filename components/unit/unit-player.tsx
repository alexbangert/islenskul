"use client"

import { useEffect, useState } from "react"
import { ArrowRightIcon, XIcon } from "lucide-react"
import { LinkButton } from "@/components/app/link-button"
import { ExerciseRunner, type StaticStep } from "@/components/exercise/exercise-runner"
import { GrammarTable } from "@/components/grammar/grammar-table"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import type { Drill, GrammarTable as TableData, Unit, UnitStep, Word } from "@/lib/content/schema"
import { completeUnit } from "@/lib/db"
import { drillItems } from "@/lib/exercise/drills"
import { unitFormat, type Task } from "@/lib/exercise/formats"
import { t } from "@/lib/strings"
import { GuessStep } from "./guess-step"
import { PairsStep } from "./pairs-step"
import { StepCard } from "./step-card"
import { WordsStep, type NewWord } from "./words-step"

export interface UnitPlayerProps {
  unit: Unit
  /** All words of the stage. */
  words: Word[]
  drills: Drill[]
  /** Grammar tables shown in units, as "topic/section". */
  tables: Record<string, TableData>
  /** This unit and all before it, in teaching order. */
  reached: string[]
  next?: Unit
  nextStageId?: string
  moreTyping: boolean
  onOpen: (id: string) => void
  onClose: () => void
}

/** Plays the steps of one unit, exercises included. */
export function UnitPlayer(props: UnitPlayerProps) {
  const { unit, words, drills, reached, moreTyping } = props
  const own = unit.words.flatMap(({ id, example }): NewWord[] => {
    const word = words.find((w) => w.id === id)
    return word ? [{ ...word, example }] : []
  })

  // Sentences are drawn once per visit.
  const [entries] = useState(() =>
    unit.steps.flatMap((step, i): (Task | StaticStep)[] => {
      if (step.type === "drill") {
        return drillItems(step, drills, new Set(reached), Math.random).flatMap((item) =>
          item.kind === "exercise" ? [{ item, format: unitFormat(item.exercise, moreTyping) }] : []
        )
      }
      return [{ key: `${step.type}-${i}`, render: (onDone) => <Step step={step} own={own} tables={props.tables} onDone={onDone} /> }]
    })
  )
  return (
    <section className="flex flex-col gap-4" aria-label={unit.title}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-medium">{unit.title}</h2>
        <Button variant="ghost" size="icon" aria-label={t.unit.close} onClick={props.onClose}><XIcon /></Button>
      </div>
      <ExerciseRunner tasks={entries} mode="unit" summary={() => <UnitDone {...props} own={own} />} />
    </section>
  )
}

function Step({ step, own, tables, onDone }: { step: Exclude<UnitStep, { type: "drill" }>; own: NewWord[]; tables: Record<string, TableData>; onDone: () => void }) {
  switch (step.type) {
    case "guess":
      return <GuessStep step={step} onDone={onDone} />
    case "words":
      return <WordsStep words={own} onDone={onDone} />
    case "pairs":
      return <PairsStep words={own} onDone={onDone} />
    case "table":
      return (
        <StepCard type="table" title={t.unit.table} description={step.text} done onDone={onDone}>
          <GrammarTable table={tables[`${step.topic}/${step.section}`]} />
        </StepCard>
      )
  }
}

function UnitDone({ unit, words, own, next, nextStageId, onOpen }: UnitPlayerProps & { own: Word[] }) {
  useEffect(() => {
    void completeUnit(unit.id, words)
  }, [unit, words])
  return (
    <Card data-step="done">
      <CardHeader>
        <CardTitle>{t.unit.done}</CardTitle>
        <CardDescription>{unit.can}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {own.length > 0 && (
          <p>
            {t.unit.newWords}: <span className="font-medium" lang="is">{own.map((w) => w.is).join(", ")}</span>
          </p>
        )}
        <LinkButton variant="link" className="h-auto self-start p-0" href={`/grammar/${unit.topic}`}>{t.unit.more}</LinkButton>
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        {next ? (
          <Button size="lg" onClick={() => onOpen(next.id)}>
            {t.unit.next(next.title)}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        ) : (
          nextStageId && <LinkButton href={`/stages/${nextStageId}`}>{t.stage.next}</LinkButton>
        )}
        <LinkButton variant="ghost" href="/">{t.unit.enough}</LinkButton>
      </CardFooter>
    </Card>
  )
}
