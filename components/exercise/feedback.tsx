"use client"

import { CheckIcon, InfoIcon, XIcon } from "lucide-react"
import { AudioButton } from "@/components/audio"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import type { Issue, Verdict } from "@/lib/answer/check"
import { explainIssue } from "@/lib/answer/explain"
import { t } from "@/lib/strings"

export interface Result {
  verdict: Verdict
  /** Full solution sentence. */
  solution: string
  issues: Issue[]
  /** What the learner entered; only typed answers can be disputed. */
  input?: string
}

const ICON = { correct: CheckIcon, minor: InfoIcon, wrong: XIcon }

export function Feedback({ result, explanation }: { result: Result; explanation: string }) {
  const Icon = ICON[result.verdict]
  return (
    <Alert role="status" variant={result.verdict === "wrong" ? "destructive" : "default"}>
      <Icon />
      <AlertTitle>{t.exercise[result.verdict]}</AlertTitle>
      <AlertDescription>
        <div className="flex flex-col gap-3">
          {result.issues.length > 0 && (
            <ul className="flex flex-col gap-1">
              {result.issues.slice(0, 3).map((issue, i) => (
                <li key={i}>{explainIssue(issue)}</li>
              ))}
            </ul>
          )}
          <div className="flex items-center gap-1 text-foreground">
            <AudioButton text={result.solution} />
            <span className="text-base font-medium" lang="is">
              {result.solution}
            </span>
          </div>
          <p>{explanation}</p>
        </div>
      </AlertDescription>
    </Alert>
  )
}
