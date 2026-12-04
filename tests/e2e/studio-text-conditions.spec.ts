/**
 * Studio, étape « texte conditionnel {{si}} » (demande PO : « le texte conditionnel `{{si}}` dans les blocs de texte
 * (ADR 0022, 0030) … comment le panneau aide-t-il à écrire un `{{si}}` ? Lorsque l'auteur écrit "{{", ça met
 * automatiquement "}}" ET le curseur se met au milieu des accolades. Aussi, quand l'auteur tape une lettre, il y a une
 * autocomplétion … pour les variables et les conditions (if/si, else/sinon, end/fin). Comment bien visualiser les
 * conditions et les variables dans les paragraphes ? … » ; décisions PO 2026-12-04 : ADR 0038, docs/DESIGN.md
 * « Étape texte conditionnel », docs/STORY-GRAPH.md « Texte »).
 * Périmètre : le champ « Paragraphe 1 » du panneau (accolades automatiques, liste de suggestions, coloration, erreurs,
 * alerte du nœud, renommage d'une variable). La syntaxe elle-même (messages, positions) est testée en unitaire.
 * Chaque test crée son utilisateur et une histoire (quota de création : 10 histoires/h/utilisateur).
 */

import { expect, test, type Locator, type Page } from "@playwright/test"
import { choiceEdge, endNode, graphOf, nextEdge, pageNode, startNode, variable, type Json } from "../helpers/story-graph"
import { login, runId } from "./helpers/auth"
import { at, field, nodeById, dataOf, panelButton, panelOf, railButton, storedFull, type Stored } from "./helpers/panel"
import { alertBadge, canvasOf, createDraft, openCanvas, selectNode } from "./helpers/studio"

test.use({ viewport: { width: 1600, height: 900 } })

const PAGE = "Page Le phare"

/** Variables de la fixture : un nombre, un oui-non, un texte, et un nom accentué (filtre sans accents). */
const variables = (): Json[] => [
    variable("v1", "courage", "number", 0),
    variable("v2", "lanterne", "boolean", false),
    variable("v3", "nom", "text", ""),
    variable("v4", "éclat", "number", 0),
]

/** Début → « Le phare » (un paragraphe : `text`) → « La fin », nœuds espacés : aucune alerte si le texte est correct. */
const story = (text: string, vars: Json[] = variables()): Json =>
    graphOf(
        [
            at(startNode(), 0, 0),
            at(pageNode("p1", { title: "Le phare", blocks: [{ id: "b1", type: "text", text }] }), 450, 0),
            at(endNode("e1", { title: "La fin" }), 900, 0),
        ],
        [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1", { label: "Continuer" })],
        vars,
    )

/** Connecte un auteur, ouvre le canevas de l'histoire et sélectionne la page (panneau « Élément » affiché). */
async function openPage(page: Page, text = "Du texte.", vars?: Json[]) {
    await login(page)
    const slug = await createDraft(page.request, `Texte ${runId()}`, { graph: story(text, vars) })
    await openCanvas(page, slug)
    await selectNode(page, PAGE)
    await expect(panelOf(page).getByRole("heading", { level: 2, name: "Le phare", exact: true })).toBeVisible()
    return slug
}

const paragraph = (page: Page) => field(page, "Paragraphe 1")
/** Vide le paragraphe (focus compris) pour repartir d'un champ propre. */
async function clear(page: Page) {
    await paragraph(page).fill("")
    await expect(paragraph(page)).toBeFocused()
}
/** Frappe touche par touche (déclenche les comportements d'édition, contrairement à `fill`). */
const type = (page: Page, text: string) => page.keyboard.type(text, { delay: 25 })
const caret = (page: Page) => paragraph(page).evaluate((el) => (el as HTMLTextAreaElement).selectionStart)

/** Liste de suggestions (posée sous le curseur : cherchée dans toute la page). */
const suggestions = (page: Page) => page.getByRole("listbox", { name: "Suggestions" })
/** Détails affichés dans une option : « Mot-clé » ou « Variable · nombre / oui-non / texte ». */
const KEYWORD = "Mot-clé"
const variableOfType = (type: "nombre" | "oui-non" | "texte") => `Variable\\s*·\\s*${type}`
/** Option dont le texte commence par `label`, suivi du détail (le libellé « si » ne doit pas attraper « sinon si »). */
const option = (page: Page, label: string, detail: string) =>
    suggestions(page)
        .getByRole("option")
        .filter({ hasText: new RegExp(`^\\s*${label}\\s*[·:()—–-]*\\s*${detail}`) })

/** Attend (poll) qu'une valeur lue dans le graphe stocké atteigne l'attendu (sauvegarde automatique différée). */
const stored = (page: Page, slug: string, pick: (graph: Stored) => unknown) =>
    expect.poll(async () => pick(await storedFull(page.request, slug)), { timeout: 15_000 })
const storedText = (graph: Stored) => ((dataOf(nodeById(graph, "p1")).blocks as Json[])[0] as Json).text

/** Couleur calculée (n'importe quel format CSS) convertie en [r, g, b] sRGB via un canvas. */
function rgbOf(locator: Locator, property: "color" | "textDecorationColor") {
    return locator.first().evaluate((el, prop) => {
        const context = document.createElement("canvas").getContext("2d")!
        const css = getComputedStyle(el)[prop]
        context.fillStyle = "#010203" // sentinelle : si le format n'est pas compris, le canvas la garde (échec explicite)
        context.fillStyle = css
        if (context.fillStyle === "#010203") throw new Error(`couleur CSS non convertible : ${css}`)
        context.fillRect(0, 0, 1, 1)
        return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3))
    }, property)
}
const isRed = ([r, g, b]: number[]) => r > 170 && g < 110 && b < 110

