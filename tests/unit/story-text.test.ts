/**
 * Texte des blocs (`@/story/text`) : références `{{nom}}` et texte conditionnel `{{si}}`
 * (docs/STORY-GRAPH.md « Texte : variables et conditions » et « Diagnostics », ADR 0022 et 0038).
 * Contrat : `tokenizeText` (morceaux pour la coloration), `checkText` (erreurs avec position et message),
 * `textVariables` / `renameInText` (couvrent aussi les variables nommées dans les conditions).
 */

import { describe, expect, it } from "vitest"
import { checkText, renameInText, textVariables, tokenizeText } from "@/story/text"

// --------------------------------------------------------------------------- tokenizeText

/** Morceaux sous la forme `[type, texte du morceau]` : lisible, indépendant du calcul des indices. */
const pieces = (text: string) => tokenizeText(text).map((token) => [token.kind, text.slice(token.from, token.to)])

describe("tokenizeText", () => {
  it.each([
    ["texte normal", "Il pleut sur le phare."],
    ["texte vide", ""],
    ["accolades simples", "{nom} et { si } et {{nom}"],
    ["accolades échappées", "Écris \\{{si a}} tel quel, ou \\{{nom}}"],
  ])("%s : aucun morceau", (_label, text) => {
    expect(tokenizeText(text)).toEqual([])
  })

  it("{{nom}} : accolade, variable, accolade (le texte autour n'est pas un morceau)", () => {
    expect(pieces("Bonjour {{nom}} !")).toEqual([
      ["brace", "{{"],
      ["variable", "nom"],
      ["brace", "}}"],
    ])
  })

  it("les espaces ne sont jamais dans un morceau : {{ nom }}", () => {
    expect(pieces("{{ nom }}")).toEqual([
      ["brace", "{{"],
      ["variable", "nom"],
      ["brace", "}}"],
    ])
  })

  it("positions : `from` inclus, `to` exclu, indices dans le texte entier", () => {
    expect(tokenizeText("{{si or >= 5}}x{{fin}}")).toEqual([
      { from: 0, to: 2, kind: "brace" },
      { from: 2, to: 4, kind: "keyword" },
      { from: 5, to: 7, kind: "variable" },
      { from: 8, to: 10, kind: "operator" },
      { from: 11, to: 12, kind: "value" },
      { from: 12, to: 14, kind: "brace" },
      { from: 15, to: 17, kind: "brace" },
      { from: 17, to: 20, kind: "keyword" },
      { from: 20, to: 22, kind: "brace" },
    ])
  })

  it("`sinon si` est un seul mot-clé ; `sinon` et `fin` aussi", () => {
    expect(pieces("{{sinon si or > 0}}a{{sinon}}b{{fin}}").filter(([kind]) => kind === "keyword")).toEqual([
      ["keyword", "sinon si"],
      ["keyword", "sinon"],
      ["keyword", "fin"],
    ])
  })

  it("condition complète : et / ou / non sont des mots-clés, les noms des variables", () => {
    expect(pieces("{{si lanterne et non brisée ou courage >= 3}}")).toEqual([
      ["brace", "{{"],
      ["keyword", "si"],
      ["variable", "lanterne"],
      ["keyword", "et"],
      ["keyword", "non"],
      ["variable", "brisée"],
      ["keyword", "ou"],
      ["variable", "courage"],
      ["operator", ">="],
      ["value", "3"],
      ["brace", "}}"],
    ])
  })

  it.each(["=", "!=", ">=", "<=", ">", "<"])("l'opérateur %s est un morceau `operator`", (op) => {
    expect(pieces(`{{si a ${op} 1}}`)).toContainEqual(["operator", op])
  })

  it.each(["5", "-3", "2.5", "vrai", "faux", '"la clé"'])("la valeur %s est un seul morceau `value`", (value) => {
    expect(pieces(`{{si a = ${value}}}`)).toContainEqual(["value", value])
  })

  it("un nom qui commence comme un mot-clé reste une variable (etoile, finale)", () => {
    expect(pieces("{{si etoile et finale}}")).toEqual([
      ["brace", "{{"],
      ["keyword", "si"],
      ["variable", "etoile"],
      ["keyword", "et"],
      ["variable", "finale"],
      ["brace", "}}"],
    ])
  })

  it("morceaux triés et sans chevauchement sur un texte mêlant logique, échappement et prose", () => {
    const text = "A {{si a}}B \\{{c}} {{nom}}{{sinon si b = \"x\"}}C{{fin}}"
    const tokens = tokenizeText(text)
    expect(tokens.length).toBeGreaterThan(0)
    tokens.forEach((token, index) => {
      expect(token.from).toBeLessThan(token.to)
      if (index > 0) expect(token.from).toBeGreaterThanOrEqual(tokens[index - 1].to)
    })
    // le texte échappé et la prose ne produisent rien
    expect(pieces(text).map(([, piece]) => piece)).not.toContain("c")
  })
})

