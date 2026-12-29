import { t } from "@/lib/strings"

export default function Page() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold">{t.offline.title}</h1>
      <p className="text-muted-foreground">{t.offline.text}</p>
    </div>
  )
}