// ---------------------------------------------------------------------------------------------------------
// Accolades automatiques
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — texte conditionnel : accolades automatiques", () => {
    test("taper « {{ » donne « {{}} » avec le curseur au milieu", async ({ page }) => {
        await openPage(page)
        await clear(page)

        await type(page, "{{")

        await expect(paragraph(page)).toHaveValue("{{}}")
        await expect.poll(() => caret(page)).toBe(2)
    })

    test("après un antislash (\\{{ = accolades littérales), pas de fermeture automatique ; ailleurs dans le champ elle reste active", async ({ page }) => {
        await openPage(page)
        await clear(page)

        await type(page, "\\{{")
        await expect(paragraph(page)).toHaveValue("\\{{")
        await expect.poll(() => caret(page)).toBe(3)

        // Contrôle : la fermeture automatique fonctionne bien sur un `{{` sans antislash du même champ
        await type(page, " {{")
        await expect(paragraph(page)).toHaveValue("\\{{ {{}}")
        await expect.poll(() => caret(page)).toBe(6)
    })

    test("taper « }} » devant « }} » passe par-dessus au lieu d'en ajouter", async ({ page }) => {
        await openPage(page)
        await clear(page)

        // Les accolades fermantes existent déjà (fermeture automatique) : « }} » doit les traverser
        await type(page, "{{5")
        await expect(paragraph(page)).toHaveValue("{{5}}")
        await expect.poll(() => caret(page)).toBe(3)

        await type(page, "}}")

        await expect(paragraph(page)).toHaveValue("{{5}}")
        await expect.poll(() => caret(page)).toBe(5)
        await type(page, "x")
        await expect(paragraph(page)).toHaveValue("{{5}}x")
    })

    test("Retour arrière : dans « {{5| }} » il efface le 5 ; dans « {{|}} » vide il efface les quatre accolades", async ({ page }) => {
        await openPage(page)
        await clear(page)
        await type(page, "Salut {{5")
        await expect(paragraph(page)).toHaveValue("Salut {{5}}")

        await page.keyboard.press("Backspace")
        await expect(paragraph(page)).toHaveValue("Salut {{}}")

        await page.keyboard.press("Backspace")
        await expect(paragraph(page)).toHaveValue("Salut ")
    })

    test("« {{ » tapé sur un texte sélectionné : le texte est gardé après « {{|}} » ; choisir « si » met « {{fin}} » après lui", async ({ page }) => {
        await openPage(page, "Le phare brille")
        await paragraph(page).evaluate((el) => {
            const input = el as HTMLTextAreaElement
            input.focus()
            input.setSelectionRange(9, 15) // « brille »
        })

        await type(page, "{{")
        await expect(paragraph(page)).toHaveValue("Le phare {{}}brille")
        await expect.poll(() => caret(page)).toBe(11)

        await type(page, "si")
        await expect(option(page, "si", KEYWORD)).toBeVisible()
        await page.keyboard.press("Enter")

        await expect(paragraph(page)).toHaveValue("Le phare {{si }}brille{{fin}}")
        await expect.poll(() => caret(page)).toBe(14)
    })

    // Régression : la sélection d'un `{{` abandonné (Retour arrière) ne doit pas compter pour le `{{` suivant.
    test("sélection entourée puis abandonnée (Retour arrière) : un nouveau « {{si » en début de texte ne reprend pas le texte, « {{fin}} » vient juste après", async ({ page }) => {
        await openPage(page, "abc")
        await paragraph(page).evaluate((el) => {
            const input = el as HTMLTextAreaElement
            input.focus()
            input.setSelectionRange(0, 3)
        })
        await type(page, "{{")
        await expect(paragraph(page)).toHaveValue("{{}}abc")

        await page.keyboard.press("Backspace")
        await expect(paragraph(page)).toHaveValue("abc")
        await paragraph(page).evaluate((el) => (el as HTMLTextAreaElement).setSelectionRange(0, 0))

        await type(page, "{{")
        await expect(paragraph(page)).toHaveValue("{{}}abc")
        await type(page, "si")
        await expect(option(page, "si", KEYWORD)).toBeVisible()
        await page.keyboard.press("Enter")

        await expect(paragraph(page)).toHaveValue("{{si }}{{fin}}abc")
    })
})

