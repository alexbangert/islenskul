"use client"

import { usePathname } from "next/navigation"
import { BookOpenIcon, ChartNoAxesColumnIcon, HouseIcon, RotateCcwIcon, SettingsIcon } from "lucide-react"
import { t } from "@/lib/strings"
import { LinkButton } from "./link-button"

const ITEMS = [
  { href: "/", label: t.nav.home, icon: HouseIcon },
  { href: "/grammar", label: t.nav.grammar, icon: BookOpenIcon },
  { href: "/review", label: t.nav.review, icon: RotateCcwIcon },
  { href: "/progress", label: t.nav.progress, icon: ChartNoAxesColumnIcon },
  { href: "/settings", label: t.nav.settings, icon: SettingsIcon },
]

export function SiteNav() {
  const path = usePathname()
  return (
    <nav aria-label="Hauptnavigation" className="flex gap-1">
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? path === "/" || path.startsWith("/lessons") : path.startsWith(href)
        return (
          <LinkButton
            key={href}
            href={href}
            variant={active ? "secondary" : "ghost"}
            aria-current={active ? "page" : undefined}
          >
            <Icon />
            <span className="sr-only md:not-sr-only">{label}</span>
          </LinkButton>
        )
      })}
    </nav>
  )
}
