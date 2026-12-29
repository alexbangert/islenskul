"use client"

import { useState } from "react"
import { AudioButton } from "@/components/audio"
import { AnswerInput } from "@/components/exercise/answer-input"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import type { Lesson } from "@/lib/content/schema"
import { saveProgress } from "@/lib/db"
import { t } from "@/lib/strings"

export function WritingStep({
  lessonId,
  writing,
  savedText,
}: {
  lessonId: string
  writing: Lesson["writing"]
  savedText: string
}) {
  const [text, setText] = useState(savedText)
  const [compared, setCompared] = useState(false)
  const update = (value: string) => {
    setText(value)
    void saveProgress(lessonId, { text: value })
  }
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{t.steps.produce}</CardTitle>
          <CardDescription>{writing.prompt}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-wrap gap-2" role="group" aria-label={t.lesson.hints}>
            {writing.hints.map((h) => (
              <Badge key={h} variant="secondary" lang="is">{h}</Badge>
            ))}
          </div>
          <Field>
            <FieldLabel htmlFor="writing">{t.lesson.yourText}</FieldLabel>
            <AnswerInput id="writing" multiline value={text} onValueChange={update} />
          </Field>
          <Button size="lg" className="self-start" disabled={!text.trim() || compared} onClick={() => setCompared(true)}>
            {t.lesson.compare}
          </Button>
        </CardContent>
      </Card>
      {compared && (
        <Card>
          <CardHeader>
            <CardTitle>{t.lesson.sample}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex items-start gap-2">
              <AudioButton text={writing.sample.is} />
              <div className="flex flex-col gap-1">
                <p className="text-base font-medium" lang="is">{writing.sample.is}</p>
                <p className="text-muted-foreground">{writing.sample.de}</p>
              </div>
            </div>
            <FieldSet>
              <FieldLegend variant="label">{t.lesson.checklist}</FieldLegend>
              <FieldGroup>
                {writing.checklist.map((item, i) => (
                  <Field key={item} orientation="horizontal">
                    <Checkbox id={`check-${i}`} />
                    <FieldLabel htmlFor={`check-${i}`}>{item}</FieldLabel>
                  </Field>
                ))}
              </FieldGroup>
            </FieldSet>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
