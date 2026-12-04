/**
 * Fixtures de graphe d'histoire (format v1, cf. docs/STORY-GRAPH.md) pour vitest ET Playwright.
 * Volontairement indépendantes de `src/` : les tests décrivent le format attendu, ils ne réutilisent
 * pas le code testé. Chaque fonction renvoie un objet NEUF (aucun état partagé entre tests).
 */

export type Json = Record<string, unknown>

const at = (x = 0, y = 0) => ({ x, y })

// --- Nœuds -----------------------------------------------------------------------------------------

export const startNode = (id = "start"): Json => ({ id, type: "start", position: at(), data: {} })

export const pageNode = (id: string, data: Json = {}): Json => ({
  id,
  type: "page",
  position: at(200, 0),
  data: { title: `Page ${id}`, showTitle: false, blocks: [{ id: `${id}-b1`, type: "text", text: "Du texte." }], ...data },
})

export const endNode = (id: string, data: Json = {}): Json => ({
  id,
  type: "end",
  position: at(400, 0),
  data: { title: `Fin ${id}`, kind: "neutral", blocks: [], ...data },
})

export const routerNode = (id: string, data: Json = {}): Json => ({
  id,
  type: "router",
  position: at(200, 100),
  data: { title: `Aiguillage ${id}`, ...data },
})

export const noteNode = (id: string, text = "Penser à relire."): Json => ({
  id,
  type: "note",
  position: at(0, 300),
  data: { text },
})

// --- Arêtes ----------------------------------------------------------------------------------------

export const nextEdge = (id: string, source: string, target: string): Json => ({ id, type: "next", source, target })

export const choiceEdge = (id: string, source: string, target: string, data: Json = {}): Json => ({
  id,
  type: "choice",
  source,
  target,
  data: { label: "Continuer", order: 0, conditions: [], whenUnmet: "hidden", once: false, effects: [], ...data },
})

export const routeEdge = (id: string, source: string, target: string, data: Json = {}): Json => ({
  id,
  type: "route",
  source,
  target,
  data: { order: 0, conditions: [], default: false, ...data },
})

// --- Variables et graphes --------------------------------------------------------------------------

export const variable = (id: string, name: string, type: "number" | "boolean" | "text", initial: unknown, visible = false): Json => ({
  id,
  name,
  type,
  initial,
  visible,
})

/** Assemble un graphe v1 (version 1, companion null) à partir de nœuds, d'arêtes et de variables. */
export function graphOf(nodes: Json[], edges: Json[] = [], variables: Json[] = []): Json {
  return { version: 1, variables, nodes, edges, companion: null }
}

/** Graphe d'une nouvelle histoire : le Début seul (spec « Nouvelle histoire »). */
export const startOnlyGraph = (): Json => graphOf([startNode()])

