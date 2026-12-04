/**
 * Graphe d'histoire — format v1 (spécification : docs/STORY-GRAPH.md).
 *
 * Forme xyflow (`nodes` / `edges` avec `type`, `position`, `data`) : le studio le charge et le sauvegarde
 * sans traduction. Toute la logique (conditions, effets) vit dans les arêtes ; les variables sont
 * référencées par id. Titre, résumé et couverture n'y sont pas : ce sont des colonnes de `stories`.
 *
 * Module pur (ni React, ni base) : partagé par l'API, le studio, le lecteur et l'import Twine.
 */

// ----------------------------------------------------------------- Variables, conditions, effets

export type VariableType = 'number' | 'boolean' | 'text'
export type VariableValue = number | boolean | string

export type Variable = {
    id: string
    /** Nom utilisé dans le texte : `{{courage}}` (accolades doublées : une accolade simple reste du texte) */
    name: string
    type: VariableType
    initial: VariableValue
    /** Affichée au lecteur */
    visible: boolean
}

/** `==` / `!=` pour tous les types ; les comparaisons d'ordre pour les nombres seulement. */
export type ComparisonOp = '==' | '!=' | '>=' | '<=' | '>' | '<'
export type Comparison = { var: string, op: ComparisonOp, value: VariableValue }
/** OU de groupes ET : `[[a, b], [c]]` = (a ET b) OU c. Vide = toujours vrai. */
export type Conditions = Comparison[][]

/** `=` pour tous les types ; `+=` / `-=` pour les nombres seulement. */
export type EffectOp = '=' | '+=' | '-='
export type Effect = { var: string, op: EffectOp, value: VariableValue }

export const COMPARISON_OPS = ['==', '!=', '>=', '<=', '>', '<'] as const satisfies readonly ComparisonOp[]
export const EFFECT_OPS = ['=', '+=', '-='] as const satisfies readonly EffectOp[]
/** Opérateurs réservés aux variables de type `number`. */
export const NUMERIC_COMPARISON_OPS: readonly ComparisonOp[] = ['>=', '<=', '>', '<']
export const NUMERIC_EFFECT_OPS: readonly EffectOp[] = ['+=', '-=']

// ----------------------------------------------------------------- Nœuds

export type Position = { x: number, y: number }

/** Son : `effect` = joue sur la page ; `ambience` = continue sur les pages suivantes (ADR 0039). */
export type SoundMode = 'effect' | 'ambience'

/**
 * Bloc de contenu. Image et son citent un média de la médiathèque de l'histoire par son id (`media`),
 * jamais une URL (ADR 0039) ; `stop-ambience` coupe l'ambiance en cours.
 */
export type Block =
    | { id: string, type: 'text', text: string }
    | { id: string, type: 'image', media: string, alt: string }
    | { id: string, type: 'sound', media: string, mode: SoundMode, loop: boolean }
    | { id: string, type: 'stop-ambience' }

export type EndKind = 'victory' | 'defeat' | 'neutral' | 'secret'

export type StartNode = { id: string, type: 'start', position: Position, data: Record<string, never> }
export type PageNode = {
    id: string
    type: 'page'
    position: Position
    data: {
        /** Repère de l'auteur dans le studio */
        title: string
        /** Titre affiché au lecteur (ex. début de chapitre) ; sinon seulement visible dans le studio */
        showTitle: boolean
        blocks: Block[]
    }
}
export type EndNode = { id: string, type: 'end', position: Position, data: { title: string, kind: EndKind, blocks: Block[] } }
/** Aiguillage : invisible au lecteur, suit la première sortie dont la condition est vraie. */
export type RouterNode = { id: string, type: 'router', position: Position, data: { title: string } }
/** Post-it de l'auteur, jamais relié. */
export type NoteNode = { id: string, type: 'note', position: Position, data: { text: string } }

export type StoryNode = StartNode | PageNode | EndNode | RouterNode | NoteNode
export type StoryNodeType = StoryNode['type']

// ----------------------------------------------------------------- Arêtes

/** Début → premier nœud (sans libellé, une seule par graphe). */
export type NextEdge = { id: string, type: 'next', source: string, target: string }

/** Choix proposé au lecteur sur une page. */
export type ChoiceEdge = {
    id: string
    type: 'choice'
    source: string
    target: string
    data: {
        label: string
        /** Ordre d'affichage dans la page */
        order: number
        conditions: Conditions
        /** Condition non remplie : choix masqué, ou visible mais verrouillé */
        whenUnmet: 'hidden' | 'locked'
        /** Disparaît une fois pris */
        once: boolean
        effects: Effect[]
    }
}

/** Sortie d'un aiguillage, évaluée par `order` croissant ; `default` = « sinon » (sans condition). */
export type RouteEdge = {
    id: string
    type: 'route'
    source: string
    target: string
    data: { order: number, conditions: Conditions, default: boolean }
}

export type StoryEdge = NextEdge | ChoiceEdge | RouteEdge
export type StoryEdgeType = StoryEdge['type']

/**
 * Types de nœuds autorisés aux deux bouts de chaque type d'arête (règle d'intégrité 4).
 * Rien ne cible le Début ; rien ne part d'une fin ; une note n'est jamais reliée.
 */
export const EDGE_ENDPOINTS: Record<StoryEdgeType, { source: StoryNodeType, targets: readonly StoryNodeType[] }> = {
    next: { source: 'start', targets: ['page', 'end', 'router'] },
    choice: { source: 'page', targets: ['page', 'end', 'router'] },
    route: { source: 'router', targets: ['page', 'end', 'router'] },
}

// ----------------------------------------------------------------- Graphe

export type StoryGraph = {
    version: 1
    variables: Variable[]
    nodes: StoryNode[]
    edges: StoryEdge[]
    /** Réservé : panneau compagnon (construit en dernier) */
    companion: null
}

/** Limites anti-abus (taille d'un graphe stocké). */
export const GRAPH_LIMITS = {
    nodes: 2000,
    edges: 6000,
    variables: 200,
    blocksPerNode: 100,
    effectsPerChoice: 50,
    conditionGroups: 20,
    comparisonsPerGroup: 20,
    idLength: 64,
    variableNameLength: 40,
    textValueLength: 500,
    titleLength: 120,
    labelLength: 200,
    blockTextLength: 20_000,
    imageAltLength: 500,
    noteLength: 5000,
} as const

// ----------------------------------------------------------------- Libellés (studio, lecteur)

export const NODE_TYPE_LABELS: Record<StoryNodeType, string> = {
    start: 'Début',
    page: 'Page',
    end: 'Fin',
    router: 'Aiguillage',
    note: 'Note',
}

export const END_KIND_LABELS: Record<EndKind, string> = {
    victory: 'Victoire',
    defeat: 'Défaite',
    neutral: 'Neutre',
    secret: 'Secrète',
}
