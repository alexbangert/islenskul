"use client"

import { useEffect } from "react"
import Link from "next/link"
import { useLiveQuery } from "dexie-react-hooks"
import { ArrowRightIcon, CheckIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { useSettings } from "@/hooks/use-settings"
import type { Chapter } from "@/lib/content/load"
import type { Word } from "@/lib/content/schema"
import { db, enrolWords } from "@/lib/db"
import { t } from "@/lib/strings"
import { GenderChoice } from "./gender-choice"
import { LinkButton } from "./link-button"

export function HomeView({ chapters, words }: { chapters: Chapter[]; words: Word[] }) {
  useEffect(() => {
    // Lessons finished before words were reviewed, or restored from a backup.
    void enrolWords(words)
  }, [words])
  const { isSet } = useSettings()
  const progress = useLiveQuery(() => db.lessonProgress.toArray())
  const due = useLiveQuery(() => db.reviews.where("due").belowOrEqual(Date.now()).count())
  const byId = new Map(progress?.map((p) => [p.lessonId, p]))
  const next = chapters
    .flatMap((c) => c.lessons)
    .find((l) => l.available && !byId.get(l.id)?.completedAt)

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold" lang="is">Góðan daginn!</h1>
        <p className="text-muted-foreground">{t.motto}</p>
      </header>

      {isSet === false && (
        <Card>
          <CardHeader>
            <CardTitle>{t.home.genderTitle}</CardTitle>
            <CardDescription>{t.home.genderText}</CardDescription>
          </CardHeader>
          <CardContent><GenderChoice value={null} /></CardContent>
        </Card>
      )}

      {progress && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardDescription>{t.home.nextUp}</CardDescription>
              <CardTitle>{next ? `${t.home.lesson(next.number)}: ${next.title}` : t.home.allDone}</CardTitle>
            </CardHeader>
            {next && (
              <CardFooter className="mt-auto">
                <LinkButton href={`/lessons/${next.id}`}>
                  {byId.has(next.id) ? t.common.continue : t.common.start}
                  <ArrowRightIcon data-icon="inline-end" />
                </LinkButton>
              </CardFooter>
            )}
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>{t.review.title}</CardDescription>
              <CardTitle>{due ? t.home.due(due) : t.home.dueNone}</CardTitle>
            </CardHeader>
            {Boolean(due) && (
              <CardFooter className="mt-auto">
                <LinkButton variant="outline" href="/review">
                  {t.nav.review}
                </LinkButton>
              </CardFooter>
            )}
          </Card>
        </div>
      )}

      {chapters.map((c) => (
        <section key={c.id} className="flex flex-col gap-3">
          <h2 className="flex flex-col">
            <span className="text-sm text-muted-foreground">{t.home.chapter(c.id)}</span>
            <span className="text-lg font-medium">{c.title}</span>
          </h2>
          <ul className="flex flex-col divide-y rounded-2xl border">
            {c.lessons.map((l) => {
              const p = byId.get(l.id)
              const row = (
                <>
                  <span className="w-6 text-muted-foreground">{l.number}</span>
                  <span className="flex-1">{l.title}</span>
                  {!l.available && <span className="text-sm text-muted-foreground">{t.home.planned}</span>}
                  {p?.completedAt ? (
                    <Badge variant="secondary"><CheckIcon data-icon="inline-start" />{t.home.done}</Badge>
                  ) : (
                    p && <Badge variant="outline">{t.home.started}</Badge>
                  )}
                </>
              )
              return (
                <li key={l.id}>
                  {l.available ? (
                    <Link href={`/lessons/${l.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted">{row}</Link>
                  ) : (
                    <div className="flex items-center gap-3 px-4 py-3 text-muted-foreground">{row}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
