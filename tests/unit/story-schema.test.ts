/**
 * storyGraphSchema (docs/STORY-GRAPH.md) : forme, limites et règles d'intégrité 1 à 6.
 * Un graphe enregistré est toujours bien formé ; il peut être incomplet (brouillon).
 */

import { describe, expect, it } from "vitest"
import { storyGraphSchema } from "@/story/schema"
import {
  choiceEdge,
  endNode,
  graphOf,
  nextEdge,
  noteNode,
  pageNode,
  graphWithBlocks,
  imageBlock,
  publishableGraph,
  routeEdge,
  routerNode,
  startNode,
  soundBlock,
  startOnlyGraph,
  stopAmbienceBlock,
  variable,
  type Json,
} from "../helpers/story-graph"

// Limite de la spec (docs/STORY-GRAPH.md, « Limites »)
const MAX_NODES = 2000

const accepts = (graph: unknown) => storyGraphSchema.safeParse(graph).success

/** Graphe Début → p1 → e1 enrichi de variables, pour tester conditions et effets sur un choix. */
const withChoice = (data: Json, variables: Json[]) =>
  graphOf(
    [startNode(), pageNode("p1"), endNode("e1")],
    [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1", data)],
    variables,
  )

describe("storyGraphSchema — graphes valides", () => {
  it("accepte le graphe minimal (Début seul)", () => {
    expect(accepts(startOnlyGraph())).toBe(true)
  })

  it("accepte un graphe riche : variables, conditions, effets, aiguillage, note, boucle sur soi-même", () => {
    const graph = graphOf(
      [startNode(), pageNode("p1"), routerNode("r1"), endNode("e1", { kind: "victory" }), endNode("e2", { kind: "secret" }), noteNode("note1")],
      [
        nextEdge("n1", "start", "p1"),
        choiceEdge("c1", "p1", "r1", {
          conditions: [[{ var: "v1", op: ">=", value: 3 }, { var: "v2", op: "==", value: true }], [{ var: "v3", op: "!=", value: "x" }]],
          effects: [{ var: "v1", op: "-=", value: 3 }, { var: "v2", op: "=", value: false }, { var: "v3", op: "=", value: "Ann" }],
          whenUnmet: "locked",
          once: true,
        }),
        // Une page peut se cibler elle-même ; plusieurs choix peuvent relier les deux mêmes nœuds
        choiceEdge("c2", "p1", "p1", { label: "Fouiller encore", order: 1 }),
        choiceEdge("c3", "p1", "r1", { label: "Autre libellé", order: 2 }),
        routeEdge("r-a", "r1", "e1", { order: 0, conditions: [[{ var: "v1", op: ">", value: 10 }]] }),
        routeEdge("r-b", "r1", "e2", { order: 1, default: true }),
      ],
      [
        variable("v1", "gold", "number", 5, true),
        variable("v2", "met", "boolean", false),
        variable("v3", "name", "text", ""),
      ],
    )
    // Conditions et effets référencent les variables par id (renommer une variable ne casse rien)
    const parsed = storyGraphSchema.safeParse(graph)
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true)
  })

  it("accepte un même id de bloc dans deux nœuds différents (unicité par nœud)", () => {
    const graph = graphOf(
      [startNode(), pageNode("p1", { blocks: [{ id: "b", type: "text", text: "a" }] }), pageNode("p2", { blocks: [{ id: "b", type: "image", media: "m1", alt: "" }] })],
      [nextEdge("n1", "start", "p1")],
    )
    expect(accepts(graph)).toBe(true)
  })

  it("accepte des conditions vides (= toujours vrai)", () => {
    expect(accepts(withChoice({ conditions: [] }, []))).toBe(true)
  })
})

