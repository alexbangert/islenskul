"use client"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { LearnerGender } from "@/lib/answer/normalize"
import { saveSettings } from "@/lib/db"
import { t } from "@/lib/strings"

export function GenderChoice({ value }: { value: LearnerGender | null }) {
  return (
    <ToggleGroup
      variant="outline"
      className="flex-wrap"
      aria-label={t.settings.gender}
      value={value ? [value] : []}
      onValueChange={(v) => {
        if (v[0]) void saveSettings({ gender: v[0] as LearnerGender })
      }}
    >
      {(["m", "f", "n"] as const).map((g) => (
        <ToggleGroupItem key={g} value={g}>{t.gender[g]}</ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
