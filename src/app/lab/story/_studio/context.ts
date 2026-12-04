'use client'

import { createContext, useContext } from "react"
import type { Variable } from "../_lib/format"

/** LAB — données dérivées partagées par les nœuds et arêtes personnalisés du canvas. */
export type StudioContextValue = {
    /** Numéro affiché par nœud (« Page 3 ») */
    numbers: Record<string, number>
    /** Nombre de sorties (choix ou routes) par nœud */
    outCounts: Record<string, number>
    /** Nœuds en alerte (page sans issue, inaccessible…) */
    warnings: Set<string>
    variables: Variable[]
    selectEdge: (id: string) => void
}

export const StudioContext = createContext<StudioContextValue>({
    numbers: {},
    outCounts: {},
    warnings: new Set(),
    variables: [],
    selectEdge: () => { },
})

export function useStudio(): StudioContextValue {
    return useContext(StudioContext)
}
