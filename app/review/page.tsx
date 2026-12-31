import type { Metadata } from "next"
import { ReviewView } from "@/components/app/review-view"
import { getAudio, getDrills, getWords } from "@/lib/content/load"
import { isReviewed } from "@/lib/review"
import { t } from "@/lib/strings"

export const metadata: Metadata = { title: t.review.title }

export default function Page() {
  const drills = getDrills().filter((d) => isReviewed(d.skill))
  const words = getWords()
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t.review.title}</h1>
      <ReviewView drills={drills} words={words} audio={getAudio([drills, words.map((w) => w.is)])} />
    </div>
  )
}