// --------------------------------------------------------------------------- checkText

const VARIABLES = [
  { name: "courage", type: "number" as const },
  { name: "lanterne", type: "boolean" as const },
  { name: "nom", type: "text" as const },
]

describe("checkText — texte correct", () => {
  it.each([
    ["texte vide", ""],
    ["prose seule", "Il pleut sur le phare."],
    ["référence simple", "Bonjour {{nom}} !"],
    ["accolades simples", "{nom} et { si }"],
    ["échappement, même d'un {{ sans fermeture", "Écris \\{{si}} tel quel, ou \\{{ ici"],
    ["si / sinon si / sinon / fin", "Tu as {{si courage >= 5}}beaucoup{{sinon si courage > 0}}un peu{{sinon}}pas{{fin}} d'or."],
    ["si seul, sans sinon", "{{si lanterne}}La flamme danse.{{fin}}"],
    ["plusieurs sinon si", "{{si courage = 1}}a{{sinon si courage = 2}}b{{sinon si courage = 3}}c{{fin}}"],
    ["et / ou / non", "{{si lanterne et non lanterne ou courage >= 3}}x{{fin}}"],
    [
      "tous les opérateurs et types de valeurs",
      '{{si lanterne = vrai et lanterne != faux et nom != "Mara" et nom = "la clé" et courage < 2.5 et courage > -3 et courage <= 10 et courage = 4}}x{{fin}}',
    ],
    ["imbrication, chaque niveau a son sinon", "{{si lanterne}}A{{si courage > 0}}B{{sinon}}C{{fin}}{{sinon}}D{{fin}}"],
    ["un si qui couvre plusieurs paragraphes", "{{si lanterne}}Premier\n\nSecond{{fin}}"],
  ])("%s : aucune erreur", (_label, text) => {
    expect(checkText(text, VARIABLES)).toEqual([])
  })
})

describe("checkText — erreurs (messages et positions)", () => {
  // `from`/`to` = l'expression `{{…}}` entière ; `occurrence: "last"` vise la dernière du texte.
  it.each([
    ["{{si}} sans {{fin}}", "Tu as {{si courage >= 5}}beaucoup", "{{si courage >= 5}}", "{{si}} sans {{fin}}"],
    ["{{sinon}} orphelin", "Peu {{sinon}} beaucoup", "{{sinon}}", "{{sinon}} sans {{si}}"],
    ["{{sinon si}} orphelin", "Peu {{sinon si courage > 0}} un peu", "{{sinon si courage > 0}}", "{{sinon si}} sans {{si}}"],
    ["{{fin}} orphelin", "Voilà {{fin}}", "{{fin}}", "{{fin}} sans {{si}}"],
    [
      "{{sinon si}} après {{sinon}}",
      "{{si lanterne}}a{{sinon}}b{{sinon si courage > 0}}c{{fin}}",
      "{{sinon si courage > 0}}",
      "{{sinon si}} après {{sinon}}",
    ],
    ["{{sinon}} en double (la 2ᵉ est fautive)", "{{si lanterne}}a{{sinon}}b{{sinon}}c{{fin}}", "{{sinon}}", "{{sinon}} en double", "last"],
    ["{{ sans }} : les deux caractères {{", "Salut {{nom", "{{", "{{ sans }}"],
    ["expression vide", "Un {{ }} vide", "{{ }}", "Expression vide"],
    ["condition manquante", "{{si}}a{{fin}}", "{{si}}", "Condition manquante"],
    ["condition illisible (valeur absente)", "{{si courage >=}}a{{fin}}", "{{si courage >=}}", "Condition illisible"],
    ["expression illisible hors condition", "Un {{courage nom}} ici", "{{courage nom}}", "Expression illisible"],
  ] as [string, string, string, string, "last"?][])("%s", (_label, text, expression, message, occurrence) => {
    const from = occurrence === "last" ? text.lastIndexOf(expression) : text.indexOf(expression)
    expect(checkText(text, VARIABLES)).toEqual([{ from, to: from + expression.length, message }])
  })

  it("si imbriqué non fermé : le fin ferme le si le plus proche, l'extérieur est signalé", () => {
    const text = "{{si lanterne}}{{si courage > 0}}a{{fin}}"
    expect(checkText(text, VARIABLES)).toEqual([{ from: 0, to: "{{si lanterne}}".length, message: "{{si}} sans {{fin}}" }])
  })

  it("plusieurs erreurs : une entrée par expression fautive, dans l'ordre du texte", () => {
    const text = "A {{fin}} B {{sinon}}"
    expect(checkText(text, VARIABLES)).toEqual([
      { from: 2, to: 9, message: "{{fin}} sans {{si}}" },
      { from: 12, to: 21, message: "{{sinon}} sans {{si}}" },
    ])
  })

  it("un si ne se ferme pas dans un autre bloc : le texte d'un bloc est vérifié seul", () => {
    expect(checkText("{{si lanterne}}Début", VARIABLES)).toHaveLength(1)
    expect(checkText("Suite{{fin}}", VARIABLES)).toHaveLength(1)
  })
})

