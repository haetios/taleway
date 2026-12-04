/**
 * Texte des blocs (`@/story/text`) : références de variables `{{nom}}` (docs/STORY-GRAPH.md, section « Texte »).
 * Étape « panneau latéral » : seules les références simples `{{nom}}` sont exploitées ; les formes `{{si …}}`
 * (étape suivante) ne sont jamais prises pour des noms de variables.
 */

import { describe, expect, it } from "vitest"
import { renameInText, textVariables } from "@/story/text"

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

  it("ignore tout contenu qui n'est pas un nom seul ({{si or >= 5}}, {{a b}}, {{}})", () => {
    expect(textVariables("{{si or >= 5}}beaucoup{{sinon si or > 0}}un peu{{sinon}}pas{{fin}}")).toEqual([])
    expect(textVariables("{{a b}} {{}}")).toEqual([])
  })

  it("une variable nommée comme le début d'un mot-clé reste une variable (finale, sinon2)", () => {
    expect(textVariables("{{finale}} {{sinon2}}")).toEqual(["finale", "sinon2"])
  })

  it("mélange : les références simples sont lues, les blocs {{si}} ignorés", () => {
    expect(textVariables("Tu as {{si or >= 5}}beaucoup{{sinon}}peu{{fin}} d'{{or}}, {{nom}}.")).toEqual(["or", "nom"])
  })
})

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
})
