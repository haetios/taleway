/**
 * Fonctions d'édition du panneau latéral (`@/story/edit`) : retarget, moveOutgoing, setDefaultRoute,
 * addVariable, isVariableUsed, updateVariable, removeVariable.
 * Spécification : docs/DESIGN.md §5 « Étape panneau latéral » et docs/STORY-GRAPH.md.
 * Fonctions pures : l'entrée n'est jamais modifiée, un résultat non nul passe `storyGraphSchema`.
 */

import { describe, expect, it } from "vitest"
import {
  addVariable,
  isVariableUsed,
  moveOutgoing,
  removeVariable,
  retarget,
  setDefaultRoute,
  updateVariable,
} from "@/story/edit"
import type { StoryGraph } from "@/story/format"
import { storyGraphSchema } from "@/story/schema"
import {
  choiceEdge,
  endNode,
  graphOf,
  nextEdge,
  noteNode,
  pageNode,
  routeEdge,
  routerNode,
  startNode,
  variable,
  type Json,
} from "../helpers/story-graph"

const asGraph = (graph: Json) => graph as unknown as StoryGraph
const isValid = (graph: unknown) => storyGraphSchema.safeParse(graph).success
const edgeOf = (graph: StoryGraph | null, id: string) => (graph?.edges as unknown as Json[]).find((e) => e.id === id)!
const dataOf = (edge: Json) => edge.data as Json
const orderOf = (graph: StoryGraph, id: string) => dataOf(edgeOf(graph, id)).order
const defaultOf = (graph: StoryGraph, id: string) => dataOf(edgeOf(graph, id)).default
const variableOf = (graph: StoryGraph | null, id: string) => (graph?.variables as unknown as Json[]).find((v) => v.id === id)!
const textOf = (graph: StoryGraph | null, nodeId: string) =>
  (((graph?.nodes as unknown as Json[]).find((n) => n.id === nodeId)!.data as Json).blocks as Json[]).map((b) => b.text)

/** Vérifie que l'opération ne touche pas à son entrée. */
function expectPure<T>(graph: StoryGraph, run: (graph: StoryGraph) => T): T {
  const snapshot = structuredClone(graph)
  const result = run(graph)
  expect(graph).toEqual(snapshot)
  return result
}

// --------------------------------------------------------------------------- retarget

describe("retarget", () => {
  const sample = () =>
    asGraph(
      graphOf(
        [startNode(), pageNode("p1"), pageNode("p2"), endNode("e1"), endNode("e2"), routerNode("r1"), noteNode("note1")],
        [
          nextEdge("n1", "start", "p1"),
          choiceEdge("c1", "p1", "e1", { label: "Ouvrir", order: 0, once: true, whenUnmet: "locked" }),
          routeEdge("rt1", "r1", "e1", { order: 0, default: true }),
        ],
      ),
    )

  it("change la cible d'un choix en gardant son type, son id et ses données", () => {
    const graph = sample()
    const result = expectPure(graph, (g) => retarget(g, "c1", "e2"))
    expect(result).not.toBeNull()
    expect(edgeOf(result, "c1")).toEqual({ ...edgeOf(graph, "c1"), target: "e2" })
    expect(result!.edges).toHaveLength(graph.edges.length)
    expect(isValid(result)).toBe(true)
  })

  it("change la cible d'une sortie d'aiguillage (type `route`, « sinon » conservé)", () => {
    const result = retarget(sample(), "rt1", "p2")
    expect(edgeOf(result, "rt1")).toMatchObject({ type: "route", source: "r1", target: "p2" })
    expect(dataOf(edgeOf(result, "rt1")).default).toBe(true)
    expect(isValid(result)).toBe(true)
  })

  it("change la cible du lien du Début (type `next`)", () => {
    const result = retarget(sample(), "n1", "e2")
    expect(edgeOf(result, "n1")).toMatchObject({ type: "next", source: "start", target: "e2" })
    expect(result!.edges.filter((e) => e.type === "next")).toHaveLength(1)
    expect(isValid(result)).toBe(true)
  })

  it("une page peut cibler un aiguillage, ou elle-même", () => {
    expect(edgeOf(retarget(sample(), "c1", "r1"), "c1")).toMatchObject({ target: "r1" })
    expect(edgeOf(retarget(sample(), "c1", "p1"), "c1")).toMatchObject({ target: "p1" })
  })

  it.each([
    ["le Début (jamais ciblé)", "c1", "start"],
    ["une note (jamais reliée)", "c1", "note1"],
    ["un nœud inconnu", "c1", "inconnu"],
    ["le Début, pour une sortie d'aiguillage", "rt1", "start"],
  ])("cible interdite : %s → null", (_label, edgeId, targetId) => {
    expect(expectPure(sample(), (g) => retarget(g, edgeId, targetId))).toBeNull()
  })

  it("lien inconnu → null", () => {
    expect(retarget(sample(), "inconnu", "e2")).toBeNull()
  })
})

