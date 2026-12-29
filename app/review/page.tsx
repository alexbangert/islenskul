import type { Metadata } from "next"
import { ReviewView } from "@/components/app/review-view"
import { getAudio, getAvailableLessons, getAvailableWords, getGrammarTopics, getLesson } from "@/lib/content/load"
import { t } from "@/lib/strings"

export const metadata: Metadata = { title: t.review.title }

export default function Page() {
  const exercises = [
    ...getAvailableLessons().flatMap((l) => getLesson(l.id).exercises),
    ...getGrammarTopics().flatMap((topic) => topic.build),
  ]
  const words = getAvailableWords()
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t.review.title}</h1>
      <ReviewView exercises={exercises} words={words} audio={getAudio([exercises, words.map((w) => w.is)])} />
    </div>
  )
}
