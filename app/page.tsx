import { HomeView } from "@/components/app/home-view"
import { getAvailableWords, getChapters } from "@/lib/content/load"

export default function Page() {
  return <HomeView chapters={getChapters()} words={getAvailableWords()} />
}
