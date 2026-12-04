/**
 * diagnose / isPublishable (docs/STORY-GRAPH.md, « Diagnostics ») : alertes bloquantes pour la publication.
 * Ordre des diagnostics non garanti → comparaisons sans ordre.
 */

import { describe, expect, it } from "vitest"
import { diagnose, isPublishable } from "@/story/diagnostics"
import type { StoryGraph } from "@/story/format"
import {
  choiceEdge,
  endNode,
  graphOf,
  graphWithBlocks,
  imageBlock,
  nextEdge,
  noteNode,
  pageNode,
  publishableGraph,
  routeEdge,
  routerNode,
  soundBlock,
  startNode,
  startOnlyGraph,
  stopAmbienceBlock,
  variable,
  type Json,
} from "../helpers/story-graph"

/** Diagnostics triés pour une comparaison indépendante de l'ordre. */
const codes = (graph: Json) =>
  diagnose(graph as unknown as StoryGraph)
    .map((d) => `${d.code}:${d.nodeId}`)
    .sort()

const publishable = (graph: Json) => isPublishable(graph as unknown as StoryGraph)

describe("diagnose — graphe complet", () => {
  it("Début → page → fin : aucun diagnostic, publiable", () => {
    expect(codes(publishableGraph())).toEqual([])
    expect(publishable(publishableGraph())).toBe(true)
  })

  it("Début relié directement à une fin : publiable", () => {
    expect(publishable(graphOf([startNode(), endNode("e1")], [nextEdge("n1", "start", "e1")]))).toBe(true)
  })
})

describe("diagnose — start-not-connected", () => {
  it("signale le Début sans arête `next`", () => {
    expect(codes(startOnlyGraph())).toEqual(["start-not-connected:start"])
  })

  it("signale aussi les nœuds restés inatteignables (Début non relié)", () => {
    const graph = graphOf([startNode(), pageNode("p1"), endNode("e1")], [choiceEdge("c1", "p1", "e1")])
    expect(codes(graph)).toEqual(["start-not-connected:start", "unreachable-node:e1", "unreachable-node:p1"])
  })
})

describe("diagnose — page-without-exit", () => {
  it("signale une page sans aucun choix sortant", () => {
    const graph = graphOf([startNode(), pageNode("p1")], [nextEdge("n1", "start", "p1")])
    expect(codes(graph)).toEqual(["page-without-exit:p1"])
  })

  it("une page qui boucle sur elle-même a une sortie", () => {
    const graph = graphOf([startNode(), pageNode("p1")], [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "p1", { label: "Attendre" })])
    expect(codes(graph)).toEqual([])
  })

  it("une fin n'a pas besoin de sortie", () => {
    expect(codes(graphOf([startNode(), endNode("e1")], [nextEdge("n1", "start", "e1")]))).toEqual([])
  })
})

describe("diagnose — router-without-default", () => {
  const routerGraph = (...routes: Json[]) =>
    graphOf([startNode(), routerNode("r1"), endNode("e1"), endNode("e2")], [nextEdge("n1", "start", "r1"), ...routes])

  it("signale un aiguillage sans sortie « sinon »", () => {
    const graph = routerGraph(routeEdge("a", "r1", "e1"), routeEdge("b", "r1", "e2", { order: 1 }))
    expect(codes(graph)).toEqual(["router-without-default:r1"])
  })

  it("ne signale pas un aiguillage qui a une sortie « sinon »", () => {
    const graph = routerGraph(routeEdge("a", "r1", "e1", { default: true }), routeEdge("b", "r1", "e2", { order: 1 }))
    expect(codes(graph)).toEqual([])
  })
})

