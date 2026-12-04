/**
 * Moteur de lecture (`@/story/engine`, ADR 0023 : le moteur tourne côté serveur) — fonctions pures :
 * `startReading`, `choicesFor`, `choose`, `resumeReading`, `jumpTo` (debug du studio). Spécification : demande du PO « lecteur de production
 * /read/[slug] » et docs/STORY-GRAPH.md (aiguillage = première sortie vraie par `order`, sinon la sortie « sinon »).
 * État de lecture = { nodeId, variables (valeurs par id), taken (ids des choix uniques déjà pris) }.
 */

import { describe, expect, it } from "vitest"
import { choicesFor, choose, jumpTo, resumeReading, startReading, type ReadingState } from "@/story/engine"
import type { StoryGraph } from "@/story/format"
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

/** Les fixtures sont typées `Json` (indépendantes de `src/`) : on les relit comme le graphe attendu par le moteur. */
const asGraph = (graph: Json) => graph as unknown as StoryGraph

/** Fige récursivement : toute mutation du moteur sur ses entrées lève une erreur (modules ESM = mode strict). */
function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(deepFreeze)
  }
  return value
}

const COURAGE = variable("v_courage", "courage", "number", 0)
const LANTERNE = variable("v_lanterne", "lanterne", "boolean", false)
const HUILE = variable("v_huile", "huile", "number", 0)
const CLE = variable("v_cle", "clé", "boolean", false)
const NOM = variable("v_nom", "nom", "text", "Mara")

/** Début → p1 (pas de variable). */
const simple = (...extraNodes: Json[]) => graphOf([startNode(), pageNode("p1"), ...extraNodes], [nextEdge("n1", "start", "p1")])

// ------------------------------------------------------------------------------------------------ startReading

describe("startReading", () => {
  it("Début → page : état initial sur la page, variables initiales par id, aucun choix unique pris", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), pageNode("p1")],
        [nextEdge("n1", "start", "p1")],
        [variable("v1", "pv", "number", 3), variable("v2", "clé", "boolean", true), variable("v3", "nom", "text", "Mara")],
      ),
    )
    expect(startReading(graph)).toEqual({ nodeId: "p1", variables: { v1: 3, v2: true, v3: "Mara" }, taken: [] })
  })

  it("Début → fin : la lecture démarre sur la fin", () => {
    const graph = asGraph(graphOf([startNode(), endNode("e1")], [nextEdge("n1", "start", "e1")]))
    expect(startReading(graph)?.nodeId).toBe("e1")
  })

  it("traverse les aiguillages : première sortie (par `order`) dont la condition est vraie, quel que soit l'ordre du tableau", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), routerNode("r1"), pageNode("faux"), pageNode("premier"), pageNode("second")],
        [
          nextEdge("n1", "start", "r1"),
          // Déclarées dans le désordre : `order` fait foi
          routeEdge("r_second", "r1", "second", { order: 2, conditions: [[{ var: "v_cle", op: "==", value: true }]] }),
          routeEdge("r_premier", "r1", "premier", { order: 1, conditions: [[{ var: "v_lanterne", op: "==", value: false }]] }),
          routeEdge("r_faux", "r1", "faux", { order: 0, conditions: [[{ var: "v_courage", op: ">=", value: 5 }]] }),
        ],
        [COURAGE, LANTERNE, variable("v_cle", "clé", "boolean", true)],
      ),
    )
    expect(startReading(graph)?.nodeId).toBe("premier")
  })

  it("aiguillage : aucune condition vraie → la sortie « sinon », même déclarée avec un `order` plus petit", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), routerNode("r1"), pageNode("a"), pageNode("sinon")],
        [
          nextEdge("n1", "start", "r1"),
          routeEdge("r_sinon", "r1", "sinon", { order: 0, default: true }),
          routeEdge("r_a", "r1", "a", { order: 1, conditions: [[{ var: "v_courage", op: ">=", value: 5 }]] }),
        ],
        [COURAGE],
      ),
    )
    expect(startReading(graph)?.nodeId).toBe("sinon")
  })

  it("aiguillage : une condition vraie l'emporte sur « sinon » (« sinon » n'est jamais prioritaire)", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), routerNode("r1"), pageNode("a"), pageNode("sinon")],
        [
          nextEdge("n1", "start", "r1"),
          routeEdge("r_sinon", "r1", "sinon", { order: 0, default: true }),
          routeEdge("r_a", "r1", "a", { order: 1, conditions: [[{ var: "v_courage", op: "==", value: 0 }]] }),
        ],
        [COURAGE],
      ),
    )
    expect(startReading(graph)?.nodeId).toBe("a")
  })

  it("enchaîne plusieurs aiguillages jusqu'à une page", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), routerNode("r1"), routerNode("r2"), pageNode("p1")],
        [nextEdge("n1", "start", "r1"), routeEdge("a", "r1", "r2", { default: true }), routeEdge("b", "r2", "p1", { default: true })],
      ),
    )
    expect(startReading(graph)?.nodeId).toBe("p1")
  })

  it.each([
    ["Début sans suite", graphOf([startNode(), pageNode("p1")])],
    [
      "aiguillage sans route valide ni « sinon »",
      graphOf(
        [startNode(), routerNode("r1"), pageNode("a")],
        [nextEdge("n1", "start", "r1"), routeEdge("r_a", "r1", "a", { conditions: [[{ var: "v_courage", op: ">=", value: 5 }]] })],
        [COURAGE],
      ),
    ],
    [
      "boucle d'aiguillages sans page",
      graphOf(
        [startNode(), routerNode("r1"), routerNode("r2")],
        [nextEdge("n1", "start", "r1"), routeEdge("a", "r1", "r2", { default: true }), routeEdge("b", "r2", "r1", { default: true })],
      ),
    ],
  ])("%s → null (lecture impossible)", (_label, graph) => {
    expect(startReading(asGraph(graph))).toBeNull()
  })

  it("ne modifie pas le graphe reçu", () => {
    const graph = deepFreeze(asGraph(simple()))
    expect(() => startReading(graph)).not.toThrow()
  })
})

