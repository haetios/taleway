import { notFound } from "next/navigation"
import Showcase from "../_components/Showcase"
import { loadLabIcons } from "../_lib/icons"
import { THEMES } from "../_lib/themes"

// Pages temporaires : navigation bloquante acceptée (pas de Suspense nécessaire).
export const instant = false

export function generateStaticParams() {
    return THEMES.map((t) => ({ style: t.slug }))
}

export async function generateMetadata({ params }: PageProps<"/lab/[style]">) {
    const { style } = await params
    const theme = THEMES.find((t) => t.slug === style)
    return { title: theme ? `Lab — ${theme.name}` : "Lab" }
}

export default async function LabStylePage({ params }: PageProps<"/lab/[style]">) {
    const { style } = await params
    const index = THEMES.findIndex((t) => t.slug === style)
    if (index === -1) notFound()

    const theme = THEMES[index]
    const prev = THEMES[(index - 1 + THEMES.length) % THEMES.length]
    const next = THEMES[(index + 1) % THEMES.length]

    return (
        <Showcase
            theme={theme}
            icons={loadLabIcons()}
            index={index}
            total={THEMES.length}
            prev={{ slug: prev.slug, name: prev.name }}
            next={{ slug: next.slug, name: next.name }}
        />
    )
}
