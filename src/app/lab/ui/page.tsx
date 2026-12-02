import type { Metadata } from "next"
import UiShowcase from "./UiShowcase"

export const metadata: Metadata = { title: "Lab — composants UI" }

/** Vitrine des composants réels de src/components/ui (contrôle visuel, non indexée). */
export default function UiPage() {
    return <UiShowcase />
}