// ------------------------------------------------------------------------------------------------ choicesFor

describe("choicesFor", () => {
  /** Une page, six choix déclarés dans le désordre : un libre, un masqué, deux verrouillés, un unique. */
  const graph = asGraph(
    graphOf(
      [startNode(), pageNode("p1"), pageNode("b"), pageNode("c")],
      [
        nextEdge("n1", "start", "p1"),
        choiceEdge("c_b", "p1", "b", { label: "B", order: 2 }),
        choiceEdge("c_a", "p1", "b", { label: "A", order: 1 }),
        choiceEdge("c_hidden", "p1", "c", { order: 3, conditions: [[{ var: "v_courage", op: ">=", value: 2 }]], whenUnmet: "hidden" }),
        choiceEdge("c_locked", "p1", "c", {
          order: 4,
          conditions: [[{ var: "v_courage", op: ">=", value: 2 }, { var: "v_lanterne", op: "==", value: true }]],
          whenUnmet: "locked",
        }),
        choiceEdge("c_or", "p1", "c", {
          order: 5,
          conditions: [[{ var: "v_huile", op: ">=", value: 2 }], [{ var: "v_cle", op: "==", value: true }]],
          whenUnmet: "locked",
        }),
        choiceEdge("c_once", "p1", "c", { order: 6, once: true }),
      ],
      [COURAGE, LANTERNE, HUILE, CLE],
    ),
  )
  const state = (variables: Record<string, number | boolean | string> = {}, taken: string[] = []): ReadingState => ({
    nodeId: "p1",
    variables: { v_courage: 0, v_lanterne: false, v_huile: 0, v_cle: false, ...variables },
    taken,
  })
  const summary = (s: ReadingState) => choicesFor(graph, s).map((view) => [view.edge.id, view.status, view.reason])

  it("choix triés par `order` ; condition non remplie : masqué = absent, verrouillé = `locked` avec sa condition lisible", () => {
    expect(summary(state())).toEqual([
      ["c_a", "available", null],
      ["c_b", "available", null],
      ["c_locked", "locked", "courage ≥ 2 et lanterne"],
      ["c_or", "locked", "huile ≥ 2 ou clé"],
      ["c_once", "available", null],
    ])
  })

  it("condition remplie : le choix masqué apparaît, les verrouillés deviennent disponibles (OU de groupes, ET dans un groupe)", () => {
    // courage ≥ 2 et lanterne → c_locked ; la clé seule suffit à c_or (2e groupe du OU)
    expect(summary(state({ v_courage: 2, v_lanterne: true, v_cle: true }))).toEqual([
      ["c_a", "available", null],
      ["c_b", "available", null],
      ["c_hidden", "available", null],
      ["c_locked", "available", null],
      ["c_or", "available", null],
      ["c_once", "available", null],
    ])
  })

  it("un groupe ET à moitié rempli ne suffit pas (courage atteint mais pas la lanterne)", () => {
    const views = choicesFor(graph, state({ v_courage: 2 }))
    expect(views.find((view) => view.edge.id === "c_hidden")?.status).toBe("available")
    expect(views.find((view) => view.edge.id === "c_locked")?.status).toBe("locked")
  })

  it("choix unique déjà pris : absent (les autres restent)", () => {
    const ids = choicesFor(graph, state({}, ["c_once"])).map((view) => view.edge.id)
    expect(ids).not.toContain("c_once")
    expect(ids).toContain("c_a")
  })

  it("page sans choix ou fin : liste vide", () => {
    const withEnd = asGraph(graphOf([startNode(), endNode("e1")], [nextEdge("n1", "start", "e1")]))
    expect(choicesFor(withEnd, { nodeId: "e1", variables: {}, taken: [] })).toEqual([])
  })

  describe("option { debug: true } (test du studio)", () => {
    const debugSummary = (s: ReadingState) => choicesFor(graph, s, { debug: true }).map((view) => [view.edge.id, view.status, view.reason])

    it("un choix masqué dont la condition est fausse apparaît (`hidden`, condition lisible), à sa place par `order` ; le reste est inchangé", () => {
      expect(debugSummary(state())).toEqual([
        ["c_a", "available", null],
        ["c_b", "available", null],
        ["c_hidden", "hidden", "courage ≥ 2"],
        ["c_locked", "locked", "courage ≥ 2 et lanterne"],
        ["c_or", "locked", "huile ≥ 2 ou clé"],
        ["c_once", "available", null],
      ])
    })

    it("la condition d'un choix masqué est décrite en entier (groupes ET, séparés par OU)", () => {
      const hiddenOnly = asGraph(
        graphOf(
          [startNode(), pageNode("p1"), pageNode("p2")],
          [
            nextEdge("n1", "start", "p1"),
            choiceEdge("c_h", "p1", "p2", {
              conditions: [[{ var: "v_courage", op: ">=", value: 2 }, { var: "v_lanterne", op: "==", value: true }], [{ var: "v_cle", op: "==", value: true }]],
              whenUnmet: "hidden",
            }),
          ],
          [COURAGE, LANTERNE, CLE],
        ),
      )
      const [view] = choicesFor(hiddenOnly, { nodeId: "p1", variables: { v_courage: 0, v_lanterne: false, v_cle: false }, taken: [] }, { debug: true })
      expect(view).toMatchObject({ status: "hidden", reason: "courage ≥ 2 et lanterne ou clé" })
    })

    it("condition remplie : le choix redevient un choix disponible, sans raison", () => {
      expect(debugSummary(state({ v_courage: 2 })).find(([id]) => id === "c_hidden")).toEqual(["c_hidden", "available", null])
    })

    it("choix unique déjà pris : absent aussi en debug", () => {
      const ids = choicesFor(graph, state({}, ["c_once"]), { debug: true }).map((view) => view.edge.id)
      expect(ids).not.toContain("c_once")
      expect(ids).toContain("c_hidden")
    })

    it("sans l'option (ou avec `debug: false`) : `hidden` n'apparaît jamais", () => {
      for (const views of [choicesFor(graph, state()), choicesFor(graph, state(), { debug: false })]) {
        expect(views.map((view) => view.status)).not.toContain("hidden")
        expect(views.map((view) => view.edge.id)).not.toContain("c_hidden")
      }
    })

    it("`choose` refuse toujours un choix masqué, même celui que le debug affiche", () => {
      const s = state()
      expect(choicesFor(graph, s, { debug: true }).find((view) => view.edge.id === "c_hidden")?.status).toBe("hidden")
      expect(choose(graph, s, "c_hidden")).toBeNull()
    })
  })
})

