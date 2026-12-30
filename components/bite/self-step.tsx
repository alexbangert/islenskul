"use client"

import { GenderChoice } from "@/components/app/gender-choice"
import { useSettings } from "@/hooks/use-settings"
import { t } from "@/lib/strings"
import { StepCard } from "./step-card"

/** Asks for the learner's own form, right after the forms were introduced. */
export function SelfStep({ onDone }: { onDone: () => void }) {
  const { settings, isSet } = useSettings()
  return (
    <StepCard type="self" title={t.bite.self} description={t.bite.selfText} done={Boolean(isSet)} onDone={onDone}>
      <GenderChoice value={isSet ? settings.gender : null} />
    </StepCard>
  )
}