// --------------------------------------------------------------------------- moveOutgoing

describe("moveOutgoing — choix d'une page", () => {
  const gold = variable("v1", "gold", "number", 0)
  /** p1 a trois choix (ordres non contigus pour vérifier la renumérotation), p2 un choix à part. */
  const sample = () =>
    asGraph(
      graphOf(
        [startNode(), pageNode("p1"), pageNode("p2"), endNode("e1")],
        [
          nextEdge("n1", "start", "p1"),
          choiceEdge("a", "p1", "e1", { label: "A", order: 3 }),
          choiceEdge("b", "p1", "e1", { label: "B", order: 7 }),
          choiceEdge("c", "p1", "e1", { label: "C", order: 9 }),
          choiceEdge("z", "p2", "e1", { label: "Z", order: 0 }),
        ],
        [gold],
      ),
    )

  it("delta +1 : échange avec le voisin suivant, `order` renumérotés 0..n-1", () => {
    const result = expectPure(sample(), (g) => moveOutgoing(g, "a", 1))
    expect([orderOf(result, "b"), orderOf(result, "a"), orderOf(result, "c")]).toEqual([0, 1, 2])
    expect(isValid(result)).toBe(true)
  })

  it("delta -1 : échange avec le voisin précédent", () => {
    const result = moveOutgoing(sample(), "c", -1)
    expect([orderOf(result, "a"), orderOf(result, "c"), orderOf(result, "b")]).toEqual([0, 1, 2])
  })

  it("ne touche pas aux choix des autres pages", () => {
    const result = moveOutgoing(sample(), "a", 1)
    expect(orderOf(result, "z")).toBe(0)
  })

  it("conserve les données des choix (libellé, id, cible)", () => {
    const graph = sample()
    const result = moveOutgoing(graph, "a", 1)
    expect(dataOf(edgeOf(result, "a")).label).toBe("A")
    expect(edgeOf(result, "a")).toMatchObject({ source: "p1", target: "e1" })
  })

  it("sans voisin (premier vers le haut, dernier vers le bas) : graphe inchangé", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), pageNode("p1"), endNode("e1")],
        [choiceEdge("a", "p1", "e1", { order: 0 }), choiceEdge("b", "p1", "e1", { order: 1 })],
      ),
    )
    expect(moveOutgoing(graph, "a", -1)).toEqual(graph)
    expect(moveOutgoing(graph, "b", 1)).toEqual(graph)
  })
})

