"use client"

import { useLiveQuery } from "dexie-react-hooks"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { db, type Attempt } from "@/lib/db"
import { formatOfType } from "@/lib/exercise/formats"
import { accuracy, countTags } from "@/lib/stats"
import { t } from "@/lib/strings"

const formatOf = (a: Attempt) => a.format ?? formatOfType(a.type)
const MONTH = 30 * 24 * 60 * 60 * 1000

function Bar({ label, value, text }: { label: string; value: number; text: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between gap-4">
        <span>{label}</span>
        <span className="text-muted-foreground tabular-nums">{text}</span>
      </div>
      <Progress value={value} aria-label={label} />
    </div>
  )
}

export function ProgressView({ lessonCount }: { lessonCount: number }) {
  const data = useLiveQuery(async () => ({
    recent: await db.attempts.where("at").above(Date.now() - MONTH).toArray(),
    total: await db.attempts.count(),
    completed: await db.lessonProgress.filter((p) => Boolean(p.completedAt)).count(),
  }))
  if (!data) return null
  const tags = countTags(data.recent)
  const formats = [...new Set(data.recent.map(formatOf))]
  const stats = [
    { label: t.progress.lessons, value: `${data.completed} / ${lessonCount}` },
    { label: t.progress.exercises, value: data.total },
    { label: t.progress.accuracy, value: data.recent.length ? `${accuracy(data.recent)} %` : "–" },
  ]
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardHeader>
              <CardDescription>{s.label}</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{s.value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t.progress.mistakes}</CardTitle>
          <CardDescription>{t.progress.mistakesText}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {tags.length === 0 && <p>{t.progress.none}</p>}
          {tags.map(({ tag, count }) => (
            <Bar key={tag} label={t.tags[tag]} value={(count / tags[0].count) * 100} text={`${count}×`} />
          ))}
        </CardContent>
      </Card>
      {formats.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t.progress.skills}</CardTitle>
            <CardDescription>{t.progress.skillsText}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {formats.map((format) => {
              const value = accuracy(data.recent.filter((a) => formatOf(a) === format))
              return <Bar key={format} label={t.exercise.format[format]} value={value} text={`${value} %`} />
            })}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
