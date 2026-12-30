"use client"

import { useState } from "react"
import { LightbulbIcon } from "lucide-react"
import { ChoiceList } from "@/components/exercise/choice-list"
import { PhraseList } from "@/components/lesson/phrase-list"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import type { BiteStep } from "@/lib/content/schema"
import { t } from "@/lib/strings"
import { StepCard } from "./step-card"

/** Examples first, then a guess, then the rule. A wrong guess has no consequences. */
export function GuessStep({ step, onDone }: { step: Extract<BiteStep, { type: "guess" }>; onDone: () => void }) {
  const [chosen, setChosen] = useState<number | null>(null)
  return (
    <StepCard type="guess" title={t.bite.guess} description={t.bite.guessText} done={chosen !== null} onDone={onDone}>
      <PhraseList items={step.examples} />
      <p className="text-lg font-medium">{step.question}</p>
      <ChoiceList
        options={step.options}
        answer={step.answer}
        chosen={chosen}
        onChoose={setChosen}
        lang={step.optionsLang === "is" ? "is" : undefined}
      />
      {chosen !== null && (
        <Alert role="status">
          <LightbulbIcon />
          <AlertTitle>{chosen === step.answer ? t.bite.guessRight : t.bite.guessWrong}</AlertTitle>
          <AlertDescription>
            <div className="flex flex-col gap-3">
              <p className="text-base text-foreground">{step.rule}</p>
              <PhraseList items={[step.solution]} />
              {step.note && <p>{step.note}</p>}
            </div>
          </AlertDescription>
        </Alert>
      )}
    </StepCard>
  )
}