// ------------------------------------------------------------------------------------------------ choose

describe("choose", () => {
  it("va à la page cible ; les variables et les choix uniques déjà pris sont conservés", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), pageNode("p1"), pageNode("p2")],
        [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "p2")],
        [COURAGE],
      ),
    )
    const next = choose(graph, { nodeId: "p1", variables: { v_courage: 4 }, taken: ["ancien"] }, "c1")
    expect(next).toEqual({ nodeId: "p2", variables: { v_courage: 4 }, taken: ["ancien"] })
  })

  it("applique les effets dans l'ordre (`=`, `+=`, `-=`) : l'ordre change le résultat", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), pageNode("p1"), pageNode("p2")],
        [
          nextEdge("n1", "start", "p1"),
          choiceEdge("c_set_puis_plus", "p1", "p2", {
            effects: [{ var: "v_courage", op: "=", value: 10 }, { var: "v_courage", op: "+=", value: 1 }, { var: "v_huile", op: "-=", value: 2 }],
          }),
          choiceEdge("c_plus_puis_set", "p1", "p2", {
            order: 1,
            effects: [{ var: "v_courage", op: "+=", value: 1 }, { var: "v_courage", op: "=", value: 10 }],
          }),
          choiceEdge("c_texte", "p1", "p2", {
            order: 2,
            effects: [{ var: "v_nom", op: "=", value: "Iris" }, { var: "v_lanterne", op: "=", value: true }],
          }),
        ],
        [COURAGE, HUILE, NOM, LANTERNE],
      ),
    )
    const start: ReadingState = { nodeId: "p1", variables: { v_courage: 0, v_huile: 5, v_nom: "Mara", v_lanterne: false }, taken: [] }
    expect(choose(graph, start, "c_set_puis_plus")?.variables).toMatchObject({ v_courage: 11, v_huile: 3 })
    expect(choose(graph, start, "c_plus_puis_set")?.variables.v_courage).toBe(10)
    expect(choose(graph, start, "c_texte")?.variables).toMatchObject({ v_nom: "Iris", v_lanterne: true })
  })

  it("traverse les aiguillages avec les variables APRÈS effets", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), pageNode("p1"), routerNode("r1"), pageNode("avec"), pageNode("sans")],
        [
          nextEdge("n1", "start", "p1"),
          choiceEdge("c_prendre", "p1", "r1", { effects: [{ var: "v_lanterne", op: "=", value: true }] }),
          choiceEdge("c_laisser", "p1", "r1", { order: 1 }),
          routeEdge("r_avec", "r1", "avec", { order: 0, conditions: [[{ var: "v_lanterne", op: "==", value: true }]] }),
          routeEdge("r_sans", "r1", "sans", { order: 1, default: true }),
        ],
        [LANTERNE],
      ),
    )
    const start: ReadingState = { nodeId: "p1", variables: { v_lanterne: false }, taken: [] }
    expect(choose(graph, start, "c_prendre")?.nodeId).toBe("avec")
    expect(choose(graph, start, "c_laisser")?.nodeId).toBe("sans")
  })

  it("un choix unique est ajouté à `taken` ; un choix ordinaire non", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), pageNode("p1"), pageNode("p2")],
        [nextEdge("n1", "start", "p1"), choiceEdge("c_once", "p1", "p2", { once: true }), choiceEdge("c_libre", "p1", "p2", { order: 1 })],
      ),
    )
    const start: ReadingState = { nodeId: "p1", variables: {}, taken: [] }
    expect(choose(graph, start, "c_once")?.taken).toEqual(["c_once"])
    expect(choose(graph, start, "c_libre")?.taken).toEqual([])
  })

  it("mène à une fin : la lecture s'arrête sur la fin", () => {
    const graph = asGraph(graphOf([startNode(), pageNode("p1"), endNode("e1")], [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1")]))
    expect(choose(graph, { nodeId: "p1", variables: {}, taken: [] }, "c1")?.nodeId).toBe("e1")
  })

  describe("choix refusé → null", () => {
    const graph = asGraph(
      graphOf(
        [startNode(), pageNode("p1"), pageNode("p2"), pageNode("p3"), routerNode("r_mort")],
        [
          nextEdge("n1", "start", "p1"),
          choiceEdge("c_ok", "p1", "p2", { order: 0 }),
          choiceEdge("c_locked", "p1", "p2", { order: 1, conditions: [[{ var: "v_courage", op: ">=", value: 9 }]], whenUnmet: "locked" }),
          choiceEdge("c_hidden", "p1", "p2", { order: 2, conditions: [[{ var: "v_courage", op: ">=", value: 9 }]], whenUnmet: "hidden" }),
          choiceEdge("c_once", "p1", "p2", { order: 3, once: true }),
          choiceEdge("c_vers_nulle_part", "p1", "r_mort", { order: 4 }),
          choiceEdge("c_ailleurs", "p2", "p3"),
        ],
        [COURAGE],
      ),
    )
    const state: ReadingState = { nodeId: "p1", variables: { v_courage: 0 }, taken: ["c_once"] }

    it.each([
      ["id inconnu", "fantome"],
      ["choix verrouillé", "c_locked"],
      ["choix masqué (condition non remplie)", "c_hidden"],
      ["choix unique déjà pris", "c_once"],
      ["choix d'une autre page", "c_ailleurs"],
      ["choix qui mène à un aiguillage sans issue", "c_vers_nulle_part"],
    ])("%s", (_label, edgeId) => {
      expect(choose(graph, state, edgeId)).toBeNull()
    })
  })

  it("n'altère jamais l'état ni le graphe reçus (renvoie un nouvel état)", () => {
    const graph = deepFreeze(
      asGraph(
        graphOf(
          [startNode(), pageNode("p1"), pageNode("p2")],
          [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "p2", { once: true, effects: [{ var: "v_courage", op: "+=", value: 1 }] })],
          [COURAGE],
        ),
      ),
    )
    const state = deepFreeze<ReadingState>({ nodeId: "p1", variables: { v_courage: 0 }, taken: [] })
    const next = choose(graph, state, "c1")
    expect(next).toEqual({ nodeId: "p2", variables: { v_courage: 1 }, taken: ["c1"] })
    expect(state).toEqual({ nodeId: "p1", variables: { v_courage: 0 }, taken: [] })
  })
})