// ---------------------------------------------------------------------------------------------------------
// Autocomplétion
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — texte conditionnel : autocomplétion", () => {
    test("le paragraphe annonce une liste de suggestions (aria-autocomplete)", async ({ page }) => {
        await openPage(page)

        await expect(paragraph(page)).toHaveAttribute("aria-autocomplete", "list")
    })

    test("dès la première lettre entre accolades : les variables (avec leur type) puis les mots-clés", async ({ page }) => {
        await openPage(page)
        await clear(page)

        await type(page, "{{n")

        await expect(suggestions(page)).toBeVisible()
        await expect(suggestions(page).getByRole("option")).toHaveCount(2)
        await expect(option(page, "nom", variableOfType("texte"))).toBeVisible()
        await expect(option(page, "non", KEYWORD)).toBeVisible()
        await expect(suggestions(page).getByRole("option").nth(0)).toHaveText(/^\s*nom/)
        await expect(suggestions(page).getByRole("option").nth(1)).toHaveText(/^\s*non/)
    })

    test("type affiché pour une variable nombre et pour une variable oui-non ; le champ pointe l'option active", async ({ page }) => {
        await openPage(page)
        await clear(page)

        await type(page, "{{c")
        await expect(option(page, "courage", variableOfType("nombre"))).toBeVisible()
        await expect(paragraph(page)).toHaveAttribute("aria-activedescendant", /.+/)

        await clear(page)
        await type(page, "{{l")
        await expect(option(page, "lanterne", variableOfType("oui-non"))).toBeVisible()
    })

    test("le filtre ignore la casse et les accents : « ECL » propose « éclat »", async ({ page }) => {
        await openPage(page)
        await clear(page)

        await type(page, "{{ECL")

        await expect(option(page, "éclat", variableOfType("nombre"))).toBeVisible()
    })

    test("les alias anglais proposent le mot français (if → si, else → sinon, end → fin, and → et, or → ou, not → non, true → vrai, false → faux, else if → sinon si)", async ({ page }) => {
        await openPage(page)
        const aliases: [string, string][] = [
            ["if", "si"],
            ["else", "sinon"],
            ["end", "fin"],
            ["and", "et"],
            ["or", "ou"],
            ["not", "non"],
            ["true", "vrai"],
            ["false", "faux"],
            ["else i", "sinon si"],
        ]
        for (const [alias, french] of aliases) {
            await clear(page)
            await type(page, `{{${alias}`)
            await expect(option(page, french, KEYWORD), `« ${alias} » → « ${french} »`).toBeVisible()
        }
    })

    test("Entrée insère la suggestion à la place du mot tapé (alias anglais : le mot français) ; « si » ajoute « {{fin}} » et le curseur reste après « si »", async ({ page }) => {
        await openPage(page)
        await clear(page)
        await type(page, "{{if")
        await expect(option(page, "si", KEYWORD)).toBeVisible()

        await page.keyboard.press("Enter")

        await expect(paragraph(page)).toHaveValue("{{si }}{{fin}}")
        await expect(paragraph(page)).toBeFocused()
        await expect(suggestions(page)).toBeHidden()
        await expect.poll(() => caret(page)).toBe(5)
    })

    test("écrire un « si » complet : la liste revient dans la condition et la frappe continue après « si »", async ({ page }) => {
        await openPage(page)
        await clear(page)
        await type(page, "{{si")
        await expect(option(page, "si", KEYWORD)).toBeVisible()
        await page.keyboard.press("Enter")
        await expect(paragraph(page)).toHaveValue("{{si }}{{fin}}")

        await type(page, "cou")
        await expect(option(page, "courage", variableOfType("nombre"))).toBeVisible()
        await type(page, "rage >= 2")

        await expect(paragraph(page)).toHaveValue("{{si courage >= 2}}{{fin}}")
    })

    test("Tab insère la suggestion sans quitter le champ", async ({ page }) => {
        await openPage(page)
        await clear(page)
        await type(page, "{{cou")
        await expect(option(page, "courage", variableOfType("nombre"))).toBeVisible()

        await page.keyboard.press("Tab")

        await expect(paragraph(page)).toHaveValue(/^\{\{courage\s*\}\}$/)
        await expect(paragraph(page)).toBeFocused()
    })

    test("flèche bas / haut déplacent l'option active ; Entrée insère l'option active (pas la première)", async ({ page }) => {
        await openPage(page)
        await clear(page)
        await type(page, "{{s")
        const options = suggestions(page).getByRole("option")
        await expect(options.first()).toHaveAttribute("aria-selected", "true")
        await expect(option(page, "si", KEYWORD)).toHaveAttribute("aria-selected", "true")

        await page.keyboard.press("ArrowDown")
        await expect(options.nth(1)).toHaveAttribute("aria-selected", "true")
        await expect(options.nth(0)).toHaveAttribute("aria-selected", "false")

        await page.keyboard.press("ArrowUp")
        await expect(options.nth(0)).toHaveAttribute("aria-selected", "true")

        await page.keyboard.press("ArrowDown")
        await page.keyboard.press("Enter")
        await expect(paragraph(page)).toHaveValue(/^\{\{sinon/)
        await expect(paragraph(page)).not.toHaveValue(/\{\{fin\}\}/)
    })

    test("Échap ferme la liste sans rien insérer, le texte et le panneau restent", async ({ page }) => {
        await openPage(page)
        await clear(page)
        await type(page, "{{cou")
        await expect(suggestions(page)).toBeVisible()

        await page.keyboard.press("Escape")

        await expect(suggestions(page)).toBeHidden()
        await expect(paragraph(page)).toHaveValue("{{cou}}")
        await expect(panelOf(page).getByRole("heading", { level: 2, name: "Le phare", exact: true })).toBeVisible()
    })

    test("aucune suggestion (« cx ») : pas de liste ; la liste se ferme aussi quand le curseur sort des accolades", async ({ page }) => {
        await openPage(page)
        await clear(page)
        await type(page, "{{c")
        await expect(suggestions(page)).toBeVisible()

        await type(page, "x")
        await expect(suggestions(page)).toBeHidden()

        await page.keyboard.press("Backspace")
        await expect(suggestions(page)).toBeVisible()
        await page.keyboard.press("ArrowRight")
        await page.keyboard.press("ArrowRight")
        await expect(suggestions(page)).toBeHidden()
    })
})

