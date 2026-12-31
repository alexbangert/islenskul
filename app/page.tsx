import { HomeView } from "@/components/app/home-view"
import { getStages } from "@/lib/content/load"

export default function Page() {
  const stages = getStages().map(({ id, number, title, goal, units }) => ({
    id, number, title, goal,
    units: units.map((u) => ({ id: u.id, title: u.title })),
  }))
  return <HomeView stages={stages} />
}