describe("checkText — variables et types", () => {
  it("{{nom}} d'une variable inconnue : « Variable inconnue : nom », sur l'expression entière", () => {
    const text = "Tu as {{or}}."
    expect(checkText(text, VARIABLES)).toEqual([{ from: 6, to: 12, message: "Variable inconnue : or" }])
  })

  it("variable inconnue dans une condition : l'expression `{{si …}}` est signalée", () => {
    const text = "{{si or >= 5}}a{{fin}}"
    expect(checkText(text, VARIABLES)).toEqual([{ from: 0, to: "{{si or >= 5}}".length, message: "Variable inconnue : or" }])
  })

  it.each([
    ["comparaison d'ordre sur un texte", "{{si nom >= 5}}a{{fin}}", "« nom » n'est pas un nombre"],
    ["comparaison d'ordre sur un oui-non", "{{si lanterne > 1}}a{{fin}}", "« lanterne » n'est pas un nombre"],
    ["variable seule non booléenne", "{{si courage}}a{{fin}}", "« courage » n'est pas un oui-non"],
    ["non devant une variable non booléenne", "{{si non nom}}a{{fin}}", "« nom » n'est pas un oui-non"],
    ["nombre comparé à un texte", '{{si courage = "dix"}}a{{fin}}', "« courage » attend un nombre"],
    ["oui-non comparé à un nombre", "{{si lanterne = 5}}a{{fin}}", "« lanterne » attend un oui-non"],
    ["texte comparé à un oui-non", "{{si nom = vrai}}a{{fin}}", "« nom » attend un texte"],
    ["condition d'un sinon si", "{{si lanterne}}a{{sinon si courage = vrai}}b{{fin}}", "« courage » attend un nombre"],
  ])("%s", (_label, text, message) => {
    const result = checkText(text, VARIABLES)
    expect(result).toHaveLength(1)
    expect(result[0].message).toBe(message)
  })
})

// --------------------------------------------------------------------------- textVariables

describe("textVariables", () => {
  it("renvoie le nom référencé par {{nom}}", () => {
    expect(textVariables("Bonjour {{nom}} !")).toEqual(["nom"])
  })

  it("texte sans référence (ou vide) : aucun nom", () => {
    expect(textVariables("")).toEqual([])
    expect(textVariables("Il pleut sur le phare.")).toEqual([])
  })

  it("sans doublon, dans l'ordre de première apparition", () => {
    expect(textVariables("{{b}} puis {{a}} puis {{b}} et {{c}}")).toEqual(["b", "a", "c"])
  })

  it("tolère les espaces autour du nom : {{ nom }}", () => {
    expect(textVariables("Salut {{ nom }} et {{  or}}")).toEqual(["nom", "or"])
  })

  it("lit aussi les références réparties sur plusieurs lignes", () => {
    expect(textVariables("Ligne 1 {{a}}\n\nLigne 2 {{b}}")).toEqual(["a", "b"])
  })

  it("ignore une référence échappée \\{{nom}} (texte littéral)", () => {
    expect(textVariables("Écris \\{{nom}} tel quel")).toEqual([])
    expect(textVariables("\\{{a}} mais {{b}}")).toEqual(["b"])
  })

  it("ignore les accolades simples", () => {
    expect(textVariables("{nom} et { nom } et {{nom}")).toEqual([])
  })

  it.each(["si", "sinon", "fin", "et", "ou", "non", "vrai", "faux"])("ignore le mot-clé {{%s}}", (keyword) => {
    expect(textVariables(`avant {{${keyword}}} après`)).toEqual([])
  })

  it("ignore tout contenu qui n'est ni un nom seul ni une condition ({{a b}}, {{}})", () => {
    expect(textVariables("{{a b}} {{}}")).toEqual([])
  })

  it("une variable nommée comme le début d'un mot-clé reste une variable (finale, sinon2)", () => {
    expect(textVariables("{{finale}} {{sinon2}}")).toEqual(["finale", "sinon2"])
  })

  it("lit les variables nommées dans une condition ({{si}} et {{sinon si}}), pas les mots-clés", () => {
    expect(textVariables("{{si or >= 5}}beaucoup{{sinon si courage > 0}}un peu{{sinon}}pas{{fin}}")).toEqual(["or", "courage"])
    expect(textVariables("{{si lanterne et non brisée ou courage >= 3}}x{{fin}}")).toEqual(["lanterne", "brisée", "courage"])
  })

  it("une valeur « texte » ou vrai / faux n'est jamais un nom", () => {
    expect(textVariables('{{si nom = "or" et lanterne = vrai}}x{{fin}}')).toEqual(["nom", "lanterne"])
  })

  it("mélange : références simples et conditions, sans doublon, dans l'ordre d'apparition", () => {
    expect(textVariables("Tu as {{si or >= 5}}beaucoup{{sinon}}peu{{fin}} d'{{or}}, {{nom}}.")).toEqual(["or", "nom"])
  })

  it("une condition échappée n'est pas lue", () => {
    expect(textVariables("\\{{si or >= 5}} puis {{si courage}}x{{fin}}")).toEqual(["courage"])
  })
})