// ---------------------------------------------------------------------------------------------------------
// Coloration
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — texte conditionnel : coloration", () => {
    const TEXT = "Tu as {{si courage >= 5}}beaucoup{{sinon}}peu{{fin}} d'or."
    const tokens = (page: Page, kind: string) => panelOf(page).locator(`[data-token="${kind}"]`)

    test("la logique est découpée en morceaux (accolades, mots-clés, opérateurs, variables, valeurs) ; le texte normal n'en produit pas", async ({ page }) => {
        await openPage(page, TEXT)

        await expect(tokens(page, "brace")).toHaveText(["{{", "}}", "{{", "}}", "{{", "}}"])
        await expect(tokens(page, "keyword")).toHaveText(["si", "sinon", "fin"])
        await expect(tokens(page, "operator")).toHaveText([">="])
        await expect(tokens(page, "variable")).toHaveText(["courage"])
        await expect(tokens(page, "value")).toHaveText(["5"])
        await expect(panelOf(page).locator("[data-token]")).toHaveCount(12)
        await expect(panelOf(page).locator("[data-token-error]")).toHaveCount(0)
        // Calque décoratif : invisible pour les lecteurs d'écran (le champ reste la seule référence)
        await expect(tokens(page, "brace").first().locator("xpath=ancestor-or-self::*[@aria-hidden='true']")).not.toHaveCount(0)
        await expect(alertBadge(page, 0)).toBeVisible()
    })

    test("couleurs : logique d'une couleur et en gras (visuel), variables et valeurs d'une autre, jamais de rouge hors erreur", async ({ page }) => {
        await openPage(page, TEXT)
        await expect(tokens(page, "brace").first()).toBeVisible()

        const colors: Record<string, number[]> = {}
        for (const kind of ["brace", "keyword", "operator", "variable", "value"]) colors[kind] = await rgbOf(tokens(page, kind), "color")

        expect(colors.keyword, "mot-clé = couleur des accolades").toEqual(colors.brace)
        expect(colors.operator, "opérateur = couleur des accolades").toEqual(colors.brace)
        expect(colors.value, "valeur = couleur des variables").toEqual(colors.variable)
        expect(colors.variable, "variables ≠ logique").not.toEqual(colors.brace)
        for (const [kind, rgb] of Object.entries(colors)) expect(isRed(rgb), `« ${kind} » ne doit pas être rouge : ${rgb}`).toBe(false)
        // « Gras » visuel : font-weight ≥ 600 OU contour du trait (le calque doit garder les largeurs de lettres du champ)
        const boldness = (kind: string) =>
            tokens(page, kind)
                .first()
                .evaluate((el) => {
                    const style = getComputedStyle(el)
                    return Number.parseInt(style.fontWeight, 10) >= 600 || Number.parseFloat(style.getPropertyValue("-webkit-text-stroke-width")) > 0
                })
        for (const kind of ["brace", "keyword", "operator"]) expect(await boldness(kind), `« ${kind} » en gras`).toBe(true)
        for (const kind of ["variable", "value"]) expect(await boldness(kind), `« ${kind} » pas en gras`).toBe(false)
    })

    // Le champ est un textarea recouvert d'un calque coloré : des largeurs de lettres différentes décaleraient
    // les retours à la ligne, donc le curseur. Même nombre de lignes = même hauteur de contenu.
    test("alignement : sur un long texte plein de logique, le calque coloré a la même hauteur de contenu que le champ", async ({ page }) => {
        const sentence = "{{si courage >= 5}}Tu as beaucoup de courage, vraiment beaucoup.{{sinon}}Tu as peu de courage.{{fin}}"
        await openPage(page, Array.from({ length: 12 }, () => sentence).join(" "))
        await expect(tokens(page, "brace").first()).toBeVisible()

        const heights = await paragraph(page).evaluate((el) => {
            const overlay = document.querySelector("[data-token]")!.closest("[aria-hidden='true']") as HTMLElement
            return { field: el.scrollHeight, overlay: overlay.scrollHeight }
        })

        expect(heights.field, "le texte occupe plusieurs lignes").toBeGreaterThan(100)
        expect(Math.abs(heights.overlay - heights.field)).toBeLessThanOrEqual(2)
    })
})

