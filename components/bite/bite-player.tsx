"use client"

import { useEffect } from "react"
import { ArrowRightIcon, XIcon } from "lucide-react"
import { LinkButton } from "@/components/app/link-button"
import { ExerciseRunner, type StaticStep } from "@/components/exercise/exercise-runner"
import { GrammarTable } from "@/components/grammar/grammar-table"
import { DialogueStep } from "@/components/lesson/dialogue-step"
import { SpeakingStep } from "@/components/lesson/speaking-step"
import { WritingStep } from "@/components/lesson/writing-step"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import type { Bite, BiteStep, GrammarTable as TableData, Lesson, Word } from "@/lib/content/schema"
import { completeBite } from "@/lib/db"
import { exerciseItem, lessonFormat, type Task } from "@/lib/exercise/formats"
import { t } from "@/lib/strings"
import { ChatStep } from "./chat-step"
import { GuessStep } from "./guess-step"
import { PairsStep } from "./pairs-step"
import { SelfStep } from "./self-step"
import { StepCard } from "./step-card"
import { WordsStep, type NewWord } from "./words-step"

export interface BitePlayerProps {
  lesson: Lesson
  bite: Bite
  /** All words of the lesson. */
  words: Word[]
  /** Grammar tables shown in bites, as "topic/section". */
  tables: Record<string, TableData>
  next?: Bite
  nextLessonId?: string
  moreTyping: boolean
  savedText: string
  onOpen: (id: string) => void
  onClose: () => void
}

/** Plays the steps of one bite, exercises included. */
export function BitePlayer(props: BitePlayerProps) {
  const { lesson, bite, words, moreTyping } = props
  const own = bite.words.flatMap(({ id, example }): NewWord[] => {
    const word = words.find((w) => w.id === id)
    return word ? [{ ...word, example }] : []
  })

  const toEntry = (step: BiteStep, i: number): Task | StaticStep => {
    if (step.type === "exercise") {
      const exercise = lesson.exercises.find((e) => e.id === step.id)!
      return { item: exerciseItem(exercise), format: lessonFormat(exercise, moreTyping) }
    }
    return { key: `${step.type}-${i}`, render: (onDone) => <Step {...props} step={step} own={own} onDone={onDone} /> }
  }
  return (
    <section className="flex flex-col gap-4" aria-label={bite.title}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-medium">{bite.title}</h2>
        <Button variant="ghost" size="icon" aria-label={t.bite.close} onClick={props.onClose}><XIcon /></Button>
      </div>
      <ExerciseRunner tasks={bite.steps.map(toEntry)} mode="lesson" summary={() => <BiteDone {...props} own={own} />} />
    </section>
  )
}

function Step({ step, lesson, tables, own, savedText, onDone }: BitePlayerProps & { step: Exclude<BiteStep, { type: "exercise" }>; own: NewWord[]; onDone: () => void }) {
  switch (step.type) {
    case "guess":
      return <GuessStep step={step} onDone={onDone} />
    case "words":
      return <WordsStep words={own} onDone={onDone} />
    case "pairs":
      return <PairsStep words={own} onDone={onDone} />
    case "self":
      return <SelfStep onDone={onDone} />
    case "table":
      return (
        <StepCard type="table" title={t.bite.table} description={t.bite.tableText} done onDone={onDone}>
          <GrammarTable table={tables[`${step.topic}/${step.section}`]} />
        </StepCard>
      )
    case "chat":
      return <ChatStep step={step} dialogue={lesson.dialogue} onDone={onDone} />
  }
  return (
    <div className="flex flex-col gap-4" data-step={step.type}>
      {step.type === "dialogue" && <DialogueStep dialogue={lesson.dialogue} />}
      {step.type === "speaking" && <SpeakingStep speaking={lesson.speaking} />}
      {step.type === "writing" && <WritingStep lessonId={lesson.id} writing={lesson.writing} savedText={savedText} />}
      <Button size="lg" className="self-start" onClick={onDone}>
        {t.bite.continue}
        <ArrowRightIcon data-icon="inline-end" />
      </Button>
    </div>
  )
}

function BiteDone({ lesson, bite, words, own, next, nextLessonId, onOpen }: BitePlayerProps & { own: Word[] }) {
  useEffect(() => {
    void completeBite(lesson.id, bite.id, lesson.bites.map((b) => b.id), words)
  }, [lesson, bite, words])
  return (
    <Card data-step="done">
      <CardHeader>
        <CardTitle>{t.bite.done}</CardTitle>
        <CardDescription>{bite.can}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {own.length > 0 && (
          <p>
            {t.bite.newWords}: <span className="font-medium" lang="is">{own.map((w) => w.is).join(", ")}</span>
          </p>
        )}
        {bite.topic && <LinkButton variant="link" className="h-auto self-start p-0" href={`/grammar/${bite.topic}`}>{t.bite.more}</LinkButton>}
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        {next ? (
          <Button size="lg" onClick={() => onOpen(next.id)}>
            {t.bite.next(next.title)}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        ) : (
          nextLessonId && <LinkButton href={`/lessons/${nextLessonId}`}>{t.lesson.nextLesson}</LinkButton>
        )}
        <LinkButton variant="ghost" href="/">{t.bite.enough}</LinkButton>
      </CardFooter>
    </Card>
  )
}
