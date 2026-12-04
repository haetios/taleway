/**
 * Vue de page du lecteur (`readerView` de `@/story/reader-view`, fonction pure partagée par `POST /api/read/{slug}` et par le
 * test du studio — demande PO « mode debug du lecteur … et « Tester » / « Tester d'ici » du studio, brouillon compris » ;
 * forme `ReaderPage` du contrat docs/API.yml). Le serveur la construit sans changer sa réponse (tests/integration/read.test.ts) ;
 * le studio l'appelle dans le navigateur, avec `{ debug: true }` pour voir aussi les choix masqués.
 */

import { describe, expect, it } from "vitest"
import type { ReadingState } from "@/story/engine"
import type { StoryGraph } from "@/story/format"
import { readerView } from "@/story/reader-view"
import {
  choiceEdge,
  endNode,
  graphOf,
  imageBlock,
  nextEdge,
  pageNode,
  soundBlock,
  startNode,
  stopAmbienceBlock,
  textBlock,
  variable,
  type Json,
} from "../helpers/story-graph"

const asGraph = (graph: Json) => graph as unknown as StoryGraph

/** Fige récursivement : toute mutation sur les entrées lève une erreur (modules ESM = mode strict). */
function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(deepFreeze)
  }
  return value
}

type MediaFile = { kind: "image" | "sound"; url: string }
const mediaOf = (files: Record<string, MediaFile> = {}) => (id: string) => files[id]
const noMedia = mediaOf()

const state = (nodeId: string, variables: Record<string, number | boolean | string> = {}): ReadingState => ({ nodeId, variables, taken: [] })

const VARIABLES = [
  variable("v_courage", "courage", "number", 0, true),
  variable("v_lanterne", "lanterne", "boolean", false, false), // cachée
  variable("v_cle", "clé", "boolean", false, true),
  variable("v_nom", "nom", "text", "Mara", true),
]

describe("readerView — forme ReaderPage", () => {
  const graph = asGraph(
    graphOf(
      [
        startNode(),
        pageNode("p1", { title: "Le phare", showTitle: true, blocks: [textBlock("t1", "Tu arrives, {{nom}}.")] }),
        pageNode("p2", { title: "Repère de l'auteur", showTitle: false }),
        endNode("e1", { title: "La lumière", kind: "victory", blocks: [textBlock("t2", "Bravo.")] }),
        endNode("e2", { title: "Le repos", kind: "neutral", blocks: [] }),
      ],
      [
        nextEdge("n1", "start", "p1"),
        choiceEdge("c_b", "p1", "e1", { label: "Monter", order: 1 }),
        choiceEdge("c_a", "p1", "p2", { label: "Entrer", order: 0 }),
        choiceEdge("c_lock", "p1", "e2", {
          label: "Forcer la porte",
          order: 2,
          conditions: [[{ var: "v_courage", op: ">=", value: 5 }]],
          whenUnmet: "locked",
        }),
      ],
      VARIABLES,
    ),
  )

  it("page : titre seulement si `showTitle`, kind null, blocs rendus, choix triés (id, label, statut, raison), jeton d'état null", () => {
    expect(readerView(graph, state("p1", { v_courage: 0, v_nom: "Iris" }), noMedia)).toEqual({
      node: { id: "p1", type: "page", title: "Le phare", kind: null, blocks: [{ type: "text", text: "Tu arrives, Iris." }] },
      choices: [
        { id: "c_a", label: "Entrer", status: "available", reason: null },
        { id: "c_b", label: "Monter", status: "available", reason: null },
        { id: "c_lock", label: "Forcer la porte", status: "locked", reason: "courage ≥ 5" },
      ],
      variables: [
        { name: "courage", value: "0" },
        { name: "clé", value: "non" },
        { name: "nom", value: "Iris" },
      ],
      state: null,
    })
  })

  it("page dont le titre n'est pas affiché : `title` null", () => {
    expect(readerView(graph, state("p2"), noMedia).node.title).toBeNull()
  })

  it("fin : titre toujours, `kind` de la fin, aucun choix", () => {
    const view = readerView(graph, state("e1"), noMedia)
    expect(view.node).toMatchObject({ id: "e1", type: "end", title: "La lumière", kind: "victory" })
    expect(view.choices).toEqual([])
    expect(readerView(graph, state("e2"), noMedia).node.kind).toBe("neutral")
  })

  it("variables visibles seulement, dans l'ordre du graphe, valeur formatée (« oui » / « non » pour un booléen)", () => {
    const view = readerView(graph, state("p1", { v_courage: 7, v_lanterne: true, v_cle: true, v_nom: "Iris" }), noMedia)
    expect(view.variables).toEqual([
      { name: "courage", value: "7" },
      { name: "clé", value: "oui" },
      { name: "nom", value: "Iris" },
    ])
  })

  it("ne contient ni graphe, ni autre nœud, ni variable cachée, ni condition brute", () => {
    const json = JSON.stringify(readerView(graph, state("p1", { v_lanterne: true }), noMedia))
    expect(json).not.toContain("Bravo.") // texte de la fin, non atteinte
    expect(json).not.toContain("Repère de l'auteur")
    expect(json).not.toContain("lanterne")
    expect(json).not.toContain("v_courage")
  })

  it("ne modifie ni le graphe ni l'état reçus", () => {
    const frozenGraph = deepFreeze(structuredClone(graph))
    const frozenState = deepFreeze(state("p1", { v_courage: 1 }))
    expect(() => readerView(frozenGraph, frozenState, noMedia, { debug: true })).not.toThrow()
  })
})

