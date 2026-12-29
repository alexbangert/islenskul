"use client"

import { useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react"
import { AudioProvider } from "@/components/audio"
import { ExerciseRunner } from "@/components/exercise/exercise-runner"
import { GrammarTopicView } from "@/components/grammar/grammar-topic-view"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { AudioMap, LessonMeta } from "@/lib/content/load"
import type { GrammarTopic, Lesson, Word } from "@/lib/content/schema"
import { useSettings } from "@/hooks/use-settings"
import { db, saveProgress } from "@/lib/db"
import { lessonTasks } from "@/lib/exercise/formats"
import { t } from "@/lib/strings"
import { DialogueStep } from "./dialogue-step"
import { PhraseList } from "./phrase-list"
import { RecapStep } from "./recap-step"
import { SpeakingStep } from "./speaking-step"
import { WordList } from "./word-list"
import { WritingStep } from "./writing-step"

const STEPS = ["intro", "understand", "grammar", "practice", "produce", "speak", "review"] as const

export interface LessonViewProps {
  meta: LessonMeta
  lesson: Lesson
  words: Word[]
  topics: GrammarTopic[]
  audio: AudioMap
  nextLessonId?: string
}

export function LessonView(props: LessonViewProps) {
  const { lesson, meta } = props
  // null = loaded, but nothing stored yet
  const progress = useLiveQuery(
    async () => (await db.lessonProgress.get(lesson.id)) ?? null,
    [lesson.id]
  )
  const step = STEPS[progress?.step ?? 0] ?? "intro"
  const index = STEPS.indexOf(step)
  const go = (i: number) => {
    void saveProgress(lesson.id, { step: i })
    window.scrollTo({ top: 0 })
  }

  return (
    <AudioProvider audio={props.audio}>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">{t.home.lesson(meta.number)}</p>
          <h1 className="text-2xl font-semibold">{meta.title}</h1>
        </header>
        {progress !== undefined && (
          <Tabs value={step} onValueChange={(v) => go(STEPS.indexOf(v))} className="gap-6">
            <div className="-mx-4 overflow-x-auto px-4">
              <TabsList>
                {STEPS.map((s) => (
                  <TabsTrigger key={s} value={s}>{t.steps[s]}</TabsTrigger>
                ))}
              </TabsList>
            </div>
            <TabsContent value="intro" className="flex flex-col gap-6">
              <IntroStep {...props} />
            </TabsContent>
            <TabsContent value="understand">
              <DialogueStep dialogue={lesson.dialogue} />
            </TabsContent>
            <TabsContent value="grammar" className="flex flex-col gap-10">
              {props.topics.map((topic) => <GrammarTopicView key={topic.id} topic={topic} />)}
            </TabsContent>
            <TabsContent value="practice">
              <PracticeStep lesson={lesson} />
            </TabsContent>
            <TabsContent value="produce">
              <WritingStep lessonId={lesson.id} writing={lesson.writing} savedText={progress?.text ?? ""} />
            </TabsContent>
            <TabsContent value="speak">
              <SpeakingStep speaking={lesson.speaking} />
            </TabsContent>
            <TabsContent value="review">
              <RecapStep
                lessonId={lesson.id}
                words={props.words}
                completed={Boolean(progress?.completedAt)}
                nextLessonId={props.nextLessonId}
              />
            </TabsContent>
            <div className="flex justify-between gap-2">
              <Button size="lg" variant="ghost" disabled={index === 0} onClick={() => go(index - 1)}>
                <ArrowLeftIcon data-icon="inline-start" />
                {t.common.back}
              </Button>
              {index < STEPS.length - 1 && (
                <Button size="lg" variant="outline" onClick={() => go(index + 1)}>
                  {t.steps[STEPS[index + 1]]}
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              )}
            </div>
          </Tabs>
        )}
      </div>
    </AudioProvider>
  )
}

function IntroStep({ lesson, meta, words }: LessonViewProps) {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t.lesson.goals}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {meta.goals.map((g) => <li key={g}>{g}</li>)}
          </ul>
          <p className="leading-relaxed">{lesson.intro.text}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t.lesson.phrases}</CardTitle>
        </CardHeader>
        <CardContent>
          <PhraseList items={lesson.intro.phrases} />
        </CardContent>
      </Card>
      <WordList words={words} />
    </>
  )
}

function PracticeStep({ lesson }: { lesson: Lesson }) {
  const [started, setStarted] = useState(false)
  const { settings: { moreTyping } } = useSettings()
  if (!started) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t.steps.practice}</CardTitle>
          <CardDescription>{moreTyping ? t.lesson.practiceIntroTyped : t.lesson.practiceIntro}</CardDescription>
        </CardHeader>
        <CardFooter>
          <Button size="lg" onClick={() => setStarted(true)}>{t.common.start}</Button>
        </CardFooter>
      </Card>
    )
  }
  return (
    <ExerciseRunner
      tasks={lessonTasks(lesson.exercises, moreTyping)}
      mode="lesson"
      summary={(ok, total, restart) => (
        <Card>
          <CardHeader>
            <CardTitle>{t.lesson.practiceDone}</CardTitle>
            <CardDescription>{t.lesson.practiceSummary(ok, total)}</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button size="lg" variant="outline" onClick={restart}>{t.common.again}</Button>
          </CardFooter>
        </Card>
      )}
    />
  )
}
