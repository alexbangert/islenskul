"use client"

import { useSyncExternalStore } from "react"
import Link from "next/link"
import { useLiveQuery } from "dexie-react-hooks"
import { ArrowRightIcon, CheckIcon } from "lucide-react"
import { AudioProvider } from "@/components/audio"
import { BitePlayer } from "@/components/bite/bite-player"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useSettings } from "@/hooks/use-settings"
import type { AudioMap, LessonMeta } from "@/lib/content/load"
import type { Bite, GrammarTable, GrammarTopic, Lesson, Word } from "@/lib/content/schema"
import { db } from "@/lib/db"
import { t } from "@/lib/strings"
import { DialogueStep } from "./dialogue-step"
import { PhraseList } from "./phrase-list"
import { WordList } from "./word-list"

export interface LessonViewProps {
  meta: LessonMeta
  lesson: Lesson
  words: Word[]
  topics: Pick<GrammarTopic, "id" | "title">[]
  tables: Record<string, GrammarTable>
  audio: AudioMap
  nextLessonId?: string
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange)
  return () => window.removeEventListener("hashchange", onChange)
}

function show(id: string, replace = false) {
  if (replace) window.location.replace(`#${id}`)
  else window.location.hash = id
  window.scrollTo({ top: 0 })
}

/**
 * A lesson as a list of small portions. The open one is the URL fragment, so
 * "back" returns to the list and a single page works offline.
 */
export function LessonView(props: LessonViewProps) {
  const { lesson, meta, words, topics } = props
  const { bites } = lesson
  const open = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "")
  const { settings } = useSettings()
  const progress = useLiveQuery(async () => (await db.lessonProgress.get(lesson.id)) ?? null, [lesson.id])
  const isDone = (b: Bite) => Boolean(progress?.completedAt || progress?.bites?.includes(b.id))
  const index = bites.findIndex((b) => b.id === open)
  const next = bites.find((b) => !isDone(b))

  return (
    <AudioProvider audio={props.audio}>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">{t.home.lesson(meta.number)}</p>
          <h1 className="text-2xl font-semibold">{meta.title}</h1>
        </header>
        {progress === undefined ? null : index >= 0 ? (
          <BitePlayer
            key={open}
            lesson={lesson}
            bite={bites[index]}
            words={words}
            tables={props.tables}
            next={bites[index + 1]}
            nextLessonId={props.nextLessonId}
            moreTyping={settings.moreTyping}
            savedText={progress?.text ?? ""}
            onOpen={(id) => show(id, true)}
            onClose={() => show("", true)}
          />
        ) : (
          <>
            <p className="text-muted-foreground">{t.bite.intro(bites.length)}</p>
            <ol className="flex flex-col divide-y rounded-2xl border">
              {bites.map((b, i) => (
                <li key={b.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-6 text-muted-foreground">{i + 1}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">{b.title}</span>
                    <span className="text-sm text-muted-foreground">{b.words.length > 0 ? t.bite.wordCount(b.words.length) : t.bite.practiceOnly}</span>
                  </span>
                  {isDone(b) && <Badge variant="secondary"><CheckIcon data-icon="inline-start" />{t.bite.finished}</Badge>}
                  <Button variant={b === next ? "default" : "outline"} size="lg" aria-label={`${t.common.start}: ${b.title}`} onClick={() => show(b.id)}>
                    {isDone(b) ? t.common.again : t.common.start}
                    {b === next && <ArrowRightIcon data-icon="inline-end" />}
                  </Button>
                </li>
              ))}
            </ol>
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-medium">{t.bite.lookup}</h2>
              <WordList words={words} />
              <Accordion>
                <AccordionItem value="phrases">
                  <AccordionTrigger>{t.lesson.phrases}</AccordionTrigger>
                  <AccordionContent className="flex flex-col gap-4">
                    <p>{lesson.intro.text}</p>
                    <PhraseList items={lesson.intro.phrases} />
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="dialogue">
                  <AccordionTrigger>{t.bite.dialogue(lesson.dialogue.title)}</AccordionTrigger>
                  <AccordionContent><DialogueStep dialogue={lesson.dialogue} /></AccordionContent>
                </AccordionItem>
                <AccordionItem value="grammar">
                  <AccordionTrigger>{t.grammar.title}</AccordionTrigger>
                  <AccordionContent>
                    <ul className="flex flex-col gap-2">
                      {topics.map((topic) => (
                        <li key={topic.id}><Link className="underline underline-offset-4" href={`/grammar/${topic.id}`}>{topic.title}</Link></li>
                      ))}
                    </ul>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </section>
          </>
        )}
      </div>
    </AudioProvider>
  )
}
