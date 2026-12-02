/**
 * Parseur de la recherche du catalogue (`?q=`) — DESIGN.md §5 « Accueil — catalogue ».
 * Syntaxe : `@pseudo` → auteur ; `:catégorie` → catégorie (libellé français sans accent, avec accent
 * ou clé, insensible à la casse) ; le reste → titre. Un `:mot` qui n'est pas une catégorie reste du titre.
 *
 * Règles choisies pour les cas non tranchés par la spec (signalées au PO) :
 * - seuls les jetons qui COMMENCENT par `@` / `:` sont spéciaux (`jean@mail` reste du titre) ;
 * - plusieurs `@pseudo` ou plusieurs `:catégorie` → le DERNIER gagne, les précédents sont ignorés ;
 * - `@` seul = auteur vide → champ absent (et pas recopié dans le titre) ;
 * - le pseudo est conservé tel que saisi (l'API compare sans tenir compte de la casse) ;
 * - `withCategory` retire TOUS les jetons de catégorie et ajoute le nouveau EN FIN de recherche.
 */

import { describe, expect, it } from "vitest"
import { parseSearchQuery, withCategory } from "@/lib/search-query"

/** Clé de catégorie (StoryCategories) → jeton écrit par withCategory (libellé FR sans accent). */
const TOKENS = {
    romance: "romance",
    horror: "horreur",
    adventure: "aventure",
    sci_fi: "science-fiction",
    historical: "historique",
    detective: "enquete",
    fantasy: "fantasy",
} as const

type Category = keyof typeof TOKENS
const CATEGORIES = Object.keys(TOKENS) as Category[]

describe("parseSearchQuery — titre", () => {
    it("recherche vide ou blanche → aucun champ", () => {
        expect(parseSearchQuery("")).toEqual({})
        expect(parseSearchQuery("   ")).toEqual({})
    })

    it("texte simple → titre, espaces superflus normalisés", () => {
        expect(parseSearchQuery("dragon")).toEqual({ title: "dragon" })
        expect(parseSearchQuery("  le   dragon  rouge ")).toEqual({ title: "le dragon rouge" })
    })

    it("un `@` ou `:` au milieu d'un mot ne déclenche rien (reste du titre)", () => {
        expect(parseSearchQuery("jean@mail dragon:horreur")).toEqual({ title: "jean@mail dragon:horreur" })
    })

    it("un `:mot` qui n'est pas une catégorie reste du texte de titre", () => {
        expect(parseSearchQuery(":pouet dragon")).toEqual({ title: ":pouet dragon" })
    })
})

describe("parseSearchQuery — @auteur", () => {
    it("`@pseudo` → auteur, sans le @", () => {
        expect(parseSearchQuery("@mae")).toEqual({ author: "mae" })
    })

    it("le pseudo est conservé tel que saisi (casse comprise)", () => {
        expect(parseSearchQuery("@Mae_42")).toEqual({ author: "Mae_42" })
    })

    it("`@` seul → pas d'auteur (champ absent si vide)", () => {
        expect(parseSearchQuery("@")).toEqual({})
        expect(parseSearchQuery("dragon @")).toEqual({ title: "dragon" })
    })

    it("plusieurs `@` : le dernier gagne", () => {
        expect(parseSearchQuery("@alice dragon @bob")).toEqual({ title: "dragon", author: "bob" })
    })
})

describe("parseSearchQuery — :catégorie", () => {
    it.each([
        // libellés français sans accent
        [":romance", "romance"],
        [":horreur", "horror"],
        [":aventure", "adventure"],
        [":science-fiction", "sci_fi"],
        [":historique", "historical"],
        [":enquete", "detective"],
        [":fantasy", "fantasy"],
        // avec accent et insensible à la casse
        [":enquête", "detective"],
        [":Enquête", "detective"],
        [":HORREUR", "horror"],
        [":Science-Fiction", "sci_fi"],
        // clés de StoryCategories
        [":horror", "horror"],
        [":adventure", "adventure"],
        [":sci_fi", "sci_fi"],
        [":historical", "historical"],
        [":detective", "detective"],
    ])("`%s` → %s", (q, category) => {
        expect(parseSearchQuery(q)).toEqual({ category })
    })

    it("plusieurs catégories : la dernière gagne", () => {
        expect(parseSearchQuery(":horreur dragon :romance")).toEqual({ title: "dragon", category: "romance" })
    })
})

describe("parseSearchQuery — combinaison", () => {
    it("titre, auteur et catégorie dans n'importe quel ordre", () => {
        expect(parseSearchQuery("  le :horreur  dragon @mae rouge ")).toEqual({
            title: "le dragon rouge",
            author: "mae",
            category: "horror",
        })
    })
})

describe("withCategory", () => {
    it.each(CATEGORIES)("écrit le libellé français sans accent pour %s", (category) => {
        expect(withCategory("", category)).toBe(`:${TOKENS[category]}`)
    })

    it("ajoute la catégorie à une recherche sans catégorie (en fin)", () => {
        expect(withCategory("dragon", "horror")).toBe("dragon :horreur")
    })

    it("remplace la catégorie existante en conservant le reste", () => {
        expect(withCategory("dragon :romance", "horror")).toBe("dragon :horreur")
    })

    it("remplace une catégorie écrite sous une autre forme (accent, casse, clé)", () => {
        expect(withCategory("dragon :Enquête", "romance")).toBe("dragon :romance")
        expect(withCategory(":sci_fi dragon", "fantasy")).toBe("dragon :fantasy")
    })

    // Règle choisie : le nouveau jeton va toujours en fin de recherche
    it("conserve @auteur et le titre, le nouveau jeton étant placé en fin", () => {
        expect(withCategory("@mae :romance dragon", "fantasy")).toBe("@mae dragon :fantasy")
    })

    it("retire tous les jetons de catégorie quand plusieurs sont présents", () => {
        expect(withCategory(":horreur dragon :romance", "fantasy")).toBe("dragon :fantasy")
        expect(withCategory(":horreur dragon :romance", null)).toBe("dragon")
    })

    it("null retire la catégorie (« Toutes »)", () => {
        expect(withCategory("dragon :horreur @mae", null)).toBe("dragon @mae")
        expect(withCategory(":horreur", null)).toBe("")
    })

    it("un `:mot` qui n'est pas une catégorie est conservé", () => {
        expect(withCategory(":pouet dragon", "horror")).toBe(":pouet dragon :horreur")
        expect(withCategory(":pouet dragon", null)).toBe(":pouet dragon")
    })

    it("normalise les espaces superflus", () => {
        expect(withCategory("  dragon   rouge ", null)).toBe("dragon rouge")
        expect(withCategory("  dragon   rouge ", "horror")).toBe("dragon rouge :horreur")
        expect(withCategory("", null)).toBe("")
    })

    it.each(CATEGORIES)("aller-retour : parseSearchQuery relit la catégorie %s écrite par withCategory", (category) => {
        expect(parseSearchQuery(withCategory("dragon @mae", category))).toEqual({
            title: "dragon",
            author: "mae",
            category,
        })
    })
})
