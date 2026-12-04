/**
 * `renderText` (`@/story/text`) — texte tel que le LECTEUR le voit (décisions PO 2026-12-04, ADR 0022 et 0038,
 * docs/STORY-GRAPH.md « Texte : variables et conditions ») : références `{{nom}}` remplacées par leur valeur,
 * `{{si}}…{{sinon si}}…{{sinon}}…{{fin}}` évalués, `\{{` littéral. Le texte non choisi ne doit plus apparaître
 * dans le résultat (le lecteur ne reçoit jamais les branches non prises).
 */

import { describe, expect, it } from "vitest"
import { renderText } from "@/story/text"
import type { Variable } from "@/story/format"
import { variable } from "../helpers/story-graph"

const VARIABLES = [
  variable("v_or", "or", "number", 0),
  variable("v_lanterne", "lanterne", "boolean", false),
  variable("v_brisee", "brisée", "boolean", false),
  variable("v_nom", "nom", "text", ""),
] as unknown as Variable[]

/** Rend `text` avec les valeurs données (par nom, plus lisible ; traduites en ids). */
function render(text: string, values: { or?: number; lanterne?: boolean; brisée?: boolean; nom?: string } = {}) {
  return renderText(text, VARIABLES, {
    v_or: values.or ?? 0,
    v_lanterne: values.lanterne ?? false,
    v_brisee: values.brisée ?? false,
    v_nom: values.nom ?? "",
  })
}

describe("renderText — texte simple et références", () => {
  it.each([
    ["texte vide", ""],
    ["prose seule", "Il pleut sur le phare."],
    ["accolades simples", "{nom} et { si }"],
    ["sauts de ligne conservés", "Premier\n\nSecond"],
  ])("%s : inchangé", (_label, text) => {
    expect(render(text)).toBe(text)
  })

  it("{{nom}} : nombre en chiffres, texte tel quel", () => {
    expect(render("Tu as {{or}} pièces, {{nom}}.", { or: 12, nom: "Mara" })).toBe("Tu as 12 pièces, Mara.")
    expect(render("{{or}}", { or: 2.5 })).toBe("2.5")
    expect(render("{{or}}", { or: -3 })).toBe("-3")
  })

  it("{{nom}} d'un booléen : « oui » / « non »", () => {
    expect(render("Lanterne : {{lanterne}}.", { lanterne: true })).toBe("Lanterne : oui.")
    expect(render("Lanterne : {{lanterne}}.", { lanterne: false })).toBe("Lanterne : non.")
  })

  it("espaces tolérés dans l'expression, plusieurs références dans un texte", () => {
    expect(render("{{ or }} / {{or}}", { or: 4 })).toBe("4 / 4")
  })

  it("\\{{ est littéral : affiché comme {{, sans évaluer l'expression", () => {
    expect(render("Écris \\{{nom}} tel quel.", { nom: "Mara" })).toBe("Écris {{nom}} tel quel.")
  })
})

