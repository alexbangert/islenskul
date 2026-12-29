"use client"

import { useState } from "react"
import { AudioButton } from "@/components/audio"
import { useFormIndex } from "@/hooks/use-form-index"
import { useSettings } from "@/hooks/use-settings"
import { checkAnswer } from "@/lib/answer/check"
import { expandAnswers, resolveGender } from "@/lib/answer/normalize"
import type { ChoiceView } from "@/lib/exercise/formats"
import { t } from "@/lib/strings"
import { ChoiceList } from "./choice-list"
import type { Result } from "./feedback"

export function ChoiceExercise({
  view,
  done,
  onResult,
}: {
  view: ChoiceView
  done: boolean
  onResult: (result: Result) => void
}) {
  const [chosen, setChosen] = useState<number | null>(null)
  const forms = useFormIndex()
  const { settings } = useSettings()
  const resolve = (text: string) => resolveGender(text, settings.gender)
  const options = view.options.map(resolve)
  const sentence = (i: number) => (view.frame ? resolve(view.frame).replace("___", options[i]) : options[i])

  const choose = (i: number) => {
    setChosen(i)
    const solution = sentence(view.answer)
    if (i === view.answer) return onResult({ verdict: "correct", solution, issues: [] })
    onResult({
      verdict: "wrong",
      solution,
      issues: view.accepted
        ? checkAnswer(sentence(i), expandAnswers(view.accepted, settings.gender), forms).issues
        : [{ tag: "comprehension" }],
    })
  }
  return (
    <div className="flex flex-col gap-5">
      {view.audio && (
        <div>
          <AudioButton text={resolve(view.audio)} label={t.common.play} />
        </div>
      )}
      {view.line && (
        <div className="flex items-center gap-1">
          <AudioButton text={view.line} />
          <p className="text-xl font-medium" lang="is">{view.line}</p>
        </div>
      )}
      {(view.frame || view.de) && (
        <div className="flex flex-col gap-1">
          {view.frame && <p className="text-xl font-medium" lang="is">{resolve(view.frame)}</p>}
          {view.de && <p className={view.frame ? "text-muted-foreground" : "text-xl font-medium"}>{view.de}</p>}
        </div>
      )}
      <ChoiceList options={options} answer={view.answer} chosen={done ? chosen : null} onChoose={choose} lang="is" />
    </div>
  )
}