// ---------------------------------------------------------------------------------------------------------
// Erreurs
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — texte conditionnel : erreurs", () => {
    const UNCLOSED = "Il y a {{si courage >= 5}}du courage"
    const message = (page: Page) => panelOf(page).getByText("{{si}} sans {{fin}}")

    test("{{si}} sans {{fin}} : morceau souligné en rouge ondulé + message sous le paragraphe relié au champ ; tout disparaît une fois corrigé", async ({ page }) => {
        await openPage(page, UNCLOSED)

        await expect(message(page)).toBeVisible()
        await expect(paragraph(page)).toHaveAccessibleDescription(/\{\{si\}\} sans \{\{fin\}\}/)
        const faulty = panelOf(page).locator("[data-token][data-token-error]")
        await expect(faulty).toHaveText(["{{", "si", "courage", ">=", "5", "}}"])
        expect(await faulty.first().evaluate((el) => getComputedStyle(el).textDecorationLine)).toContain("underline")
        expect(await faulty.first().evaluate((el) => getComputedStyle(el).textDecorationStyle)).toBe("wavy")
        expect(isRed(await rgbOf(faulty, "textDecorationColor")), "soulignement rouge").toBe(true)

        await paragraph(page).fill(`${UNCLOSED}{{fin}}`)

        await expect(message(page)).toHaveCount(0)
        await expect(paragraph(page)).not.toHaveAccessibleDescription(/sans/)
        await expect(panelOf(page).locator("[data-token-error]")).toHaveCount(0)
    })

    test("alerte du nœud « Erreur de syntaxe dans le texte » (compteur + nœud), texte enregistré quand même (brouillon) ; disparaît une fois corrigé", async ({ page }) => {
        const slug = await openPage(page, "Rien à signaler.")
        await expect(alertBadge(page, 0)).toBeVisible()

        await paragraph(page).fill("Perdu {{fin}}")

        await expect(alertBadge(page, 1)).toBeVisible()
        await expect(canvasOf(page).getByLabel(/Alerte : .*Erreur de syntaxe dans le texte/)).toBeVisible()
        await stored(page, slug, storedText).toBe("Perdu {{fin}}")

        await paragraph(page).fill("Sauvé.")

        await expect(alertBadge(page, 0)).toBeVisible()
        await expect(canvasOf(page).getByLabel(/Alerte :/)).toHaveCount(0)
    })

    test("variable inconnue dans une condition : message « Variable inconnue : fantome » et alerte « Variable inconnue dans le texte » (pas d'erreur de syntaxe)", async ({ page }) => {
        await openPage(page)

        await paragraph(page).fill("{{si fantome}}Boo{{fin}}")

        await expect(panelOf(page).getByText("Variable inconnue : fantome")).toBeVisible()
        await expect(alertBadge(page, 1)).toBeVisible()
        await expect(canvasOf(page).getByLabel(/Alerte : .*Variable inconnue dans le texte/)).toBeVisible()
        await expect(canvasOf(page).getByLabel(/Erreur de syntaxe dans le texte/)).toHaveCount(0)
    })
})