describe("renderText — {{si}} / {{sinon si}} / {{sinon}} / {{fin}}", () => {
  const text = "Tu as {{si or >= 5}}beaucoup{{sinon si or > 0}}un peu{{sinon}}pas{{fin}} d'or."

  it.each([
    [10, "Tu as beaucoup d'or."],
    [5, "Tu as beaucoup d'or."],
    [3, "Tu as un peu d'or."],
    [0, "Tu as pas d'or."],
  ])("or = %i : seule la branche choisie reste", (or, expected) => {
    expect(render(text, { or })).toBe(expected)
  })

  it("si sans sinon : texte retiré quand la condition est fausse", () => {
    expect(render("A{{si lanterne}}B{{fin}}C", { lanterne: true })).toBe("ABC")
    expect(render("A{{si lanterne}}B{{fin}}C", { lanterne: false })).toBe("AC")
  })

  it("un si peut couvrir plusieurs paragraphes", () => {
    expect(render("{{si lanterne}}Premier\n\nSecond{{fin}}", { lanterne: true })).toBe("Premier\n\nSecond")
    expect(render("{{si lanterne}}Premier\n\nSecond{{fin}}", { lanterne: false })).toBe("")
  })

  it("imbrication : chaque niveau a son sinon", () => {
    const nested = "{{si lanterne}}A{{si or > 0}}B{{sinon}}C{{fin}}{{sinon}}D{{fin}}"
    expect(render(nested, { lanterne: true, or: 1 })).toBe("AB")
    expect(render(nested, { lanterne: true, or: 0 })).toBe("AC")
    expect(render(nested, { lanterne: false, or: 1 })).toBe("D")
  })

  it("une référence dans une branche est rendue, celle d'une branche non choisie disparaît avec elle", () => {
    expect(render("{{si lanterne}}Bonjour {{nom}}{{sinon}}Qui est là ?{{fin}}", { lanterne: true, nom: "Mara" })).toBe("Bonjour Mara")
    expect(render("{{si lanterne}}Bonjour {{nom}}{{sinon}}Qui est là ?{{fin}}", { lanterne: false, nom: "Mara" })).toBe("Qui est là ?")
  })

  describe("conditions", () => {
    // [condition, valeurs, attendu] : `x` s'affiche quand la condition est vraie
    it.each<[string, Parameters<typeof render>[1], boolean]>([
      ["lanterne", { lanterne: true }, true],
      ["lanterne", { lanterne: false }, false],
      ["non lanterne", { lanterne: false }, true],
      ["non lanterne", { lanterne: true }, false],
      ["lanterne = vrai", { lanterne: true }, true],
      ["lanterne = faux", { lanterne: true }, false],
      ["lanterne != faux", { lanterne: true }, true],
      ["or = 3", { or: 3 }, true],
      ["or = 3", { or: 4 }, false],
      ["or != 3", { or: 4 }, true],
      ["or >= 3", { or: 3 }, true],
      ["or > 3", { or: 3 }, false],
      ["or <= 3", { or: 3 }, true],
      ["or < 3", { or: 3 }, false],
      ["or > -1", { or: 0 }, true],
      ["or >= 2.5", { or: 2.5 }, true],
      ['nom = "la clé"', { nom: "la clé" }, true],
      ['nom = "la clé"', { nom: "autre" }, false],
      ['nom != "Mara"', { nom: "Iris" }, true],
      // et : tous les termes ; ou : un groupe suffit ; pas de parenthèses (OU de groupes ET)
      ["lanterne et or >= 2", { lanterne: true, or: 2 }, true],
      ["lanterne et or >= 2", { lanterne: true, or: 1 }, false],
      ["lanterne et non brisée", { lanterne: true, brisée: true }, false],
      ["lanterne et non brisée ou or >= 3", { lanterne: true, brisée: true, or: 3 }, true],
      ["lanterne et non brisée ou or >= 3", { lanterne: true, brisée: true, or: 2 }, false],
    ])("{{si %s}} avec %j → texte %s", (condition, values, shown) => {
      expect(render(`{{si ${condition}}}x{{fin}}`, values)).toBe(shown ? "x" : "")
    })
  })
})

describe("renderText — bloc en erreur (ne doit pas arriver sur une histoire publiée)", () => {
  it.each([
    ["{{si}} sans {{fin}}", "Avant {{si lanterne}}milieu", "Avant milieu"],
    ["variable inconnue", "Salut {{inconnue}} !", "Salut  !"],
    ["{{fin}} orphelin", "A{{fin}}B", "AB"],
    ["condition illisible", "A{{si or >=}}B{{fin}}C", "ABC"],
  ])("%s : toutes les expressions {{…}} sont retirées, le reste du texte est gardé", (_label, text, expected) => {
    expect(render(text, { lanterne: true, or: 9 })).toBe(expected)
  })

  it("une expression valide du même bloc est retirée aussi (le bloc est illisible dans son ensemble)", () => {
    expect(render("Bonjour {{nom}} {{si lanterne}}x", { nom: "Mara", lanterne: true })).toBe("Bonjour  x")
  })
})
