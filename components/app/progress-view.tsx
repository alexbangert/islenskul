"use client"

import { useLiveQuery } from "dexie-react-hooks"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Drill, Pattern, Skill } from "@/lib/content/schema"
import { db, finishedUnits } from "@/lib/db"
import { accuracy, countTags, skillMatrix } from "@/lib/stats"
import { t } from "@/lib/strings"

const SKILLS: Skill[] = ["gender", "NFET", "ÞFET"]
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

export function ProgressView({ units, drills, patterns }: {
  units: string[]
  drills: Pick<Drill, "id" | "pattern" | "skill">[]
  patterns: Record<Pattern, { title: string; example: string }>
}) {
  const data = useLiveQuery(async () => {
    const attempts = await db.attempts.toArray()
    const finished = await finishedUnits()
    return {
      recent: attempts.filter((a) => a.at > Date.now() - MONTH),
      total: attempts.length,
      completed: units.filter((u) => finished.has(u)).length,
    }
  }, [units])
  if (!data) return null
  const tags = countTags(data.recent)
  const share = skillMatrix(data.recent, drills)
  const formats = [...new Set(data.recent.map((a) => a.format))]
  const stats = [
    { label: t.progress.units, value: `${data.completed} / ${units.length}` },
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
          <CardTitle>{t.progress.patterns}</CardTitle>
          <CardDescription>{t.progress.patternsText}</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.progress.pattern}</TableHead>
                {SKILLS.map((s) => <TableHead key={s} className="text-right">{t.skill[s]}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(Object.keys(patterns) as Pattern[]).map((p) => (
                <TableRow key={p}>
                  <TableHead scope="row" className="whitespace-normal">
                    <span lang="is">{patterns[p].example}</span>
                    <span className="block text-xs font-normal text-muted-foreground">{patterns[p].title}</span>
                  </TableHead>
                  {SKILLS.map((s) => {
                    const value = share(p, s)
                    return <TableCell key={s} className="text-right tabular-nums">{value === null ? "–" : `${value} %`}</TableCell>
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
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
            <CardTitle>{t.progress.formats}</CardTitle>
            <CardDescription>{t.progress.formatsText}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {formats.map((format) => {
              const value = accuracy(data.recent.filter((a) => a.format === format))
              return <Bar key={format} label={t.exercise.format[format]} value={value} text={`${value} %`} />
            })}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
