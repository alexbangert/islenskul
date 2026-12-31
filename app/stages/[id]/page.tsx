import type { Metadata } from "next"
import { StageView } from "@/components/stage/stage-view"
import { getAudio, getDrills, getGrammarTopics, getStages, getWords } from "@/lib/content/load"

type Props = { params: Promise<{ id: string }> }

export const dynamicParams = false
export const generateStaticParams = () => getStages().map(({ id }) => ({ id }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  return { title: getStages().find((s) => s.id === id)?.title }
}

export default async function Page({ params }: Props) {
  const { id } = await params
  const stages = getStages()
  const index = stages.findIndex((s) => s.id === id)
  const stage = stages[index]
  const steps = stage.units.flatMap((u) => u.steps)
  const used = new Set(steps.flatMap((s) => (s.type === "drill" ? s.words.map((w) => `${w}:${s.skill}`) : [])))
  const drills = getDrills().filter((d) => used.has(d.id))
  const all = getGrammarTopics()
  const topics = all.filter((topic) => stage.units.some((u) => u.topic === topic.id))
  const words = getWords().filter((w) => w.stage === id)
  const tables = Object.fromEntries(
    steps.flatMap((s) =>
      s.type === "table" ? [[`${s.topic}/${s.section}`, all.find((x) => x.id === s.topic)!.sections[s.section].table!]] : []
    )
  )
  return (
    <StageView
      stage={stage}
      earlier={stages.slice(0, index).flatMap((s) => s.units.map((u) => u.id))}
      words={words}
      drills={drills}
      topics={topics.map(({ id, title }) => ({ id, title }))}
      tables={tables}
      // The recordings of the grammar pages are stored along for offline use.
      audio={getAudio([stage, drills, topics, words.map((w) => w.is)])}
      nextStageId={stages[index + 1]?.id}
    />
  )
}