// ---------------------------------------------------------------------------------------------------------
// Enregistrement et renommage
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — texte conditionnel : enregistrement et renommage", () => {
    test("écrire un texte conditionnel à la main (accolades auto, passage par-dessus) : enregistré, relu tel quel après rechargement, sans erreur", async ({ page }) => {
        const slug = await openPage(page)
        await clear(page)
        const text = "Tu as {{si courage >= 2}}du cran{{fin}}"

        await type(page, text)

        await expect(paragraph(page)).toHaveValue(text)
        await stored(page, slug, storedText).toBe(text)
        await expect(alertBadge(page, 0)).toBeVisible()

        await openCanvas(page, slug)
        await selectNode(page, PAGE)
        await expect(paragraph(page)).toHaveValue(text)
        await expect(panelOf(page).locator('[data-token="keyword"]')).toHaveText(["si", "fin"])
    })

    test("renommer une variable utilisée dans une condition réécrit le paragraphe ; la variable reste verrouillée (type, suppression)", async ({ page }) => {
        const slug = await openPage(page, "{{si courage >= 2}}Tu es courageux.{{fin}}", [variable("v1", "courage", "number", 0)])

        await railButton(page, "Variables").click()
        await expect(field(page, "Type")).toBeDisabled()
        await expect(panelButton(page, /^Supprimer la variable/)).toBeDisabled()
        await field(page, "Nom").fill("bravoure")

        await stored(page, slug, storedText).toBe("{{si bravoure >= 2}}Tu es courageux.{{fin}}")
        await railButton(page, "Élément").click()
        await selectNode(page, PAGE)
        await expect(paragraph(page)).toHaveValue("{{si bravoure >= 2}}Tu es courageux.{{fin}}")
        await expect(alertBadge(page, 0)).toBeVisible()
    })
})