describe("storyGraphSchema — règle 1 : forme et limites", () => {
  it("refuse une version autre que 1", () => {
    expect(accepts({ ...startOnlyGraph(), version: 2 })).toBe(false)
  })

  it("refuse un ancien graphe vide `{}`", () => {
    expect(accepts({})).toBe(false)
  })

  it("refuse un groupe de conditions vide", () => {
    expect(accepts(withChoice({ conditions: [[]] }, []))).toBe(false)
  })

  it("refuse une valeur de texte trop longue (> 500 caractères)", () => {
    const v = variable("v1", "t", "text", "x".repeat(501))
    expect(accepts(graphOf([startNode()], [], [v]))).toBe(false)
  })

  it("refuse un id de nœud hors alphabet", () => {
    expect(accepts(graphOf([startNode(), pageNode("a b")]))).toBe(false)
  })

  it("refuse un nom de variable invalide (commence par un chiffre)", () => {
    expect(accepts(graphOf([startNode()], [], [variable("v1", "1or", "number", 0)]))).toBe(false)
  })

  // Un nom réservé serait pris pour une instruction dans le texte ({{si …}}, {{fin}}…).
  it.each(["si", "sinon", "fin", "et", "ou", "non", "vrai", "faux"])("refuse le nom de variable réservé « %s »", (name) => {
    expect(accepts(graphOf([startNode()], [], [variable("v1", name, "number", 0)]))).toBe(false)
  })

  it("accepte un nom qui contient seulement un mot réservé (finale, si_non)", () => {
    expect(accepts(graphOf([startNode()], [], [variable("v1", "finale", "number", 0), variable("v2", "si_non", "number", 0)]))).toBe(true)
  })

  it(`refuse plus de ${MAX_NODES} nœuds (limite anti-abus)`, () => {
    const notes = Array.from({ length: MAX_NODES }, (_, i) => noteNode(`note${i}`))
    expect(accepts(graphOf([startNode(), ...notes]))).toBe(false)
  })

  it(`accepte exactement ${MAX_NODES} nœuds`, () => {
    const notes = Array.from({ length: MAX_NODES - 1 }, (_, i) => noteNode(`note${i}`))
    expect(accepts(graphOf([startNode(), ...notes]))).toBe(true)
  })
})

describe("storyGraphSchema — règle 2 : exactement un Début", () => {
  it("refuse un graphe sans Début", () => {
    expect(accepts(graphOf([pageNode("p1")]))).toBe(false)
  })

  it("refuse deux Débuts", () => {
    expect(accepts(graphOf([startNode("start"), startNode("start2")]))).toBe(false)
  })
})

describe("storyGraphSchema — règle 3 : unicité des ids et des noms", () => {
  const cases: [string, Json][] = [
    ["deux nœuds de même id", graphOf([startNode(), pageNode("p1"), pageNode("p1")])],
    [
      "deux arêtes de même id",
      graphOf(
        [startNode(), pageNode("p1"), endNode("e1")],
        [nextEdge("x", "start", "p1"), choiceEdge("x", "p1", "e1")],
      ),
    ],
    ["deux variables de même id", graphOf([startNode()], [], [variable("v1", "a", "number", 0), variable("v1", "b", "number", 0)])],
    ["deux variables de même nom", graphOf([startNode()], [], [variable("v1", "a", "number", 0), variable("v2", "a", "boolean", false)])],
    [
      "deux blocs de même id dans un nœud",
      graphOf([startNode(), pageNode("p1", { blocks: [{ id: "b", type: "text", text: "a" }, { id: "b", type: "text", text: "b" }] })]),
    ],
  ]

  it.each(cases)("refuse %s", (_name, graph) => {
    expect(accepts(graph)).toBe(false)
  })
})