// --------------------------------------------------------------------------- renameInText

describe("renameInText", () => {
  it("remplace {{ancien}} par {{nouveau}}", () => {
    expect(renameInText("Bonjour {{ancien}} !", "ancien", "nouveau")).toBe("Bonjour {{nouveau}} !")
  })

  it("remplace chaque occurrence", () => {
    expect(renameInText("{{a}} et {{a}}\n{{a}}", "a", "b")).toBe("{{b}} et {{b}}\n{{b}}")
  })

  it("remplace aussi les occurrences avec espaces internes, réécrites sans espaces", () => {
    expect(renameInText("{{ ancien }} / {{ancien }} / {{  ancien}}", "ancien", "nouveau")).toBe(
      "{{nouveau}} / {{nouveau}} / {{nouveau}}",
    )
  })

  it("ne touche pas aux autres variables, même de nom proche", () => {
    expect(renameInText("{{or}} {{or2}} {{xor}} {{ancien}}", "or", "gold")).toBe("{{gold}} {{or2}} {{xor}} {{ancien}}")
  })

  it("ne touche pas au texte échappé \\{{ancien}}", () => {
    expect(renameInText("\\{{ancien}} et {{ancien}}", "ancien", "nouveau")).toBe("\\{{ancien}} et {{nouveau}}")
  })

  it("ne touche pas au mot nu hors accolades, ni aux accolades simples", () => {
    expect(renameInText("ancien {ancien} ancien", "ancien", "nouveau")).toBe("ancien {ancien} ancien")
  })

  it("texte sans la variable : rendu identique", () => {
    expect(renameInText("Rien à voir {{autre}}", "ancien", "nouveau")).toBe("Rien à voir {{autre}}")
    expect(renameInText("", "ancien", "nouveau")).toBe("")
  })

  it("réécrit le nom dans les conditions {{si}} et {{sinon si}}", () => {
    expect(renameInText("{{si or >= 5}}beaucoup{{sinon si or > 0}}un peu{{sinon}}pas{{fin}}", "or", "gold")).toBe(
      "{{si gold >= 5}}beaucoup{{sinon si gold > 0}}un peu{{sinon}}pas{{fin}}",
    )
  })

  it("garde le reste de l'expression intact (mots-clés, opérateurs, espacement, autres variables)", () => {
    expect(renameInText("{{si lanterne et non brisée ou  courage   >= 3}}x{{fin}}", "courage", "bravoure")).toBe(
      "{{si lanterne et non brisée ou  bravoure   >= 3}}x{{fin}}",
    )
  })

  it("ne prend jamais un mot-clé, une valeur « texte » ou un nom proche pour la variable", () => {
    expect(renameInText('{{si nom = "or" et or2 > 1 et or > 2}}x{{fin}}', "or", "gold")).toBe(
      '{{si nom = "or" et or2 > 1 et gold > 2}}x{{fin}}',
    )
  })

  it("une condition échappée n'est pas réécrite", () => {
    expect(renameInText("\\{{si or >= 5}} et {{si or >= 5}}x{{fin}}", "or", "gold")).toBe(
      "\\{{si or >= 5}} et {{si gold >= 5}}x{{fin}}",
    )
  })
})