/** Graphe publiable minimal : Début → page → fin. Aucun diagnostic. */
export const publishableGraph = (): Json =>
  graphOf(
    [startNode(), pageNode("p1"), endNode("e1")],
    [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1")],
  )

/** Autre graphe publiable (pour vérifier qu'un PUT remplace bien le graphe stocké). */
export const otherPublishableGraph = (): Json =>
  graphOf(
    [startNode(), pageNode("intro"), pageNode("suite"), endNode("fin")],
    [nextEdge("n1", "start", "intro"), choiceEdge("c1", "intro", "suite"), choiceEdge("c2", "suite", "fin")],
  )

/** Graphe bien formé mais incomplet : la page n'a aucune sortie (diagnostic `page-without-exit`). */
export const incompleteGraph = (): Json =>
  graphOf([startNode(), pageNode("p1")], [nextEdge("n1", "start", "p1")])


// --- Blocs de médias (ADR 0039 : un bloc cite un média de la médiathèque, jamais une URL) -------------------

export const textBlock = (id: string, text = "Du texte."): Json => ({ id, type: "text", text })

export const imageBlock = (id: string, media: string, alt = "Un phare sous la pluie"): Json => ({ id, type: "image", media, alt })

export const soundBlock = (id: string, media: string, mode: "effect" | "ambience" = "effect", loop = false): Json => ({
  id,
  type: "sound",
  media,
  mode,
  loop,
})

export const stopAmbienceBlock = (id: string): Json => ({ id, type: "stop-ambience" })

/**
 * Début → page « p1 » → fin « e1 » (publiable si les blocs le sont), avec les blocs donnés sur la page
 * (et, en option, sur la fin) : graphe de fixture pour les blocs de médias.
 */
export const graphWithBlocks = (pageBlocks: Json[], endBlocks: Json[] = []): Json =>
  graphOf(
    [startNode(), pageNode("p1", { blocks: pageBlocks }), endNode("e1", { blocks: endBlocks })],
    [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1")],
  )


// --- Graphe de lecture (lecteur /read/{slug}) --------------------------------------------------------------------

/**
 * Histoire publiable pour tester le lecteur (ids stables, textes distincts pour détecter une fuite) :
 *
 *   Début → p1 « Le phare » (titre affiché) ── « Entrer » (courage +1) ──────────┐
 *                │  ── « Prendre la lanterne » (unique, lanterne = oui, courage +1) ─┤→ aiguillage r1
 *                │  ── « Forcer la porte » (courage ≥ 5, VERROUILLÉ)                   │    lanterne → `lumiere`
 *                │  ── « Passage secret » (courage ≥ 5, MASQUÉ) → fin e1              │    sinon    → `ombre`
 *   lumiere / ombre (titre non affiché) : « Monter » → fin e1 (victoire) · « Redescendre » → p1
 *
 * Variables : courage (nombre, visible), lanterne (oui-non, CACHÉE), clé (oui-non, visible), nom (texte, visible).
 */
export const READER = {
  vars: { courage: "v_courage", lanterne: "v_lanterne", cle: "v_cle", nom: "v_nom" },
  texts: {
    p1Dark: "Tu arrives, Mara. Il fait sombre.",
    p1Lit: "Tu arrives, Mara. La lanterne brille.",
    lumiere: "La salle est claire.",
    ombre: "La salle est sombre.",
    end: "Bravo, tu as atteint le sommet.",
  },
} as const

export const readerGraph = (): Json =>
  graphOf(
    [
      startNode(),
      pageNode("p1", {
        title: "Le phare",
        showTitle: true,
        blocks: [textBlock("p1-b1", "Tu arrives, {{nom}}. {{si lanterne}}La lanterne brille.{{sinon}}Il fait sombre.{{fin}}")],
      }),
      routerNode("r1"),
      pageNode("lumiere", { title: "Salle claire", showTitle: false, blocks: [textBlock("l-b1", READER.texts.lumiere)] }),
      pageNode("ombre", { title: "Salle sombre", showTitle: false, blocks: [textBlock("o-b1", READER.texts.ombre)] }),
      endNode("e1", { title: "La lumière", kind: "victory", blocks: [textBlock("e-b1", READER.texts.end)] }),
    ],
    [
      nextEdge("n1", "start", "p1"),
      choiceEdge("c_entrer", "p1", "r1", { label: "Entrer", order: 0, effects: [{ var: "v_courage", op: "+=", value: 1 }] }),
      choiceEdge("c_lanterne", "p1", "r1", {
        label: "Prendre la lanterne",
        order: 1,
        once: true,
        effects: [{ var: "v_lanterne", op: "=", value: true }, { var: "v_courage", op: "+=", value: 1 }],
      }),
      choiceEdge("c_force", "p1", "r1", {
        label: "Forcer la porte",
        order: 2,
        conditions: [[{ var: "v_courage", op: ">=", value: 5 }]],
        whenUnmet: "locked",
      }),
      choiceEdge("c_secret", "p1", "e1", {
        label: "Passage secret",
        order: 3,
        conditions: [[{ var: "v_courage", op: ">=", value: 5 }]],
        whenUnmet: "hidden",
      }),
      routeEdge("r_lumiere", "r1", "lumiere", { order: 0, conditions: [[{ var: "v_lanterne", op: "==", value: true }]] }),
      routeEdge("r_ombre", "r1", "ombre", { order: 1, default: true }),
      choiceEdge("c_monter_l", "lumiere", "e1", { label: "Monter", order: 0 }),
      choiceEdge("c_redescendre_l", "lumiere", "p1", { label: "Redescendre", order: 1 }),
      choiceEdge("c_monter_o", "ombre", "e1", { label: "Monter", order: 0 }),
      choiceEdge("c_redescendre_o", "ombre", "p1", { label: "Redescendre", order: 1 }),
    ],
    [
      variable("v_courage", "courage", "number", 0, true),
      variable("v_lanterne", "lanterne", "boolean", false, false),
      variable("v_cle", "clé", "boolean", false, true),
      variable("v_nom", "nom", "text", "Mara", true),
    ],
  )
