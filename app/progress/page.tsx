import type { Metadata } from "next"
import { ProgressView } from "@/components/app/progress-view"
import { getDrills, getPatterns, getStages } from "@/lib/content/load"
import { t } from "@/lib/strings"

export const metadata: Metadata = { title: t.progress.title }

export default function Page() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t.progress.title}</h1>
      <ProgressView
        units={getStages().flatMap((s) => s.units.map((u) => u.id))}
        drills={getDrills().map(({ id, pattern, skill }) => ({ id, pattern, skill }))}
        patterns={getPatterns()}
      />
    </div>
  )
}
