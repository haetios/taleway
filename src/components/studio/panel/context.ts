'use client'

import { createContext, useContext } from "react"
import type { StoryGraph } from "@/story/format"

/**
 * Actions du panneau latéral, fournies par l'éditeur. Toute modification passe par `change(next, key)` :
 * un graphe produit par le moteur (`@/story/edit`) ou par `graph-updates.ts`, mémorisé pour Annuler.
 */
export type PanelActions = {
    graph: StoryGraph
    /** Numéro affiché par nœud (« #3 »), par type */
    numbers: Record<string, number>
    /**
     * Applique un nouveau graphe (`null` = opération refusée, rien ne change). `key` : frappes successives dans
     * un même champ = une seule étape d'annulation. `select` : nouvelle sélection du canevas.
     */
    change: (next: StoryGraph | null, options?: { key?: string, select?: string[] }) => void
    selectNode: (id: string) => void
    selectEdge: (id: string) => void
    /** Lien créé depuis le panneau : son libellé prend le focus une fois */
    focusEdgeId: string | null
    clearFocusEdge: () => void
    /** « Nouvelle page » : outil de placement actif, la page posée sera reliée depuis `sourceId` */
    placePageFrom: (sourceId: string) => void
    /** « Tester d'ici » (ADR 0042) : ouvre le test sur ce nœud (Début = depuis le début) */
    testFrom: (nodeId: string) => void
    /** Noms de variables en cours de saisie mais invalides (le graphe garde le dernier nom valide) */
    nameDrafts: Record<string, string>
    setNameDraft: (variableId: string, draft: string | null) => void
}

export const PanelContext = createContext<PanelActions | null>(null)

export function usePanel(): PanelActions {
    const value = useContext(PanelContext)
    if (!value) throw new Error('usePanel() hors du panneau du studio')
    return value
}
