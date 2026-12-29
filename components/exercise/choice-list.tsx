"use client"

import { CheckIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Options that reveal right and wrong once one is chosen. */
export function ChoiceList({
  options,
  answer,
  chosen,
  onChoose,
  lang,
}: {
  options: string[]
  answer: number
  chosen: number | null
  onChoose: (index: number) => void
  lang?: string
}) {
  return (
    <div className="flex flex-col gap-2">
      {options.map((option, i) => {
        const reveal = chosen !== null
        const right = reveal && i === answer
        const wrong = reveal && i === chosen && i !== answer
        return (
          <Button
            key={option}
            type="button"
            size="lg"
            variant={right ? "secondary" : wrong ? "destructive" : "outline"}
            className="h-auto min-h-10 justify-start py-2 text-left whitespace-normal"
            disabled={reveal && !right && !wrong}
            onClick={() => !reveal && onChoose(i)}
            lang={lang}
          >
            {right && <CheckIcon data-icon="inline-start" />}
            {wrong && <XIcon data-icon="inline-start" />}
            {option}
          </Button>
        )
      })}
    </div>
  )
}