describe("moveOutgoing — sorties d'un aiguillage", () => {
  const gold = variable("v1", "gold", "number", 0)
  const when = (n: number) => [[{ var: "v1", op: ">=", value: n }]]
  /** r1 : x (ordre 0), y (ordre 1), sinon (ordre 2). */
  const sample = () =>
    asGraph(
      graphOf(
        [startNode(), routerNode("r1"), endNode("e1")],
        [
          nextEdge("n1", "start", "r1"),
          routeEdge("x", "r1", "e1", { order: 0, conditions: when(1) }),
          routeEdge("y", "r1", "e1", { order: 1, conditions: when(2) }),
          routeEdge("sinon", "r1", "e1", { order: 2, default: true }),
        ],
        [gold],
      ),
    )

  it("échange deux sorties conditionnelles ; le « sinon » reste en dernier", () => {
    const result = expectPure(sample(), (g) => moveOutgoing(g, "x", 1))
    expect([orderOf(result, "y"), orderOf(result, "x"), orderOf(result, "sinon")]).toEqual([0, 1, 2])
    expect(isValid(result)).toBe(true)
  })

  it("la dernière sortie conditionnelle ne peut pas passer après le « sinon » : inchangé", () => {
    const graph = sample()
    expect(moveOutgoing(graph, "y", 1)).toEqual(graph)
  })

  it("le « sinon » ne bouge pas, quel que soit le sens", () => {
    const graph = sample()
    expect(moveOutgoing(graph, "sinon", -1)).toEqual(graph)
    expect(moveOutgoing(graph, "sinon", 1)).toEqual(graph)
  })
})

// --------------------------------------------------------------------------- setDefaultRoute

describe("setDefaultRoute", () => {
  const gold = variable("v1", "gold", "number", 0)
  const cond = [[{ var: "v1", op: ">=", value: 5 }]]
  const sample = () =>
    asGraph(
      graphOf(
        [startNode(), routerNode("r1"), routerNode("r2"), endNode("e1")],
        [
          nextEdge("n1", "start", "r1"),
          routeEdge("a", "r1", "e1", { order: 0, default: true }),
          routeEdge("b", "r1", "e1", { order: 1, conditions: cond }),
          routeEdge("other", "r2", "e1", { order: 0, default: true }),
        ],
        [gold],
      ),
    )

  it("on : la sortie devient « sinon », ses conditions sont vidées, le « sinon » des autres sorties est retiré", () => {
    const result = expectPure(sample(), (g) => setDefaultRoute(g, "b", true))
    expect(defaultOf(result, "b")).toBe(true)
    expect(dataOf(edgeOf(result, "b")).conditions).toEqual([])
    expect(defaultOf(result, "a")).toBe(false)
    expect(isValid(result)).toBe(true)
  })

  it("on : ne touche pas au « sinon » d'un autre aiguillage", () => {
    expect(defaultOf(setDefaultRoute(sample(), "b", true), "other")).toBe(true)
  })

  it("off : la sortie redevient normale (sans toucher aux autres)", () => {
    const graph = sample()
    const result = expectPure(graph, (g) => setDefaultRoute(g, "a", false))
    expect(defaultOf(result, "a")).toBe(false)
    expect(dataOf(edgeOf(result, "b"))).toEqual(dataOf(edgeOf(graph, "b")))
    expect(isValid(result)).toBe(true)
  })
})

// --------------------------------------------------------------------------- variables

describe("addVariable", () => {
  const withNames = (...names: string[]) =>
    asGraph(graphOf([startNode()], [], names.map((name, i) => variable(`id${i}`, name, "number", 0))))

  it("graphe sans variable : `variable1`, nombre, 0, non visible par le lecteur", () => {
    const graph = withNames()
    const { graph: result, variable: created } = expectPure(graph, (g) => addVariable(g))
    expect(created).toMatchObject({ name: "variable1", type: "number", initial: 0, visible: false })
    expect(created.id).toMatch(/^[A-Za-z0-9_-]{1,64}$/)
    expect(result.variables).toHaveLength(1)
    expect(result.variables[0]).toEqual(created)
    expect(isValid(result)).toBe(true)
  })

  it("prend le premier `variableN` libre", () => {
    expect(addVariable(withNames("variable1")).variable.name).toBe("variable2")
    expect(addVariable(withNames("variable1", "variable2")).variable.name).toBe("variable3")
    expect(addVariable(withNames("variable2")).variable.name).toBe("variable1")
    expect(addVariable(withNames("courage")).variable.name).toBe("variable1")
  })

  it("id neuf (distinct de ceux des variables existantes), graphe toujours valide", () => {
    let graph = withNames()
    for (let i = 0; i < 5; i++) graph = addVariable(graph).graph
    expect(new Set(graph.variables.map((v) => v.id)).size).toBe(5)
    expect(graph.variables.map((v) => v.name)).toEqual(["variable1", "variable2", "variable3", "variable4", "variable5"])
    expect(isValid(graph)).toBe(true)
  })
})

