'use client'

import { createContext, useContext, type MouseEvent } from "react"
import type { DiagnosticCode } from "@/story/diagnostics"
import type { Variable } from "@/story/format"

/** Élément du canevas visé par un double-clic ou un clic droit. */
export type CanvasTarget = { kind: 'node' | 'edge', id: string }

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
    /** Double-clic (ADR 0028) : sélectionne l'élément, ouvre le panneau et met le focus sur son premier champ */
    openInPanel: (target: CanvasTarget) => void
    /** Clic droit (ADR 0028) : menu contextuel de l'élément, au point du clic */
    openMenu: (event: MouseEvent, target: CanvasTarget) => void
}

export const CanvasContext = createContext<CanvasContextValue>({
    numbers: {},
    outCounts: {},
    warnings: new Map(),
    variables: [],
    selectEdge: () => { },
    openInPanel: () => { },
    openMenu: () => { },
})

export function useCanvas(): CanvasContextValue {
    return useContext(CanvasContext)
}
