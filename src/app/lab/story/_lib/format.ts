/**
 * LAB — format du graphe d'histoire (validé par le PO le 2026-12-03, « format A »).
 * Prototype : la version de production vivra dans `src/story/` (schéma zod + tests) après validation du lab.
 *
 * Le graphe garde la forme xyflow (`nodes` / `edges` avec `type`, `position`, `data`) : le studio le charge
 * et le sauvegarde tel quel. Toute la logique vit dans les arêtes ; les variables sont référencées par id.
 */

export type VariableType = 'number' | 'boolean' | 'text'
export type VariableValue = number | boolean | string

export type Variable = {
    id: string
    /** Nom affiché et utilisé dans le texte : `{{courage}}` (accolades doublées : une accolade simple reste du texte) */
    name: string
    type: VariableType
    initial: VariableValue
    /** Affichée au lecteur (badges de la barre du lecteur) */
    visible: boolean
}

export type ComparisonOp = '==' | '!=' | '>=' | '<=' | '>' | '<'
export type Comparison = { var: string, op: ComparisonOp, value: VariableValue }
/** OU de groupes ET : `[[a, b], [c]]` = (a ET b) OU c. Vide = toujours vrai. */
export type Conditions = Comparison[][]

export type EffectOp = '=' | '+=' | '-='
export type Effect = { var: string, op: EffectOp, value: VariableValue }

// ----------------------------------------------------------------- Nœuds

export type Block =
    | { id: string, type: 'text', text: string }
    | { id: string, type: 'image', src: string, alt: string }

export type EndKind = 'victory' | 'defeat' | 'neutral' | 'secret'

type Position = { x: number, y: number }

export type StartNode = { id: string, type: 'start', position: Position, data: Record<string, never> }
export type PageNode = {
    id: string
    type: 'page'
    position: Position
    data: {
        /** Repère de l'auteur dans le studio */
        title: string
        /** Titre affiché au lecteur (décision PO 2026-12-03 : pas sur toutes les pages, ex. un début de chapitre) */
        showTitle: boolean
        blocks: Block[]
    }
}
export type EndNode = { id: string, type: 'end', position: Position, data: { title: string, kind: EndKind, blocks: Block[] } }
export type NoteNode = { id: string, type: 'note', position: Position, data: { text: string } }
export type RouterNode = { id: string, type: 'router', position: Position, data: { title: string } }

export type StoryNode = StartNode | PageNode | EndNode | NoteNode | RouterNode
export type StoryNodeType = StoryNode['type']

// ----------------------------------------------------------------- Arêtes

/** Début → première page (sans libellé) */
export type NextEdge = { id: string, type: 'next', source: string, target: string }

export type ChoiceEdge = {
    id: string
    type: 'choice'
    source: string
    target: string
    data: {
        label: string
        /** Ordre d'affichage dans la page (réglé dans le panneau Page) */
        order: number
        conditions: Conditions
        /** Condition non remplie : choix masqué, ou visible mais verrouillé */
        whenUnmet: 'hidden' | 'locked'
        /** Disparaît une fois pris */
        once: boolean
        effects: Effect[]
    }
}

/** Sortie d'un aiguillage, évaluée dans l'ordre ; `default` = « sinon » (toujours en dernier) */
export type RouteEdge = {
    id: string
    type: 'route'
    source: string
    target: string
    data: { order: number, conditions: Conditions, default: boolean }
}

export type StoryEdge = NextEdge | ChoiceEdge | RouteEdge

export type StoryGraph = {
    version: 1
    title: string
    blurb: string
    variables: Variable[]
    nodes: StoryNode[]
    edges: StoryEdge[]
    /** Réservé : panneau compagnon (construit en dernier) */
    companion: null
}

export const END_KIND_LABELS: Record<EndKind, string> = {
    victory: 'Victoire',
    defeat: 'Défaite',
    neutral: 'Neutre',
    secret: 'Secrète',
}

export const NODE_TYPE_LABELS: Record<StoryNodeType, string> = {
    start: 'Début',
    page: 'Page',
    end: 'Fin',
    note: 'Note',
    router: 'Aiguillage',
}
