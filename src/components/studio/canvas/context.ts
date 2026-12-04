'use client'

import { createContext, useContext } from "react"
import type { DiagnosticCode } from "@/story/diagnostics"
import type { Variable } from "@/story/format"

/** Données dérivées du graphe, partagées par les nœuds et liens personnalisés du canevas. */
export type CanvasContextValue = {
    /** Numéro affiché par nœud (« Page #3 »), par type */
    numbers: Record<string, number>
    /** Nombre de sorties (choix ou sorties d'aiguillage) par nœud */
    outCounts: Record<string, number>
    /** Alertes (diagnostics du moteur) par nœud */
    warnings: Map<string, DiagnosticCode[]>
    variables: Variable[]
    selectEdge: (id: string) => void
}

export const CanvasContext = createContext<CanvasContextValue>({
    numbers: {},
    outCounts: {},
    warnings: new Map(),
    variables: [],
    selectEdge: () => { },
})

export function useCanvas(): CanvasContextValue {
    return useContext(CanvasContext)
}
