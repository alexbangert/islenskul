"use client"

import Link from "next/link"
import { useLiveQuery } from "dexie-react-hooks"
import { ArrowRightIcon, CheckIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import type { Stage } from "@/lib/content/schema"
import { db, finishedUnits } from "@/lib/db"
import { t } from "@/lib/strings"
import { LinkButton } from "./link-button"

type StageMeta = Pick<Stage, "id" | "number" | "title" | "goal"> & { units: { id: string; title: string }[] }

export function HomeView({ stages }: { stages: StageMeta[] }) {
  const finished = useLiveQuery(finishedUnits)
  const due = useLiveQuery(() => db.reviews.where("due").belowOrEqual(Date.now()).count())
  const open = (s: StageMeta) => s.units.findIndex((u) => !finished?.has(u.id))
  const next = stages.find((s) => open(s) >= 0)
  const index = next ? open(next) : -1

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold" lang="is">Góðan daginn!</h1>
        <p className="text-muted-foreground">{t.motto}</p>
      </header>

      {finished && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardDescription>{t.home.nextUp}</CardDescription>
              <CardTitle>{next ? `${t.home.stage(next.number)}: ${next.title}` : t.home.allDone}</CardTitle>
              {next && <CardDescription>{t.unit.position(index + 1, next.units.length, next.units[index].title)}</CardDescription>}
            </CardHeader>
            {next && (
              <CardFooter className="mt-auto">
                <LinkButton href={`/stages/${next.id}#${next.units[index].id}`}>
                  {finished.size > 0 ? t.common.continue : t.common.start}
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
                <LinkButton variant="outline" href="/review">{t.nav.review}</LinkButton>
              </CardFooter>
            )}
          </Card>
        </div>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">{t.home.path}</h2>
        <ol className="flex flex-col divide-y rounded-2xl border">
          {stages.map((s) => {
            const done = s.units.filter((u) => finished?.has(u.id)).length
            return (
              <li key={s.id}>
                <Link href={`/stages/${s.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted">
                  <span className="w-6 text-muted-foreground">{s.number}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">{s.title}</span>
                    <span className="text-sm text-muted-foreground">{s.goal}</span>
                  </span>
                  {done === s.units.length ? (
                    <Badge variant="secondary"><CheckIcon data-icon="inline-start" />{t.home.done}</Badge>
                  ) : (
                    done > 0 && <Badge variant="outline">{t.home.units(done, s.units.length)}</Badge>
                  )}
                </Link>
              </li>
            )
          })}
        </ol>
        <p className="text-sm text-muted-foreground">{t.home.later}</p>
      </section>
    </div>
  )
}
