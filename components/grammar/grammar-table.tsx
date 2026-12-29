"use client"

import { useState } from "react"
import { CheckIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { GrammarTable as TableData } from "@/lib/content/schema"
import { t } from "@/lib/strings"

/** Shows a paradigm; in practice mode the learner fills in the forms. */
export function GrammarTable({ table }: { table: TableData }) {
  const [inputs, setInputs] = useState<Record<string, string> | null>(null)
  const [checked, setChecked] = useState(false)

  const quiz = table.rows.flatMap((r, i) =>
    r.cells.flatMap((c, j) => (c.quiz ? [{ key: `${i}-${j}`, text: c.text }] : []))
  )
  const isRight = (key: string, text: string) =>
    inputs?.[key]?.trim().normalize("NFC").toLowerCase() === text.toLowerCase()
  const right = quiz.filter((q) => isRight(q.key, q.text)).length

  return (
    <div className="flex flex-col gap-3">
      <p className="font-medium">{table.title}</p>
      <Table>
        <TableHeader>
          <TableRow>
            {table.columns.map((c, i) => <TableHead key={i}>{c}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((row, i) => (
            <TableRow key={row.label}>
              <TableHead scope="row">{row.label}</TableHead>
              {row.cells.map((cell, j) => {
                const key = `${i}-${j}`
                if (!inputs || !cell.quiz) {
                  return <TableCell key={j} className="text-base whitespace-normal" lang="is">{cell.text}</TableCell>
                }
                const ok = isRight(key, cell.text)
                return (
                  <TableCell key={j}>
                    <div className="flex items-center gap-2">
                      <Input
                        className="min-w-24"
                        lang="is"
                        autoCapitalize="off"
                        autoComplete="off"
                        spellCheck={false}
                        aria-label={`${row.label}, ${table.columns[j + 1] ?? ""}`}
                        aria-invalid={checked && !ok}
                        disabled={checked}
                        value={inputs[key] ?? ""}
                        onChange={(e) => setInputs({ ...inputs, [key]: e.target.value })}
                      />
                      {checked && (ok ? <CheckIcon aria-label="richtig" /> : <><XIcon aria-label="falsch" /><span lang="is">{cell.text}</span></>)}
                    </div>
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {quiz.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {inputs === null ? (
            <Button variant="outline" onClick={() => { setInputs({}); setChecked(false) }}>{t.grammar.practice}</Button>
          ) : (
            <>
              {checked ? (
                <Button onClick={() => { setInputs({}); setChecked(false) }}>{t.common.again}</Button>
              ) : (
                <Button onClick={() => setChecked(true)}>{t.common.check}</Button>
              )}
              <Button variant="ghost" onClick={() => setInputs(null)}>{t.grammar.stop}</Button>
              {checked && <span role="status">{t.grammar.fields(right, quiz.length)}</span>}
            </>
          )}
        </div>
      )}
    </div>
  )
}
