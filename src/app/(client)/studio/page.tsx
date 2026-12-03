import type { Metadata } from "next"
import { ComingSoon } from "@/components/layout/ComingSoon"

export const metadata: Metadata = { title: "Studio — Taleway" }

/** Studio (liste de mes histoires) : à construire — page « Bientôt » en attendant. */
export default function StudioPage() {
    return <ComingSoon title="Studio" description="Le studio d'écriture arrive bientôt : tu pourras y créer tes romans interactifs." />
}