describe("storyGraphSchema — règle 4 : arêtes entre nœuds existants et types compatibles", () => {
  const base = (...edges: Json[]) =>
    graphOf([startNode(), pageNode("p1"), endNode("e1"), routerNode("r1"), noteNode("note1")], edges)

  it("accepte Début → page, Début → fin, Début → aiguillage, page → fin, aiguillage → page", () => {
    expect(accepts(base(nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1"), routeEdge("r", "r1", "p1", { default: true })))).toBe(true)
    expect(accepts(base(nextEdge("n1", "start", "e1")))).toBe(true)
    expect(accepts(base(nextEdge("n1", "start", "r1")))).toBe(true)
  })

  const refused: [string, Json][] = [
    ["une arête vers un nœud inexistant", choiceEdge("c1", "p1", "fantome")],
    ["une arête depuis un nœud inexistant", choiceEdge("c1", "fantome", "p1")],
    ["une arête vers le Début", choiceEdge("c1", "p1", "start")],
    ["une arête depuis une fin", choiceEdge("c1", "e1", "p1")],
    ["une arête vers une note", choiceEdge("c1", "p1", "note1")],
    ["une arête depuis une note", choiceEdge("c1", "note1", "p1")],
    ["un choix depuis le Début", choiceEdge("c1", "start", "p1")],
    ["une arête `next` depuis une page", nextEdge("n1", "p1", "e1")],
    ["une route depuis une page", routeEdge("r1x", "p1", "e1")],
    ["un choix depuis un aiguillage", choiceEdge("c1", "r1", "p1")],
  ]

  it.each(refused)("refuse %s", (_name, edge) => {
    expect(accepts(base(edge))).toBe(false)
  })

  it("refuse deux arêtes `next` (une seule par graphe)", () => {
    expect(accepts(base(nextEdge("n1", "start", "p1"), nextEdge("n2", "start", "e1")))).toBe(false)
  })
})

describe("storyGraphSchema — règle 5 : conditions, effets et valeurs initiales typés", () => {
  const num = variable("v1", "gold", "number", 0)
  const bool = variable("v2", "met", "boolean", false)
  const txt = variable("v3", "name", "text", "")

  const cond = (c: Json) => withChoice({ conditions: [[c]] }, [num, bool, txt])
  const eff = (e: Json) => withChoice({ effects: [e] }, [num, bool, txt])

  it("accepte des opérateurs et valeurs cohérents avec le type", () => {
    expect(accepts(cond({ var: "v1", op: "<=", value: 2 }))).toBe(true)
    expect(accepts(cond({ var: "v2", op: "!=", value: true }))).toBe(true)
    expect(accepts(eff({ var: "v1", op: "+=", value: 1 }))).toBe(true)
    expect(accepts(eff({ var: "v3", op: "=", value: "oui" }))).toBe(true)
  })

  const refused: [string, Json][] = [
    ["une condition sur une variable inconnue", cond({ var: "inconnue", op: "==", value: 1 })],
    ["un opérateur numérique sur un booléen", cond({ var: "v2", op: ">=", value: true })],
    ["un opérateur numérique sur un texte", cond({ var: "v3", op: "<", value: "a" })],
    ["une condition dont la valeur n'est pas du type de la variable", cond({ var: "v1", op: "==", value: "trois" })],
    ["un effet sur une variable inconnue", eff({ var: "inconnue", op: "=", value: 1 })],
    ["un effet `+=` sur un texte", eff({ var: "v3", op: "+=", value: "a" })],
    ["un effet dont la valeur n'est pas du type de la variable", eff({ var: "v2", op: "=", value: 1 })],
  ]

  it.each(refused)("refuse %s", (_name, graph) => {
    expect(accepts(graph)).toBe(false)
  })

  it("refuse une condition de route sur une variable inconnue", () => {
    const graph = graphOf(
      [startNode(), routerNode("r1"), endNode("e1")],
      [nextEdge("n1", "start", "r1"), routeEdge("r-a", "r1", "e1", { conditions: [[{ var: "inconnue", op: "==", value: 1 }]] })],
    )
    expect(accepts(graph)).toBe(false)
  })

  it("refuse une valeur initiale qui n'est pas du type de la variable", () => {
    expect(accepts(graphOf([startNode()], [], [variable("v1", "gold", "number", "beaucoup")]))).toBe(false)
  })
})

describe("storyGraphSchema — règle 6 : aiguillage et sortie « sinon »", () => {
  const router = (...routes: Json[]) =>
    graphOf([startNode(), routerNode("r1"), endNode("e1"), endNode("e2")], [nextEdge("n1", "start", "r1"), ...routes])

  it("accepte un aiguillage sans sortie « sinon » (brouillon : c'est un diagnostic, pas une erreur de forme)", () => {
    expect(accepts(router(routeEdge("r-a", "r1", "e1")))).toBe(true)
  })

  it("refuse deux sorties « sinon » sur un même aiguillage", () => {
    expect(accepts(router(routeEdge("r-a", "r1", "e1", { default: true }), routeEdge("r-b", "r1", "e2", { default: true, order: 1 })))).toBe(false)
  })

  it("refuse une sortie « sinon » qui porte une condition", () => {
    const cond = [[{ var: "v1", op: ">", value: 1 }]]
    const graph = router(routeEdge("r-a", "r1", "e1", { default: true, conditions: cond }))
    graph.variables = [variable("v1", "gold", "number", 0)]
    expect(accepts(graph)).toBe(false)
  })

  it("accepte une sortie « sinon » par aiguillage (deux aiguillages)", () => {
    const graph = graphOf(
      [startNode(), routerNode("r1"), routerNode("r2"), endNode("e1")],
      [
        nextEdge("n1", "start", "r1"),
        routeEdge("a", "r1", "r2", { default: true }),
        routeEdge("b", "r2", "e1", { default: true }),
      ],
    )
    expect(accepts(graph)).toBe(true)
  })
})

describe("storyGraphSchema — blocs de médias (ADR 0039)", () => {
  const MEDIA = "0b5c1c0e-6f0a-4d0e-9d57-4f6f3c1d2a11" // un UUID est un id de média valide

  it("accepte un bloc image, un bloc son (effet / ambiance, avec ou sans boucle) et « Arrêter l'ambiance »", () => {
    const blocks = [
      imageBlock("b1", MEDIA, "Un phare"),
      soundBlock("b2", MEDIA, "effect", false),
      soundBlock("b3", MEDIA, "ambience", true),
      stopAmbienceBlock("b4"),
    ]
    expect(accepts(graphWithBlocks(blocks))).toBe(true)
  })

  it("accepte les blocs de médias aussi sur une fin", () => {
    expect(accepts(graphWithBlocks([], [imageBlock("b1", MEDIA), stopAmbienceBlock("b2")]))).toBe(true)
  })

  it("accepte un texte alternatif vide (brouillon : c'est un diagnostic, pas une erreur de forme)", () => {
    expect(accepts(graphWithBlocks([imageBlock("b1", MEDIA, "")]))).toBe(true)
  })

  it("refuse un ancien bloc image à URL (`src`) : jamais d'URL externe", () => {
    const legacy = { id: "b1", type: "image", src: "https://exemple.fr/i.png", alt: "" }
    expect(accepts(graphWithBlocks([legacy]))).toBe(false)
  })

  it.each([
    ["une URL", "https://exemple.fr/i.png"],
    ["une valeur vide", ""],
    ["plus de 64 caractères", "a".repeat(65)],
  ])("refuse un `media` qui est %s (id de média : 1 à 64 caractères [A-Za-z0-9_-])", (_label, media) => {
    expect(accepts(graphWithBlocks([imageBlock("b0", MEDIA)]))).toBe(true) // témoin : seul `media` change
    expect(accepts(graphWithBlocks([imageBlock("b1", media)]))).toBe(false)
    expect(accepts(graphWithBlocks([soundBlock("b2", media)]))).toBe(false)
  })

  it("refuse un texte alternatif de plus de 500 caractères", () => {
    expect(accepts(graphWithBlocks([imageBlock("b1", MEDIA, "a".repeat(501))]))).toBe(false)
    expect(accepts(graphWithBlocks([imageBlock("b1", MEDIA, "a".repeat(500))]))).toBe(true)
  })

  it("refuse un bloc son dont le mode n'est ni `effect` ni `ambience`, ou dont `loop` n'est pas un booléen", () => {
    expect(accepts(graphWithBlocks([{ ...soundBlock("b1", MEDIA), mode: "music" }]))).toBe(false)
    expect(accepts(graphWithBlocks([{ ...soundBlock("b1", MEDIA), loop: "oui" }]))).toBe(false)
  })
})

describe("storyGraphSchema — clés inconnues", () => {
  it("les ignore et les retire (ex. `selected` / `measured` ajoutés par xyflow)", () => {
    const graph = publishableGraph() as { nodes: Json[]; edges: Json[] } & Json
    graph.nodes[1] = { ...graph.nodes[1], selected: true, measured: { width: 10, height: 20 }, dragging: false }
    graph.edges[0] = { ...graph.edges[0], animated: true }
    graph.extra = "intrus"

    const parsed = storyGraphSchema.safeParse(graph)
    expect(parsed.success).toBe(true)
    if (!parsed.success) return

    const out = parsed.data as unknown as { nodes: Json[]; edges: Json[] } & Json
    expect(out.nodes[1]).not.toHaveProperty("selected")
    expect(out.nodes[1]).not.toHaveProperty("measured")
    expect(out.nodes[1]).not.toHaveProperty("dragging")
    expect(out.edges[0]).not.toHaveProperty("animated")
    expect(out).not.toHaveProperty("extra")
    // Le reste est intact : le graphe nettoyé égale le graphe d'origine non pollué
    expect(parsed.data).toEqual(publishableGraph())
  })
})
