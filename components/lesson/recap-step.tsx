"use client"

import { useLiveQuery } from "dexie-react-hooks"
import { CheckIcon } from "lucide-react"
import { LinkButton } from "@/components/app/link-button"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import type { Word } from "@/lib/content/schema"
import { db, enrolWords, saveProgress } from "@/lib/db"
import { countTags } from "@/lib/stats"
import { t } from "@/lib/strings"
import { WordList } from "./word-list"

export function RecapStep({
  lessonId,
  words,
  completed,
  nextLessonId,
}: {
  lessonId: string
  words: Word[]
  completed: boolean
  nextLessonId?: string
}) {
  const attempts = useLiveQuery(
    () => db.attempts.where("lessonId").equals(lessonId).toArray(),
    [lessonId]
  )
  const tags = countTags(attempts ?? [])
  const finish = async () => {
    await saveProgress(lessonId, { completedAt: Date.now() })
    await enrolWords(words)
  }
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{t.lesson.recap}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {attempts?.length === 0 && <p>{t.lesson.recapNone}</p>}
          {attempts && attempts.length > 0 && (
            <>
              <p>
                {t.progress.accuracy}: {attempts.filter((a) => a.verdict !== "wrong").length} / {attempts.length}
              </p>
              {tags.length === 0 ? (
                <p>{t.lesson.recapClean}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {tags.map(({ tag, count }) => (
                    <Badge key={tag} variant="secondary">{t.tags[tag]}: {count}</Badge>
                  ))}
                </div>
              )}
            </>
          )}
        </CardContent>
        <CardFooter className="flex flex-wrap items-center gap-2">
          {completed ? (
            <>
              <Badge variant="secondary"><CheckIcon data-icon="inline-start" />{t.lesson.finished}</Badge>
              <LinkButton href={nextLessonId ? `/lessons/${nextLessonId}` : "/"}>
                {nextLessonId ? t.lesson.nextLesson : t.common.home}
              </LinkButton>
            </>
          ) : (
            <Button size="lg" onClick={finish}>
              {t.lesson.finish}
            </Button>
          )}
        </CardFooter>
      </Card>
      <WordList words={words} />
    </div>
  )
}