/**
 * Graphe avec quatre variables, chacune utilisée (ou non) à un endroit différent :
 * `cond` (condition de choix), `route` (condition de sortie), `eff` (effet), `txt` (texte), `free` (rien).
 */
function usageGraph() {
  return asGraph(
    graphOf(
      [
        startNode(),
        pageNode("p1", { blocks: [{ id: "b1", type: "text", text: "Tu as {{txt}} et \\{{free}}." }] }),
        routerNode("r1"),
        endNode("e1", { blocks: [{ id: "b2", type: "text", text: "Fin {{ txt }}" }] }),
      ],
      [
        nextEdge("n1", "start", "p1"),
        choiceEdge("c1", "p1", "r1", {
          conditions: [[{ var: "v-cond", op: ">=", value: 1 }]],
          effects: [{ var: "v-eff", op: "+=", value: 1 }],
        }),
        routeEdge("rt1", "r1", "e1", { order: 0, conditions: [[{ var: "v-route", op: "==", value: true }]] }),
        routeEdge("rt2", "r1", "e1", { order: 1, default: true }),
      ],
      [
        variable("v-cond", "cond", "number", 0),
        variable("v-route", "route", "boolean", false),
        variable("v-eff", "eff", "number", 0),
        variable("v-txt", "txt", "text", ""),
        variable("v-free", "free", "number", 0),
      ],
    ),
  )
}

describe("isVariableUsed", () => {
  it.each([
    ["une condition de choix", "v-cond"],
    ["une condition de sortie d'aiguillage", "v-route"],
    ["un effet", "v-eff"],
    ["un {{nom}} de texte (page ou fin)", "v-txt"],
  ])("vrai si la variable apparaît dans %s", (_label, id) => {
    expect(isVariableUsed(usageGraph(), id)).toBe(true)
  })

  it("faux sinon (un \\{{nom}} échappé n'est pas une utilisation)", () => {
    expect(isVariableUsed(usageGraph(), "v-free")).toBe(false)
  })

  it("faux pour un id inconnu", () => {
    expect(isVariableUsed(usageGraph(), "inconnu")).toBe(false)
  })
})

describe("updateVariable", () => {
  it("renomme la variable et réécrit les {{ancien}} de tous les blocs texte (page et fin)", () => {
    const result = expectPure(usageGraph(), (g) => updateVariable(g, "v-txt", { name: "histoire" }))
    expect(result).not.toBeNull()
    expect(variableOf(result, "v-txt").name).toBe("histoire")
    expect(textOf(result, "p1")).toEqual(["Tu as {{histoire}} et \\{{free}}."])
    expect(textOf(result, "e1")).toEqual(["Fin {{histoire}}"])
    expect(isValid(result)).toBe(true)
  })

  it("renommer garde l'id : les conditions et effets continuent de pointer vers la variable", () => {
    const result = updateVariable(usageGraph(), "v-cond", { name: "courage" })
    expect(variableOf(result, "v-cond").name).toBe("courage")
    expect(dataOf(edgeOf(result, "c1")).conditions).toEqual([[{ var: "v-cond", op: ">=", value: 1 }]])
    expect(isValid(result)).toBe(true)
  })

  it("ne réécrit pas les autres variables du texte", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), pageNode("p1", { blocks: [{ id: "b1", type: "text", text: "{{a}} {{ab}} {{b}}" }] }), endNode("e1")],
        [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1")],
        [variable("va", "a", "number", 0), variable("vab", "ab", "number", 0), variable("vb", "b", "number", 0)],
      ),
    )
    expect(textOf(updateVariable(graph, "va", { name: "z" }), "p1")).toEqual(["{{z}} {{ab}} {{b}}"])
  })

  it.each([
    ["nombre → oui-non : true", "v-free", "boolean", true],
    ["nombre → texte : chaîne vide", "v-free", "text", ""],
  ])("changer le type d'une variable inutilisée (%s) remet `initial` à la valeur du type", (_label, id, type, initial) => {
    const result = updateVariable(usageGraph(), id, { type: type as "boolean" | "text" })
    expect(variableOf(result, id)).toMatchObject({ type, initial })
    expect(isValid(result)).toBe(true)
  })

  it("texte → nombre : `initial` repasse à 0, même si une valeur était définie", () => {
    const graph = asGraph(graphOf([startNode()], [], [variable("v1", "nom", "text", "Alice")]))
    expect(variableOf(updateVariable(graph, "v1", { type: "number" }), "v1")).toMatchObject({ type: "number", initial: 0 })
  })

  it.each([
    ["une condition de choix", "v-cond"],
    ["une condition de sortie", "v-route"],
    ["un effet", "v-eff"],
    ["un texte", "v-txt"],
  ])("changer le type d'une variable utilisée dans %s → null", (_label, id) => {
    expect(expectPure(usageGraph(), (g) => updateVariable(g, id, { type: "boolean" }))).toBeNull()
  })

  it("une variable utilisée peut changer de valeur initiale et de visibilité", () => {
    const result = updateVariable(usageGraph(), "v-cond", { initial: 5, visible: true })
    expect(variableOf(result, "v-cond")).toMatchObject({ type: "number", initial: 5, visible: true })
    expect(isValid(result)).toBe(true)
  })
})

