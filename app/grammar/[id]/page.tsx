import type { Metadata } from "next"
import { AudioProvider } from "@/components/audio"
import { GrammarTopicView } from "@/components/grammar/grammar-topic-view"
import { getAudio, getGrammarTopics } from "@/lib/content/load"

type Props = { params: Promise<{ id: string }> }

export const dynamicParams = false
export const generateStaticParams = () => getGrammarTopics().map(({ id }) => ({ id }))

const find = async (params: Props["params"]) => {
  const { id } = await params
  return getGrammarTopics().find((x) => x.id === id)!
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await find(params)).title }
}

export default async function Page({ params }: Props) {
  const topic = await find(params)
  return (
    <AudioProvider audio={getAudio(topic)}>
      <GrammarTopicView topic={topic} level="h1" />
    </AudioProvider>
  )
}
