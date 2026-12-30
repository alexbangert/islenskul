import type { Metadata } from "next"
import { LessonView } from "@/components/lesson/lesson-view"
import { getAudio, getAvailableLessons, getGrammarTopics, getLesson, getWords } from "@/lib/content/load"

type Props = { params: Promise<{ id: string }> }

export const dynamicParams = false
export const generateStaticParams = () => getAvailableLessons().map(({ id }) => ({ id }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  return { title: getAvailableLessons().find((l) => l.id === id)?.title }
}

export default async function Page({ params }: Props) {
  const { id } = await params
  const lessons = getAvailableLessons()
  const index = lessons.findIndex((l) => l.id === id)
  const meta = lessons[index]
  const lesson = getLesson(id)
  const all = getGrammarTopics()
  const topics = meta.grammar.flatMap((g) => all.find((x) => x.id === g) ?? [])
  const words = getWords(id)
  const tables = Object.fromEntries(
    lesson.bites.flatMap((b) => b.steps).flatMap((s) =>
      s.type === "table" ? [[`${s.topic}/${s.section}`, all.find((x) => x.id === s.topic)!.sections[s.section].table!]] : []
    )
  )
  return (
    <LessonView
      meta={meta}
      lesson={lesson}
      words={words}
      topics={topics.map(({ id, title }) => ({ id, title }))}
      tables={tables}
      // The recordings of the grammar pages are stored along for offline use.
      audio={getAudio([lesson, topics, words.map((w) => w.is)])}
      nextLessonId={lessons[index + 1]?.id}
    />
  )
}
