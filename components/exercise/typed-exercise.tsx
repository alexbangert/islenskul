"use client"

import { useId, useState } from "react"
import { AudioButton } from "@/components/audio"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { useFormIndex } from "@/hooks/use-form-index"
import { useSettings } from "@/hooks/use-settings"
import { checkAnswer } from "@/lib/answer/check"
import { expandAnswers, resolveGender } from "@/lib/answer/normalize"
import type { TypedView } from "@/lib/exercise/formats"
import { t } from "@/lib/strings"
import { AnswerInput } from "./answer-input"
import type { Result } from "./feedback"

export function TypedExercise({
  view,
  done,
  onResult,
}: {
  view: TypedView
  done: boolean
  onResult: (result: Result) => void
}) {
  const id = useId()
  const [value, setValue] = useState("")
  const forms = useFormIndex()
  const { settings } = useSettings()
  const answers = expandAnswers(view.accepted, settings.gender)
  const frame = view.frame && resolveGender(view.frame, settings.gender)
  const given = view.parts?.join(" · ") ?? frame

  const submit = () => {
    if (!value.trim() || done) return
    const result = checkAnswer(value, answers, forms)
    // The learner's own form is the solution to show, unless they used another valid one.
    const best = result.verdict === "wrong" && result.issues.length > 1 ? answers[0] : result.solution
    onResult({ ...result, input: value, solution: frame ? frame.replace("___", best) : best })
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <FieldGroup>
        {view.audio && (
          <div>
            <AudioButton text={resolveGender(view.audio, settings.gender)} label={t.common.play} />
          </div>
        )}
        {(given || view.de) && (
          <div className="flex flex-col gap-1">
            {given && <p className="text-xl font-medium" lang="is">{given}</p>}
            {view.de && <p className={given ? "text-muted-foreground" : "text-xl font-medium"}>{view.de}</p>}
          </div>
        )}
        <Field data-disabled={done || undefined}>
          <FieldLabel htmlFor={id}>{t.exercise.answer}</FieldLabel>
          <AnswerInput id={id} value={value} onValueChange={setValue} disabled={done} autoFocus />
          {view.lemma && <FieldDescription>{t.exercise.lemma(view.lemma)}</FieldDescription>}
          {view.hint && <FieldDescription>{view.hint}</FieldDescription>}
        </Field>
        {!done && (
          <Button type="submit" size="lg" className="self-start" disabled={!value.trim()}>
            {t.common.check}
          </Button>
        )}
      </FieldGroup>
    </form>
  )
}
