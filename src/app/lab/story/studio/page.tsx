import type { Metadata } from "next"
import { Suspense } from "react"
import { StudioLab } from "../_studio/StudioLab"

export const metadata: Metadata = { title: "Lab — Studio" }

/** LAB — studio (graphe + panneau latéral) sur l'histoire de démonstration. */
export default function StudioLabPage() {
    return (
        <Suspense>
            <StudioLab />
        </Suspense>
    )
}
