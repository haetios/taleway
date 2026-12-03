import type { Metadata } from "next"
import { ComingSoon } from "@/components/layout/ComingSoon"

export const metadata: Metadata = { title: "Bibliothèque — Taleway" }

/** Bibliothèque du lecteur : à construire — page « Bientôt » en attendant. */
export default function LibraryPage() {
    return <ComingSoon title="Bibliothèque" description="Ta bibliothèque arrive bientôt : tu y retrouveras les histoires que tu lis." />
}