describe("removeVariable", () => {
  it("supprime une variable inutilisée, les autres restent", () => {
    const graph = usageGraph()
    const result = expectPure(graph, (g) => removeVariable(g, "v-free"))
    expect(result).not.toBeNull()
    expect(result!.variables.map((v) => v.id)).toEqual(["v-cond", "v-route", "v-eff", "v-txt"])
    expect(isValid(result)).toBe(true)
  })

  it.each([
    ["une condition de choix", "v-cond"],
    ["une condition de sortie", "v-route"],
    ["un effet", "v-eff"],
    ["un texte", "v-txt"],
  ])("variable utilisée dans %s → null", (_label, id) => {
    expect(expectPure(usageGraph(), (g) => removeVariable(g, id))).toBeNull()
  })
})

// Étape « texte conditionnel » : une variable nommée seulement dans `{{si …}}` compte comme utilisée.
describe("variables nommées dans une condition de texte", () => {
  const conditionGraph = () =>
    asGraph(
      graphOf(
        [
          startNode(),
          pageNode("p1", { blocks: [{ id: "b1", type: "text", text: "{{si cible >= 2}}Fort{{sinon si autre}}Faible{{fin}}" }] }),
          endNode("e1"),
        ],
        [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1")],
        [variable("v-cible", "cible", "number", 0), variable("v-autre", "autre", "boolean", false), variable("v-libre", "libre", "number", 0)],
      ),
    )

  it("isVariableUsed : vrai pour une variable nommée dans {{si}} ou {{sinon si}}, faux pour une libre", () => {
    expect(isVariableUsed(conditionGraph(), "v-cible")).toBe(true)
    expect(isVariableUsed(conditionGraph(), "v-autre")).toBe(true)
    expect(isVariableUsed(conditionGraph(), "v-libre")).toBe(false)
  })

  it("updateVariable : renommer réécrit la condition du texte et garde le reste intact", () => {
    const result = expectPure(conditionGraph(), (g) => updateVariable(g, "v-cible", { name: "force" }))
    expect(variableOf(result, "v-cible").name).toBe("force")
    expect(textOf(result, "p1")).toEqual(["{{si force >= 2}}Fort{{sinon si autre}}Faible{{fin}}"])
    expect(isValid(result)).toBe(true)
  })

  it("updateVariable : le type d'une variable utilisée seulement dans une condition de texte est verrouillé (null)", () => {
    expect(updateVariable(conditionGraph(), "v-cible", { type: "text" })).toBeNull()
  })

  it("removeVariable : refusée (null) pour une variable utilisée dans une condition de texte", () => {
    expect(removeVariable(conditionGraph(), "v-cible")).toBeNull()
  })
})