describe("readerView — texte calculé", () => {
  const graph = asGraph(
    graphOf(
      [
        startNode(),
        pageNode("p1", {
          blocks: [textBlock("t1", "{{si lanterne}}La lanterne brille.{{sinon}}Il fait sombre.{{fin}} Courage : {{courage}}, clé : {{clé}}.")],
        }),
      ],
      [nextEdge("n1", "start", "p1")],
      VARIABLES,
    ),
  )

  it("`{{nom}}` et `{{si}}` sont résolus avec les variables de l'état ; seule la branche choisie est renvoyée", () => {
    const dark = readerView(graph, state("p1", { v_courage: 3, v_lanterne: false, v_cle: true }), noMedia)
    expect(dark.node.blocks).toEqual([{ type: "text", text: "Il fait sombre. Courage : 3, clé : oui." }])
    const lit = readerView(graph, state("p1", { v_courage: 3, v_lanterne: true, v_cle: false }), noMedia)
    expect(lit.node.blocks).toEqual([{ type: "text", text: "La lanterne brille. Courage : 3, clé : non." }])
  })
})

describe("readerView — médias", () => {
  const graph = asGraph(
    graphOf(
      [
        startNode(),
        pageNode("p1", {
          blocks: [
            textBlock("t1", "Avant."),
            imageBlock("i_ok", "m_img", "Un phare sous la pluie"),
            imageBlock("i_absent", "m_disparu", "Image supprimée"),
            imageBlock("i_mauvais_type", "m_son", "Image qui pointe vers un son"),
            soundBlock("s_ok", "m_son", "ambience", true),
            soundBlock("s_effet", "m_son", "effect", false),
            soundBlock("s_mauvais_type", "m_img", "effect", false),
            stopAmbienceBlock("stop"),
            textBlock("t2", "Après."),
          ],
        }),
      ],
      [nextEdge("n1", "start", "p1")],
    ),
  )
  const files = mediaOf({
    m_img: { kind: "image", url: "https://cdn.test/phare.png" },
    m_son: { kind: "sound", url: "https://cdn.test/vague.mp3" },
  })

  it("image / son : URL du média, texte alternatif, mode et boucle ; « Arrêter l'ambiance » gardé ; ordre des blocs conservé", () => {
    expect(readerView(graph, state("p1"), files).node.blocks).toEqual([
      { type: "text", text: "Avant." },
      { type: "image", url: "https://cdn.test/phare.png", alt: "Un phare sous la pluie" },
      { type: "sound", url: "https://cdn.test/vague.mp3", mode: "ambience", loop: true },
      { type: "sound", url: "https://cdn.test/vague.mp3", mode: "effect", loop: false },
      { type: "stop-ambience" },
      { type: "text", text: "Après." },
    ])
  })

  it("bloc dont le média est absent, ou d'un autre type (image → son, son → image) : retiré", () => {
    expect(readerView(graph, state("p1"), files).node.blocks).toHaveLength(6) // 9 blocs − 3 retirés
    // Sans aucun média : seuls le texte et « Arrêter l'ambiance » restent
    expect(readerView(graph, state("p1"), noMedia).node.blocks.map((block) => block.type)).toEqual(["text", "stop-ambience", "text"])
  })
})

describe("readerView — option { debug } (test du studio)", () => {
  const graph = asGraph(
    graphOf(
      [startNode(), pageNode("p1"), pageNode("p2")],
      [
        nextEdge("n1", "start", "p1"),
        choiceEdge("c_libre", "p1", "p2", { label: "Entrer", order: 0 }),
        choiceEdge("c_secret", "p1", "p2", {
          label: "Passage secret",
          order: 1,
          conditions: [[{ var: "v_courage", op: ">=", value: 5 }]],
          whenUnmet: "hidden",
        }),
      ],
      VARIABLES,
    ),
  )

  it("par défaut (ou `debug: false`) : le choix masqué est absent", () => {
    for (const view of [readerView(graph, state("p1"), noMedia), readerView(graph, state("p1"), noMedia, { debug: false })]) {
      expect(view.choices.map((choice) => choice.id)).toEqual(["c_libre"])
    }
  })

  it("`debug: true` : le choix masqué est rendu avec `status: 'hidden'` et sa condition lisible", () => {
    expect(readerView(graph, state("p1", { v_courage: 0 }), noMedia, { debug: true }).choices).toEqual([
      { id: "c_libre", label: "Entrer", status: "available", reason: null },
      { id: "c_secret", label: "Passage secret", status: "hidden", reason: "courage ≥ 5" },
    ])
  })

  it("`debug: true` : un choix masqué dont la condition est remplie est un choix disponible", () => {
    const secret = readerView(graph, state("p1", { v_courage: 5 }), noMedia, { debug: true }).choices.find((choice) => choice.id === "c_secret")
    expect(secret).toEqual({ id: "c_secret", label: "Passage secret", status: "available", reason: null })
  })
})
