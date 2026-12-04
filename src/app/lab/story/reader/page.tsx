import type { Metadata } from "next"
import { Suspense } from "react"
import { ReaderLab } from "../_reader/ReaderLab"

export const metadata: Metadata = { title: "Lab — Lecteur" }

/** LAB — lecteur (compagnon en maquette, mode debug) sur l'histoire de démonstration ou le graphe du studio. */
export default function ReaderLabPage() {
    return (
        <Suspense>
            <ReaderLab />
        </Suspense>
    )
}