// ------------------------------------------------------------------------------------------------ jumpTo

describe("jumpTo — aller à un nœud (debug du studio)", () => {
  /** Début → p1 ; aiguillage r1 (lanterne → lumiere, sinon → ombre) ; fin ; aiguillage sans issue ; boucle ; note. */
  const graph = asGraph(
    graphOf(
      [
        startNode(),
        pageNode("p1"),
        routerNode("r1"),
        pageNode("lumiere"),
        pageNode("ombre"),
        endNode("e1"),
        routerNode("r_mort"),
        routerNode("loop_a"),
        routerNode("loop_b"),
        noteNode("note"),
      ],
      [
        nextEdge("n1", "start", "p1"),
        routeEdge("r_lumiere", "r1", "lumiere", { order: 0, conditions: [[{ var: "v_lanterne", op: "==", value: true }]] }),
        routeEdge("r_ombre", "r1", "ombre", { order: 1, default: true }),
        routeEdge("r_vers_p1", "r_mort", "p1", { conditions: [[{ var: "v_courage", op: ">=", value: 99 }]] }),
        routeEdge("la", "loop_a", "loop_b", { default: true }),
        routeEdge("lb", "loop_b", "loop_a", { default: true }),
      ],
      [COURAGE, LANTERNE],
    ),
  )
  const state: ReadingState = { nodeId: "p1", variables: { v_courage: 3, v_lanterne: false }, taken: ["c_deja"] }

  it("page : le nœud devient courant, variables et choix uniques déjà pris sont conservés", () => {
    expect(jumpTo(graph, state, "lumiere")).toEqual({ nodeId: "lumiere", variables: { v_courage: 3, v_lanterne: false }, taken: ["c_deja"] })
  })

  it("fin : la lecture se place sur la fin", () => {
    expect(jumpTo(graph, state, "e1")?.nodeId).toBe("e1")
  })

  it("aiguillage : traversé avec les variables ACTUELLES (la lanterne change la destination)", () => {
    expect(jumpTo(graph, state, "r1")?.nodeId).toBe("ombre")
    expect(jumpTo(graph, { ...state, variables: { ...state.variables, v_lanterne: true } }, "r1")?.nodeId).toBe("lumiere")
  })

  it("Début : traversé jusqu'à la première page, sans réinitialiser les variables", () => {
    expect(jumpTo(graph, { ...state, nodeId: "e1" }, "start")).toEqual({ nodeId: "p1", variables: { v_courage: 3, v_lanterne: false }, taken: ["c_deja"] })
  })

  it.each([
    ["nœud inconnu", "fantome"],
    ["note", "note"],
    ["aiguillage sans route valide ni « sinon »", "r_mort"],
    ["boucle d'aiguillages sans page", "loop_a"],
  ])("%s → null", (_label, nodeId) => {
    expect(jumpTo(graph, state, nodeId)).toBeNull()
  })

  it("n'altère jamais l'état ni le graphe reçus", () => {
    const frozenGraph = deepFreeze(structuredClone(graph))
    const frozenState = deepFreeze(structuredClone(state))
    expect(jumpTo(frozenGraph, frozenState, "r1")?.nodeId).toBe("ombre")
    expect(frozenState).toEqual(state)
  })
})