describe("diagnose — unreachable-node", () => {
  it("signale page, fin et aiguillage inatteignables depuis le Début", () => {
    const graph = graphOf(
      [startNode(), pageNode("p1"), pageNode("orpheline"), endNode("e1"), endNode("fin-orpheline"), routerNode("r-orphelin")],
      [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1"), routeEdge("rt", "r-orphelin", "e1", { default: true })],
    )
    expect(codes(graph)).toEqual([
      "page-without-exit:orpheline",
      "unreachable-node:fin-orpheline",
      "unreachable-node:orpheline",
      "unreachable-node:r-orphelin",
    ])
  })

  it("signale chaque nœud d'un cycle isolé du Début", () => {
    const graph = graphOf(
      [startNode(), pageNode("p1"), endNode("e1"), pageNode("a"), pageNode("b")],
      [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1"), choiceEdge("ca", "a", "b"), choiceEdge("cb", "b", "a")],
    )
    expect(codes(graph)).toEqual(["unreachable-node:a", "unreachable-node:b"])
  })

  it("suit les arêtes sans tenir compte des conditions (choix conditionnel et route conditionnelle atteignent leur cible)", () => {
    const graph = graphOf(
      [startNode(), pageNode("p1"), routerNode("r1"), endNode("e1"), endNode("e2")],
      [
        nextEdge("n1", "start", "p1"),
        choiceEdge("c1", "p1", "r1", { conditions: [[{ var: "v1", op: ">=", value: 99 }]], whenUnmet: "locked" }),
        routeEdge("ra", "r1", "e1", { conditions: [[{ var: "v1", op: "==", value: -1 }]] }),
        routeEdge("rb", "r1", "e2", { order: 1, default: true }),
      ],
      [variable("v1", "gold", "number", 0)],
    )
    expect(codes(graph)).toEqual([])
  })

  it("atteint une cible à travers un aiguillage", () => {
    const graph = graphOf(
      [startNode(), routerNode("r1"), pageNode("p1"), endNode("e1")],
      [nextEdge("n1", "start", "r1"), routeEdge("rt", "r1", "p1", { default: true }), choiceEdge("c1", "p1", "e1")],
    )
    expect(codes(graph)).toEqual([])
  })
})

describe("diagnose — notes et Début", () => {
  it("une note (jamais reliée) n'est jamais signalée", () => {
    const graph = publishableGraph()
    ;(graph.nodes as Json[]).push(noteNode("note1"))
    expect(codes(graph)).toEqual([])
    expect(publishable(graph)).toBe(true)
  })

  it("le Début n'est jamais « inatteignable »", () => {
    expect(codes(startOnlyGraph()).some((c) => c.startsWith("unreachable-node:start"))).toBe(false)
  })
})

describe("isPublishable", () => {
  it("est vrai exactement quand diagnose ne renvoie rien", () => {
    for (const graph of [publishableGraph(), startOnlyGraph(), graphOf([startNode(), pageNode("p1")], [nextEdge("n1", "start", "p1")])]) {
      expect(publishable(graph)).toBe(codes(graph).length === 0)
    }
  })
})

// Étape « panneau latéral » : `{{nom}}` d'un bloc texte référençant une variable absente (docs/STORY-GRAPH.md, « Diagnostics »).
describe("diagnose — unknown-variable", () => {
  /** Début → p1 → e1 ; `pageText` / `endText` remplissent un bloc texte de la page et de la fin. */
  const withTexts = (pageText: string, endText: string | null, variables: Json[] = []) =>
    graphOf(
      [
        startNode(),
        pageNode("p1", { blocks: [{ id: "b1", type: "text", text: pageText }] }),
        endNode("e1", { blocks: endText === null ? [] : [{ id: "b2", type: "text", text: endText }] }),
      ],
      [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1")],
      variables,
    )
  const unknown = (graph: Json) => codes(graph).filter((c) => c.startsWith("unknown-variable:"))

  it("signale la page dont un bloc texte contient {{x}} sans variable x (publication refusée)", () => {
    const graph = withTexts("Tu as {{inconnue}}.", null)
    expect(codes(graph)).toEqual(["unknown-variable:p1"])
    expect(publishable(graph)).toBe(false)
  })

  it("signale aussi une fin", () => {
    expect(unknown(withTexts("Rien.", "Bravo {{inconnue}} !"))).toEqual(["unknown-variable:e1"])
  })

  it("une variable existante (référencée par son nom) ne déclenche rien", () => {
    const graph = withTexts("Tu as {{or}}.", "Fin {{ or }}", [variable("v1", "or", "number", 0)])
    expect(codes(graph)).toEqual([])
  })

  it("le nom doit correspondre : une autre variable existante ne suffit pas", () => {
    expect(unknown(withTexts("{{argent}}", null, [variable("v1", "or", "number", 0)]))).toEqual(["unknown-variable:p1"])
  })

  it("un mot-clé ({{si}}, {{fin}}, {{sinon}}…) n'est pas une variable inconnue", () => {
    expect(unknown(withTexts("{{si}} {{sinon}} {{fin}} {{et}} {{ou}} {{non}} {{vrai}} {{faux}}", null))).toEqual([])
  })

  it("texte échappé ou accolade simple : pas une référence", () => {
    expect(unknown(withTexts("\\{{inconnue}} et {inconnue}", null))).toEqual([])
  })

  it("une note n'est pas un texte lu par le lecteur : {{x}} y est ignoré", () => {
    const graph = publishableGraph()
    ;(graph.nodes as Json[]).push({ ...noteNode("note1"), data: { text: "{{inconnue}}" } })
    expect(codes(graph)).toEqual([])
  })

  it("un diagnostic par nœud concerné (page et fin)", () => {
    expect(unknown(withTexts("{{a}}", "{{b}}"))).toEqual(["unknown-variable:e1", "unknown-variable:p1"])
  })
})

// Étape « texte conditionnel » : variables nommées dans `{{si}}` et erreurs de syntaxe / de type du texte
// (docs/STORY-GRAPH.md, « Diagnostics » et « Texte »).
describe("diagnose — texte conditionnel {{si}}", () => {
  const variables = () => [variable("v1", "or", "number", 0), variable("v2", "lanterne", "boolean", false), variable("v3", "nom", "text", "")]
  /** Début → p1 → e1 ; chaque entrée de `pageTexts` est un bloc texte distinct de la page. */
  const withTexts = (pageTexts: string[], endText: string | null = null, vars: Json[] = variables()) =>
    graphOf(
      [
        startNode(),
        pageNode("p1", { blocks: pageTexts.map((text, i) => ({ id: `b${i}`, type: "text", text })) }),
        endNode("e1", { blocks: endText === null ? [] : [{ id: "bf", type: "text", text: endText }] }),
      ],
      [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1")],
      vars,
    )

  it("texte conditionnel correct (si / sinon si / sinon / fin, variables existantes) : aucun diagnostic", () => {
    const graph = withTexts(["Tu as {{si or >= 5}}beaucoup{{sinon si or > 0}}un peu{{sinon}}pas{{fin}} d'or, {{nom}}."], "{{si lanterne}}Clair{{fin}}")
    expect(codes(graph)).toEqual([])
    expect(publishable(graph)).toBe(true)
  })

  it("{{si}} sans {{fin}} : text-syntax-error sur la page, publication refusée", () => {
    const graph = withTexts(["{{si lanterne}}Clair"])
    expect(codes(graph)).toEqual(["text-syntax-error:p1"])
    expect(publishable(graph)).toBe(false)
  })

  it("signale aussi une fin", () => {
    expect(codes(withTexts(["Rien."], "Perdu {{fin}}"))).toEqual(["text-syntax-error:e1"])
  })

  it("erreur de type (comparaison d'ordre sur un texte) : text-syntax-error", () => {
    expect(codes(withTexts(["{{si nom >= 5}}x{{fin}}"]))).toEqual(["text-syntax-error:p1"])
  })

  it("variable inconnue dans une condition : unknown-variable seulement (pas d'erreur de syntaxe)", () => {
    expect(codes(withTexts(["{{si fantome >= 5}}x{{fin}}"]))).toEqual(["unknown-variable:p1"])
  })

  it("les deux diagnostics peuvent coexister sur un même nœud", () => {
    expect(codes(withTexts(["{{fin}}", "{{inconnue}}"]))).toEqual(["text-syntax-error:p1", "unknown-variable:p1"])
  })

  it("un diagnostic par nœud, même avec plusieurs blocs fautifs", () => {
    expect(codes(withTexts(["{{fin}}", "{{sinon}}"]))).toEqual(["text-syntax-error:p1"])
  })

  it("chaque bloc est vérifié seul : un {{si}} dans un bloc ne se ferme pas dans le suivant", () => {
    expect(codes(withTexts(["{{si lanterne}}Début", "Suite{{fin}}"]))).toEqual(["text-syntax-error:p1"])
  })

  it("un si peut couvrir plusieurs paragraphes d'un même bloc", () => {
    expect(codes(withTexts(["{{si lanterne}}Un\n\nDeux{{fin}}"]))).toEqual([])
  })

  it("texte échappé : aucune erreur", () => {
    expect(codes(withTexts(["Écris \\{{si}} et \\{{ ici"]))).toEqual([])
  })

  it("une note n'est pas un texte lu par le lecteur : une erreur de syntaxe y est ignorée", () => {
    const graph = publishableGraph()
    ;(graph.nodes as Json[]).push({ ...noteNode("note1"), data: { text: "{{si" } })
    expect(codes(graph)).toEqual([])
  })
})

describe("diagnose — image-without-alt (ADR 0039)", () => {
  const MEDIA = "0b5c1c0e-6f0a-4d0e-9d57-4f6f3c1d2a11"

  it("signale une image dont le texte alternatif est vide, sur la page", () => {
    expect(codes(graphWithBlocks([imageBlock("b1", MEDIA, "")]))).toEqual(["image-without-alt:p1"])
  })

  it("un texte alternatif fait d'espaces seuls compte comme vide", () => {
    expect(codes(graphWithBlocks([imageBlock("b1", MEDIA, "   ")]))).toEqual(["image-without-alt:p1"])
  })

  it("signale aussi une image sans texte alternatif sur une fin", () => {
    expect(codes(graphWithBlocks([], [imageBlock("b1", MEDIA, "")]))).toEqual(["image-without-alt:e1"])
  })

  it("image avec texte alternatif, sons et « Arrêter l'ambiance » : aucun diagnostic", () => {
    const blocks = [imageBlock("b1", MEDIA, "Un phare"), soundBlock("b2", MEDIA, "ambience", true), stopAmbienceBlock("b3")]
    expect(codes(graphWithBlocks(blocks))).toEqual([])
    expect(publishable(graphWithBlocks(blocks))).toBe(true)
  })

  it("un diagnostic par nœud, même avec plusieurs images fautives", () => {
    expect(codes(graphWithBlocks([imageBlock("b1", MEDIA, ""), imageBlock("b2", MEDIA, " ")]))).toEqual(["image-without-alt:p1"])
  })

  it("bloque la publication", () => {
    expect(publishable(graphWithBlocks([imageBlock("b1", MEDIA, "")]))).toBe(false)
  })
})
