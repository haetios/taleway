import type { Metadata } from "next"
import { ComingSoon } from "@/components/layout/ComingSoon"

export const metadata: Metadata = { title: "Lecteur — Taleway" }

/** Lecteur d'une histoire (/read/{slug}, lien des cartes) : à construire — page « Bientôt » en attendant. */
export default function ReaderPage() {
    return <ComingSoon title="Lecteur" description="La lecture des histoires arrive bientôt." />
}