// ------------------------------------------------------------------------------------------------ resumeReading

describe("resumeReading — reprise d'un état sauvegardé sur un graphe qui a pu changer", () => {
  const graph = asGraph(
    graphOf(
      [startNode(), pageNode("p1"), pageNode("p2"), endNode("e1"), routerNode("r1"), noteNode("note")],
      [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "p2", { once: true }), choiceEdge("c2", "p2", "e1")],
      [COURAGE, LANTERNE, NOM],
    ),
  )
  const saved = { nodeId: "p2", variables: { v_courage: 7, v_lanterne: true, v_nom: "Iris" }, taken: ["c1"] }

  it("état valide : repris tel quel", () => {
    expect(resumeReading(graph, saved)).toEqual(saved)
  })

  it("une fin est une position valide", () => {
    expect(resumeReading(graph, { ...saved, nodeId: "e1" })?.nodeId).toBe("e1")
  })

  it.each([
    ["null", null],
    ["une chaîne", "p2"],
    ["un nombre", 42],
    ["un objet vide", {}],
    ["nodeId absent", { variables: {}, taken: [] }],
    ["nodeId qui n'est pas une chaîne", { nodeId: 3, variables: {}, taken: [] }],
    ["variables qui n'est pas un objet", { nodeId: "p2", variables: "x", taken: [] }],
    ["taken qui n'est pas un tableau", { nodeId: "p2", variables: {}, taken: "c1" }],
  ])("forme invalide (%s) → null", (_label, value) => {
    expect(resumeReading(graph, value)).toBeNull()
  })

  it.each([
    ["nœud disparu", "supprimee"],
    ["le Début (n'est pas une page)", "start"],
    ["un aiguillage", "r1"],
    ["une note", "note"],
  ])("nodeId : %s → null", (_label, nodeId) => {
    expect(resumeReading(graph, { ...saved, nodeId })).toBeNull()
  })

  it("variables : valeur gardée si l'id existe avec le bon type ; sinon valeur initiale (mauvais type, variable nouvelle) ; ids inconnus retirés", () => {
    const evolved = asGraph(
      graphOf(
        [startNode(), pageNode("p1"), pageNode("p2")],
        [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "p2")],
        [
          COURAGE, // gardée (7)
          variable("v_lanterne", "lanterne", "number", 3), // l'id existe, mais le type est devenu nombre : valeur booléenne refusée
          variable("v_nouvelle", "nouvelle", "text", "init"), // absente de la sauvegarde
        ],
      ),
    )
    const resumed = resumeReading(evolved, { nodeId: "p2", variables: { v_courage: 7, v_lanterne: true, v_nom: "Iris", v_disparue: 1 }, taken: [] })
    expect(resumed?.variables).toEqual({ v_courage: 7, v_lanterne: 3, v_nouvelle: "init" })
  })

  it("taken : seulement les ids de choix qui existent encore", () => {
    expect(resumeReading(graph, { ...saved, taken: ["c1", "choix-supprime"] })?.taken).toEqual(["c1"])
  })

  it("ne modifie pas l'état sauvegardé reçu", () => {
    const frozen = deepFreeze(structuredClone({ ...saved, variables: { ...saved.variables, v_disparue: 1 }, taken: ["c1", "x"] }))
    expect(() => resumeReading(graph, frozen)).not.toThrow()
  })
})
