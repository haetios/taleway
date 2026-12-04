/**
 * Studio, étape « panneau latéral » (demande PO : « C'est commité, on passe au panneau latéral » ; ordre initial :
 * « Panneau latéral (image, son, paragraphe, variables, évenement, etc.) » ; décisions PO 2026-12-04,
 * docs/DESIGN.md §5 « Étape panneau latéral », docs/STORY-GRAPH.md « Texte »).
 * Périmètre : panneau « Élément » (Début, page, fin, aiguillage, note, choix, sortie d'aiguillage), onglet « Variables »,
 * `{{nom}}` vérifié. Hors périmètre ici : `{{si}}`, médias (Image / Son désactivés), déclencheurs, réglages.
 * Les fixtures sont créées via l'API ; les enregistrements sont relus via l'API (sauvegarde automatique ~1 s).
 * Chaque test crée son utilisateur : quota de création 10 histoires/h/utilisateur (une histoire par test).
 */

import { expect, test, type Page } from "@playwright/test"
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
import { login, runId } from "./helpers/auth"
import {
    at,
    choose,
    clickCanvasAt,
    dataOf,
    edgeById,
    field,
    nodeById,
    panelButton,
    panelOf,
    railButton,
    railOf,
    rowOf,
    storedFull,
    variableById,
    type Stored,
} from "./helpers/panel"
import {
    SLOTS,
    alertBadge,
    canvasOf,
    choiceLabel,
    createDraft,
    nodeOf,
    openCanvas,
    saveStatus,
    selectNode,
    toolbarOf,
} from "./helpers/studio"

test.use({ viewport: { width: 1600, height: 900 } })

/** Connecte un auteur, crée l'histoire de fixture (graphe donné) et ouvre son canevas hydraté. */
async function openWith(page: Page, graph: Json) {
    await login(page)
    const slug = await createDraft(page.request, `Panneau ${runId()}`, { graph })
    await openCanvas(page, slug)
    return slug
}

/** Attend (poll) qu'une valeur lue dans le graphe stocké atteigne l'attendu : la sauvegarde est automatique et différée. */
const stored = (page: Page, slug: string, pick: (graph: Stored) => unknown) =>
    expect.poll(async () => pick(await storedFull(page.request, slug)), { timeout: 15_000 })

/** Début → « Le phare » → « La fin » (choix « Continuer »), nœuds espacés : aucune alerte. */
const lighthouse = (): Json =>
    graphOf(
        [
            at(startNode(), 0, 0),
            at(pageNode("p1", { title: "Le phare" }), 450, 0),
            at(endNode("e1", { title: "La fin" }), 900, 0),
        ],
        [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1", { label: "Continuer" })],
    )

const PAGE = "Page Le phare"

/** Sélectionne un nœud et attend que le panneau affiche son titre (H2). */
async function selectAndWait(page: Page, nodeName: string, heading: string) {
    await selectNode(page, nodeName)
    await expect(panelOf(page).getByRole("heading", { level: 2, name: heading, exact: true })).toBeVisible()
}

// ---------------------------------------------------------------------------------------------------------
// Panneau et rail
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — panneau latéral : ouverture et rail", () => {
    test("sans sélection : « Sélectionne un élément » ; un clic sur une page ouvre son panneau (H2 = titre de la page)", async ({ page }) => {
        await openWith(page, lighthouse())

        await expect(panelOf(page)).toBeVisible()
        await expect(panelOf(page).getByText("Sélectionne un élément")).toBeVisible()

        await selectNode(page, PAGE)

        await expect(panelOf(page).getByRole("heading", { level: 2, name: "Le phare", exact: true })).toBeVisible()
        await expect(panelOf(page).getByText("Sélectionne un élément")).toHaveCount(0)
    })

    test("rail : « Élément » actif au départ, « Variables » ouvre l'onglet (aria-pressed), « Élément » revient", async ({ page }) => {
        await openWith(page, lighthouse())
        await expect(railOf(page)).toBeVisible()
        await expect(railButton(page, "Élément")).toHaveAttribute("aria-pressed", "true")
        await expect(railButton(page, "Variables")).toHaveAttribute("aria-pressed", "false")

        await railButton(page, "Variables").click()

        await expect(railButton(page, "Variables")).toHaveAttribute("aria-pressed", "true")
        await expect(railButton(page, "Élément")).toHaveAttribute("aria-pressed", "false")
        await expect(panelOf(page).getByText("Variables (0)")).toBeVisible()

        await railButton(page, "Élément").click()

        await expect(railButton(page, "Élément")).toHaveAttribute("aria-pressed", "true")
        await expect(panelOf(page).getByText("Sélectionne un élément")).toBeVisible()
    })

    test("« Réduire le panneau » masque le panneau ; « Ouvrir le panneau » le rouvre", async ({ page }) => {
        await openWith(page, lighthouse())
        await expect(panelOf(page)).toBeVisible()

        await railButton(page, "Réduire le panneau").click()

        await expect(panelOf(page)).toBeHidden()
        await expect(railButton(page, "Ouvrir le panneau")).toBeVisible()
        await expect(railButton(page, "Réduire le panneau")).toHaveCount(0)

        await railButton(page, "Ouvrir le panneau").click()

        await expect(panelOf(page)).toBeVisible()
        await expect(railButton(page, "Réduire le panneau")).toBeVisible()
    })
})

// ---------------------------------------------------------------------------------------------------------
// Panneau « Élément » : page
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — panneau : page", () => {
    test("« Titre » renomme la page : le nœud change de nom accessible et le titre est enregistré", async ({ page }) => {
        const slug = await openWith(page, lighthouse())
        await selectAndWait(page, PAGE, "Le phare")

        await field(page, "Titre").fill("Le phare noir")

        await expect(nodeOf(page, "Page Le phare noir")).toBeVisible()
        await stored(page, slug, (g) => dataOf(nodeById(g, "p1")).title).toBe("Le phare noir")
    })

    test("« Afficher le titre au lecteur » est enregistré", async ({ page }) => {
        const slug = await openWith(page, lighthouse())
        await selectAndWait(page, PAGE, "Le phare")
        const toggle = field(page, "Afficher le titre au lecteur")
        await expect(toggle).not.toBeChecked()

        await toggle.click()

        await expect(toggle).toBeChecked()
        await stored(page, slug, (g) => dataOf(nodeById(g, "p1")).showTitle).toBe(true)
    })

    test("« Paragraphe 1 » est enregistré dans les blocs de la page", async ({ page }) => {
        const slug = await openWith(page, lighthouse())
        await selectAndWait(page, PAGE, "Le phare")
        await expect(field(page, "Paragraphe 1")).toHaveValue("Du texte.")

        await field(page, "Paragraphe 1").fill("Il pleut sur le phare.")

        await stored(page, slug, (g) => (dataOf(nodeById(g, "p1")).blocks as Json[]).map((b) => b.text)).toEqual(["Il pleut sur le phare."])
    })

    test("« Ajouter un paragraphe » crée « Paragraphe 2 » (second bloc texte enregistré)", async ({ page }) => {
        const slug = await openWith(page, lighthouse())
        await selectAndWait(page, PAGE, "Le phare")
        await expect(field(page, "Paragraphe 2")).toHaveCount(0)

        await panelButton(page, "Ajouter un paragraphe").click()

        await expect(field(page, "Paragraphe 2")).toBeVisible()
        await stored(page, slug, (g) => (dataOf(nodeById(g, "p1")).blocks as Json[]).map((b) => b.type)).toEqual(["text", "text"])
    })

    // Les boutons Monter / Descendre / Supprimer sont ceux de la ligne (`listitem`) du paragraphe concerné.
    const twoParagraphs = () =>
        graphOf(
            [
                at(startNode(), 0, 0),
                at(
                    pageNode("p1", {
                        title: "Le phare",
                        blocks: [
                            { id: "b1", type: "text", text: "Premier" },
                            { id: "b2", type: "text", text: "Second" },
                        ],
                    }),
                    450,
                    0,
                ),
                at(endNode("e1", { title: "La fin" }), 900, 0),
            ],
            [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1", { label: "Continuer" })],
        )
    const paragraphRow = (page: Page, label: string) =>
        panelOf(page).getByRole("listitem").filter({ has: page.getByLabel(label, { exact: true }) })
    const blockTexts = (g: Stored) => (dataOf(nodeById(g, "p1")).blocks as Json[]).map((b) => b.text)

    test("« Descendre » le premier paragraphe inverse l'ordre des blocs enregistrés", async ({ page }) => {
        const slug = await openWith(page, twoParagraphs())
        await selectAndWait(page, PAGE, "Le phare")

        await paragraphRow(page, "Paragraphe 1").getByRole("button", { name: /^Descendre/ }).click()

        await stored(page, slug, blockTexts).toEqual(["Second", "Premier"])
        await expect(field(page, "Paragraphe 1")).toHaveValue("Second")
    })

    test("« Monter » le second paragraphe inverse l'ordre des blocs enregistrés", async ({ page }) => {
        const slug = await openWith(page, twoParagraphs())
        await selectAndWait(page, PAGE, "Le phare")

        await paragraphRow(page, "Paragraphe 2").getByRole("button", { name: /^Monter/ }).click()

        await stored(page, slug, blockTexts).toEqual(["Second", "Premier"])
    })

    test("« Supprimer le paragraphe » retire ce bloc (l'autre reste)", async ({ page }) => {
        const slug = await openWith(page, twoParagraphs())
        await selectAndWait(page, PAGE, "Le phare")

        await paragraphRow(page, "Paragraphe 1").getByRole("button", { name: /^Supprimer le paragraphe/ }).click()

        await stored(page, slug, blockTexts).toEqual(["Second"])
        await expect(field(page, "Paragraphe 2")).toHaveCount(0)
    })

    // Médias = étape suivante (téléversement) : les boutons existent mais ne font rien.
    test("les boutons « Image » et « Son » sont désactivés", async ({ page }) => {
        await openWith(page, lighthouse())
        await selectAndWait(page, PAGE, "Le phare")

        await expect(panelButton(page, /^Image/)).toBeDisabled()
        await expect(panelButton(page, /^Son/)).toBeDisabled()
    })

    test("« Supprimer la page » (pied du panneau) supprime le nœud du canevas", async ({ page }) => {
        const slug = await openWith(page, lighthouse())
        await selectAndWait(page, PAGE, "Le phare")

        await panelButton(page, "Supprimer la page").click()

        await expect(nodeOf(page, PAGE)).toHaveCount(0)
        await expect(nodeOf(page, "Fin La fin")).toBeVisible()
        await stored(page, slug, (g) => g.nodes.map((n) => n.id).sort()).toEqual(["e1", "start"])
    })
})

// ---------------------------------------------------------------------------------------------------------
// Choix depuis le panneau d'une page
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — panneau : ajouter un choix depuis une page", () => {
    /** Début → page « Le phare » (sans sortie) ; fin « La fin » à part. */
    const pageWithoutExit = (): Json =>
        graphOf(
            [at(startNode(), 0, 0), at(pageNode("p1", { title: "Le phare" }), 450, 0), at(endNode("e1", { title: "La fin" }), 900, 0)],
            [nextEdge("n1", "start", "p1")],
        )

    test("« Ajouter un choix » → « Le choix mène à » une fin : nouveau lien sur le canevas, panneau du choix ouvert, « Texte du choix » au focus", async ({ page }) => {
        const slug = await openWith(page, pageWithoutExit())
        await selectAndWait(page, PAGE, "Le phare")
        await expect(alertBadge(page, 2)).toBeVisible() // page sans issue + fin inatteignable
        await expect(choiceLabel(page, "Nouveau choix")).toHaveCount(0)

        await panelButton(page, "Ajouter un choix").click()
        await choose(page, "Le choix mène à", "La fin")

        await expect(choiceLabel(page, "Nouveau choix")).toBeVisible()
        await expect(field(page, "Texte du choix")).toBeFocused()
        await expect(alertBadge(page, 0)).toBeVisible()
        await stored(page, slug, (g) => g.edges.filter((e) => e.type === "choice").map((e) => [e.source, e.target])).toEqual([["p1", "e1"]])
    })

    test("taper un libellé met à jour la pastille du lien et l'enregistre", async ({ page }) => {
        const slug = await openWith(page, lighthouse())
        await choiceLabel(page, "Continuer").click()
        await expect(field(page, "Texte du choix")).toHaveValue("Continuer")

        await field(page, "Texte du choix").fill("Monter l'escalier")

        await expect(choiceLabel(page, "Monter l'escalier")).toBeVisible()
        await expect(choiceLabel(page, "Continuer")).toHaveCount(0)
        await stored(page, slug, (g) => dataOf(edgeById(g, "c1")).label).toBe("Monter l'escalier")
    })

    test("« Nouvelle page » : l'outil de placement s'active, un clic sur le canevas pose la page, reliée par un choix", async ({ page }) => {
        const slug = await openWith(page, pageWithoutExit())
        await selectAndWait(page, PAGE, "Le phare")

        await panelButton(page, "Ajouter un choix").click()
        await choose(page, "Le choix mène à", "Nouvelle page")

        await expect(toolbarOf(page).getByRole("button", { name: "Page" })).toHaveAttribute("aria-pressed", "true")
        await expect(nodeOf(page, "Page Nouvelle page")).toHaveCount(0)
        await clickCanvasAt(page, SLOTS.bottomCenter)

        await expect(nodeOf(page, "Page Nouvelle page")).toBeVisible()
        await expect(choiceLabel(page, "Nouveau choix")).toBeVisible()
        await expect(toolbarOf(page).getByRole("button", { name: "Page" })).toHaveAttribute("aria-pressed", "false")
        await stored(page, slug, (g) => {
            const created = g.nodes.find((n) => n.type === "page" && n.id !== "p1")
            return g.edges.some((e) => e.type === "choice" && e.source === "p1" && e.target === created?.id)
        }).toBe(true)
    })
})

// ---------------------------------------------------------------------------------------------------------
// Panneau du choix
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — panneau : choix", () => {
    const gold = variable("v1", "courage", "number", 0)
    /** « Le phare » → « La fin » (choix « Continuer ») ; seconde fin « L'abîme » ; variable `courage`. */
    const withVariable = (): Json =>
        graphOf(
            [
                at(startNode(), 0, 0),
                at(pageNode("p1", { title: "Le phare" }), 450, 0),
                at(endNode("e1", { title: "La fin" }), 900, 0),
                at(endNode("e2", { title: "L'abîme" }), 900, 250),
            ],
            [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1", { label: "Continuer" })],
            [gold],
        )

    test("« Mène à » : changer la cible déplace le lien et est enregistré", async ({ page }) => {
        const slug = await openWith(page, withVariable())
        await choiceLabel(page, "Continuer").click()

        await choose(page, "Mène à", "L'abîme")

        await stored(page, slug, (g) => edgeById(g, "c1").target).toBe("e2")
        await expect(choiceLabel(page, "Continuer")).toBeVisible()
    })

    // « Verrouillé » puis « Masqué » : le défaut étant déjà « masqué », seul le passage par « Verrouillé » prouve les deux sens.
    test("condition d'affichage : « Ajouter une condition » (variable, valeur) puis « Verrouillé » / « Masqué » sont enregistrés", async ({ page }) => {
        const slug = await openWith(page, withVariable())
        await choiceLabel(page, "Continuer").click()

        await panelButton(page, "Ajouter une condition").click()
        await choose(page, "Variable", "courage")
        await field(page, "Valeur").fill("3")

        await stored(page, slug, (g) => dataOf(edgeById(g, "c1")).conditions).toMatchObject([[{ var: "v1", value: 3 }]])
        await expect(panelButton(page, "Retirer la condition")).toBeVisible()

        await choose(page, "Si la condition n'est pas remplie", "Verrouillé")
        await stored(page, slug, (g) => dataOf(edgeById(g, "c1")).whenUnmet).toBe("locked")

        await choose(page, "Si la condition n'est pas remplie", "Masqué")
        await stored(page, slug, (g) => dataOf(edgeById(g, "c1")).whenUnmet).toBe("hidden")
    })

    // « Et… » ajoute une condition au groupe, « Ou… » ouvre un nouveau groupe : (a ET b) OU c.
    test("deux groupes reliés par « Ou… », dont un à deux conditions (« Et… ») : relus par l'API comme [[a, b], [c]]", async ({ page }) => {
        const graph = withVariable()
        ;(graph.variables as Json[]).push(variable("v2", "or", "number", 0))
        const slug = await openWith(page, graph)
        await choiceLabel(page, "Continuer").click()

        await panelButton(page, "Ajouter une condition").click()
        await choose(page, "Variable", "courage", 0)
        await field(page, "Valeur", 0).fill("1")
        await panelButton(page, /^Et(…|\.{3})?$/).click()
        await choose(page, "Variable", "or", 1)
        await field(page, "Valeur", 1).fill("2")
        await panelButton(page, /^Ou(…|\.{3})?$/).click()
        await choose(page, "Variable", "courage", 2)
        await field(page, "Valeur", 2).fill("3")

        await stored(page, slug, (g) => dataOf(edgeById(g, "c1")).conditions).toMatchObject([
            [
                { var: "v1", value: 1 },
                { var: "v2", value: 2 },
            ],
            [{ var: "v1", value: 3 }],
        ])
    })

    test("« Retirer la condition » retire la condition enregistrée", async ({ page }) => {
        const slug = await openWith(page, withVariable())
        await choiceLabel(page, "Continuer").click()
        await panelButton(page, "Ajouter une condition").click()
        await choose(page, "Variable", "courage")
        await stored(page, slug, (g) => (dataOf(edgeById(g, "c1")).conditions as unknown[]).length).toBe(1)

        await panelButton(page, "Retirer la condition").click()

        await stored(page, slug, (g) => dataOf(edgeById(g, "c1")).conditions).toEqual([])
    })

    test("« Ajouter un effet » (variable, valeur) est enregistré dans les effets du choix", async ({ page }) => {
        const slug = await openWith(page, withVariable())
        await choiceLabel(page, "Continuer").click()

        await panelButton(page, "Ajouter un effet").click()
        await choose(page, "Variable", "courage")
        await field(page, "Valeur").fill("2")

        await stored(page, slug, (g) => dataOf(edgeById(g, "c1")).effects).toMatchObject([{ var: "v1", value: 2 }])
        await expect(panelButton(page, "Retirer l'effet")).toBeVisible()
    })

    test("interrupteur « Choix unique » enregistré (`once`)", async ({ page }) => {
        const slug = await openWith(page, withVariable())
        await choiceLabel(page, "Continuer").click()
        const toggle = field(page, "Choix unique")
        await expect(toggle).not.toBeChecked()

        await toggle.click()

        await expect(toggle).toBeChecked()
        await stored(page, slug, (g) => dataOf(edgeById(g, "c1")).once).toBe(true)
    })

    test("« Supprimer le choix » (pied du panneau) retire le lien du canevas", async ({ page }) => {
        const slug = await openWith(page, withVariable())
        await choiceLabel(page, "Continuer").click()

        await panelButton(page, "Supprimer le choix").click()

        await expect(choiceLabel(page, "Continuer")).toHaveCount(0)
        await stored(page, slug, (g) => g.edges.map((e) => e.id)).toEqual(["n1"])
    })
})

test.describe("Studio — panneau : ordre des choix d'une page", () => {
    test("« Descendre » le premier de deux choix inverse les `order` enregistrés", async ({ page }) => {
        const graph = graphOf(
            [
                at(startNode(), 0, 0),
                at(pageNode("p1", { title: "Le phare" }), 450, 0),
                at(endNode("e1", { title: "Fin un" }), 900, -150),
                at(endNode("e2", { title: "Fin deux" }), 900, 150),
            ],
            [
                nextEdge("n1", "start", "p1"),
                choiceEdge("c1", "p1", "e1", { label: "Alpha", order: 0 }),
                choiceEdge("c2", "p1", "e2", { label: "Bravo", order: 1 }),
            ],
        )
        const slug = await openWith(page, graph)
        await selectAndWait(page, PAGE, "Le phare")
        await expect(panelOf(page).getByText("Choix (2)")).toBeVisible()

        await rowOf(page, "Alpha").getByRole("button", { name: /^Descendre/ }).click()

        await stored(page, slug, (g) => [dataOf(edgeById(g, "c1")).order, dataOf(edgeById(g, "c2")).order]).toEqual([1, 0])
    })

    test("un clic sur un choix de la liste sélectionne ce choix (panneau du choix)", async ({ page }) => {
        await openWith(page, lighthouse())
        await selectAndWait(page, PAGE, "Le phare")

        await rowOf(page, "Continuer").getByText("Continuer").first().click()

        await expect(field(page, "Texte du choix")).toHaveValue("Continuer")
    })
})

// ---------------------------------------------------------------------------------------------------------
// Aiguillage
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — panneau : aiguillage", () => {
    /** Début → aiguillage → deux fins (sorties `x` → « Cible A », `y` → « Cible B »). */
    const router = (first: { default: boolean }, second: { default: boolean }): Json =>
        graphOf(
            [
                at(startNode(), 0, 0),
                at(routerNode("r1", { title: "Carrefour" }), 450, 0),
                at(endNode("e1", { title: "Cible A" }), 900, -150),
                at(endNode("e2", { title: "Cible B" }), 900, 150),
            ],
            [
                nextEdge("n1", "start", "r1"),
                routeEdge("x", "r1", "e1", { order: 0, ...first }),
                routeEdge("y", "r1", "e2", { order: 1, ...second }),
            ],
        )
    const ROUTER = "Aiguillage Carrefour"

    test("liste « Sorties (2) » ; « Sortie « sinon » » sur la seconde la passe en `default` : l'alerte « aiguillage sans sinon » disparaît", async ({ page }) => {
        const slug = await openWith(page, router({ default: false }, { default: false }))
        await expect(alertBadge(page, 1)).toBeVisible() // aiguillage sans « sinon »
        await selectAndWait(page, ROUTER, "Carrefour")
        await expect(panelOf(page).getByText("Sorties (2)")).toBeVisible()

        await rowOf(page, "Cible B").getByText("Cible B").first().click()
        const toggle = field(page, "Sortie « sinon »")
        await expect(toggle).not.toBeChecked()
        await toggle.click()

        await expect(toggle).toBeChecked()
        await expect(alertBadge(page, 0)).toBeVisible()
        await stored(page, slug, (g) => [dataOf(edgeById(g, "x")).default, dataOf(edgeById(g, "y")).default]).toEqual([false, true])
    })

    test("activer « Sortie « sinon » » sur la seconde le retire de la première (un seul « sinon » par aiguillage)", async ({ page }) => {
        const slug = await openWith(page, router({ default: true }, { default: false }))
        await selectAndWait(page, ROUTER, "Carrefour")

        await rowOf(page, "Cible B").getByText("Cible B").first().click()
        await field(page, "Sortie « sinon »").click()

        await stored(page, slug, (g) => [dataOf(edgeById(g, "x")).default, dataOf(edgeById(g, "y")).default]).toEqual([false, true])
        await expect(alertBadge(page, 0)).toBeVisible()
    })

    test("« Ajouter une sortie » → « La sortie mène à » une fin existante : une troisième sortie est enregistrée", async ({ page }) => {
        const slug = await openWith(page, router({ default: true }, { default: false }))
        await selectAndWait(page, ROUTER, "Carrefour")

        await panelButton(page, "Ajouter une sortie").click()
        await choose(page, "La sortie mène à", "Cible A")

        await stored(page, slug, (g) => g.edges.filter((e) => e.type === "route").length).toBe(3)
    })

    /** Trois sorties : `x` → « Cible A » et `y` → « Cible B » (conditionnelles), `z` → « Cible C » (« sinon »). */
    const threeExits = (): Json => {
        const when = (n: number) => [[{ var: "v1", op: ">=", value: n }]]
        return graphOf(
            [
                at(startNode(), 0, 0),
                at(routerNode("r1", { title: "Carrefour" }), 450, 0),
                at(endNode("e1", { title: "Cible A" }), 900, -250),
                at(endNode("e2", { title: "Cible B" }), 900, 0),
                at(endNode("e3", { title: "Cible C" }), 900, 250),
            ],
            [
                nextEdge("n1", "start", "r1"),
                routeEdge("x", "r1", "e1", { order: 0, conditions: when(1) }),
                routeEdge("y", "r1", "e2", { order: 1, conditions: when(2) }),
                routeEdge("z", "r1", "e3", { order: 2, default: true }),
            ],
            [variable("v1", "courage", "number", 0)],
        )
    }
    const orders = (g: Stored) => ["x", "y", "z"].map((id) => dataOf(edgeById(g, id)).order)

    test("« Descendre » une sortie conditionnelle l'échange avec la suivante ; le « sinon » reste en dernier", async ({ page }) => {
        const slug = await openWith(page, threeExits())
        await selectAndWait(page, ROUTER, "Carrefour")

        await rowOf(page, "Cible A").getByRole("button", { name: /^Descendre/ }).click()

        await stored(page, slug, orders).toEqual([1, 0, 2])
    })

    test("« Monter » une sortie conditionnelle l'échange avec la précédente", async ({ page }) => {
        const slug = await openWith(page, threeExits())
        await selectAndWait(page, ROUTER, "Carrefour")

        await rowOf(page, "Cible B").getByRole("button", { name: /^Monter/ }).click()

        await stored(page, slug, orders).toEqual([1, 0, 2])
    })

    test("« Supprimer la sortie » (pied du panneau d'une sortie) retire ce lien", async ({ page }) => {
        const slug = await openWith(page, threeExits())
        await selectAndWait(page, ROUTER, "Carrefour")
        await rowOf(page, "Cible B").getByText("Cible B").first().click()

        await panelButton(page, "Supprimer la sortie").click()

        await stored(page, slug, (g) => g.edges.map((e) => e.id).sort()).toEqual(["n1", "x", "z"])
        await expect(nodeOf(page, "Fin Cible B")).toBeVisible() // seul le lien disparaît, pas la fin
    })
})

// ---------------------------------------------------------------------------------------------------------
// Fin, note, Début
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — panneau : fin, note, Début", () => {
    test("fin : « Type de fin » = Victoire est enregistré", async ({ page }) => {
        const slug = await openWith(page, lighthouse())
        await selectAndWait(page, "Fin La fin", "La fin")

        await choose(page, "Type de fin", "Victoire")

        await stored(page, slug, (g) => dataOf(nodeById(g, "e1")).kind).toBe("victory")
    })

    test("note : « Texte » est enregistré", async ({ page }) => {
        const graph = lighthouse()
        ;(graph.nodes as Json[]).push(at(noteNode("note1", "Penser à relire."), 450, 250))
        const slug = await openWith(page, graph)
        // Nom accessible du nœud : « Note » (le bouton « Note » de la barre d'outils est aussi dans la région : on filtre sur le rôle).
        await canvasOf(page).getByRole("group", { name: /^Note/ }).click({ position: { x: 14, y: 10 } })
        await expect(field(page, "Texte")).toHaveValue("Penser à relire.")

        await field(page, "Texte").fill("Ajouter une scène de tempête.")

        await stored(page, slug, (g) => dataOf(nodeById(g, "note1")).text).toBe("Ajouter une scène de tempête.")
    })

    test("pied du panneau : « Supprimer la fin », « Supprimer l'aiguillage », « Supprimer la note » retirent leur nœud", async ({ page }) => {
        const graph = lighthouse()
        ;(graph.nodes as Json[]).push(at(routerNode("r1", { title: "Carrefour" }), 450, 250), at(noteNode("note1", "Penser à relire."), 900, 250))
        const slug = await openWith(page, graph)
        const note = canvasOf(page).getByRole("group", { name: /^Note/ })

        await selectNode(page, "Fin La fin")
        await panelButton(page, "Supprimer la fin").click()
        await expect(nodeOf(page, "Fin La fin")).toHaveCount(0)

        await selectNode(page, "Aiguillage Carrefour")
        await panelButton(page, "Supprimer l'aiguillage").click()
        await expect(nodeOf(page, "Aiguillage Carrefour")).toHaveCount(0)

        await note.click({ position: { x: 14, y: 10 } })
        await panelButton(page, "Supprimer la note").click()
        await expect(note).toHaveCount(0)

        await stored(page, slug, (g) => g.nodes.map((n) => n.id).sort()).toEqual(["p1", "start"])
    })

    test("Début : aucun bouton « Supprimer » dans son panneau (il ne se supprime pas)", async ({ page }) => {
        await openWith(page, lighthouse())

        await selectNode(page, "Début")

        await expect(field(page, "Première page")).toBeVisible()
        await expect(panelOf(page).getByRole("button", { name: /^Supprimer/ })).toHaveCount(0)
    })

    test("Début : « Première page » relie le Début à la page choisie, l'alerte « Début non relié » disparaît", async ({ page }) => {
        const graph = graphOf(
            [at(startNode(), 0, 0), at(pageNode("p1", { title: "Le phare" }), 450, 0), at(endNode("e1", { title: "La fin" }), 900, 0)],
            [choiceEdge("c1", "p1", "e1", { label: "Continuer" })],
        )
        const slug = await openWith(page, graph)
        await expect(alertBadge(page, 3)).toBeVisible() // Début non relié + page et fin inatteignables
        await selectNode(page, "Début")

        await choose(page, "Première page", "Le phare")

        await expect(alertBadge(page, 0)).toBeVisible()
        await stored(page, slug, (g) => g.edges.filter((e) => e.type === "next").map((e) => [e.source, e.target])).toEqual([["start", "p1"]])
    })
})

// ---------------------------------------------------------------------------------------------------------
// Variables
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — panneau : variables", () => {
    const openVariables = async (page: Page) => {
        await railButton(page, "Variables").click()
        await expect(panelOf(page).getByText(/^Variables \(\d+\)$/)).toBeVisible()
    }
    const withVariables = (variables: Json[], pageData: Json = {}): Json => {
        const graph = lighthouse()
        graph.variables = variables
        ;(graph.nodes as Json[])[1] = at(pageNode("p1", { title: "Le phare", ...pageData }), 450, 0)
        return graph
    }

    test("« Ajouter une variable » crée `variable1` (nombre, 0, cachée), enregistrée", async ({ page }) => {
        const slug = await openWith(page, lighthouse())
        await openVariables(page)

        await panelButton(page, "Ajouter une variable").click()

        await expect(panelOf(page).getByText("Variables (1)")).toBeVisible()
        await expect(field(page, "Nom")).toHaveValue("variable1")
        await stored(page, slug, (g) => g.variables).toMatchObject([{ name: "variable1", type: "number", initial: 0, visible: false }])
    })

    test("renommer en `courage` est enregistré et réécrit les {{variable1}} des textes", async ({ page }) => {
        const slug = await openWith(
            page,
            withVariables([variable("v1", "variable1", "number", 0)], {
                blocks: [{ id: "b1", type: "text", text: "Ton courage : {{variable1}}." }],
            }),
        )
        await openVariables(page)

        await field(page, "Nom").fill("courage")

        await stored(page, slug, (g) => variableById(g, "v1").name).toBe("courage")
        await stored(page, slug, (g) => (dataOf(nodeById(g, "p1")).blocks as Json[]).map((b) => b.text)).toEqual(["Ton courage : {{courage}}."])
    })

    test("« Valeur initiale » et « Visible par le lecteur » sont enregistrés", async ({ page }) => {
        const slug = await openWith(page, withVariables([variable("v1", "courage", "number", 0)]))
        await openVariables(page)

        await field(page, "Valeur initiale").fill("4")
        await field(page, "Visible par le lecteur").click()

        await stored(page, slug, (g) => variableById(g, "v1")).toMatchObject({ initial: 4, visible: true })
    })

    test("changer le « Type » d'une variable inutilisée remet sa valeur initiale par défaut", async ({ page }) => {
        const slug = await openWith(page, withVariables([variable("v1", "courage", "number", 7)]))
        await openVariables(page)

        await choose(page, "Type", "Texte")

        await stored(page, slug, (g) => variableById(g, "v1")).toMatchObject({ type: "text", initial: "" })
    })

    // Une saisie invalide n'est pas envoyée : l'état « Non enregistré : corrige les erreurs du panneau » le prouve
    // (un PUT refusé afficherait « Réessayer » à la place) ; on compte aussi les PUT réellement partis.
    test("nom réservé `si` : « Mot réservé », « Non enregistré », aucun envoi ; la sauvegarde reprend après correction", async ({ page }) => {
        const slug = await openWith(page, withVariables([variable("v1", "courage", "number", 0)]))
        await openVariables(page)
        const puts: string[] = []
        page.on("request", (request) => {
            if (request.method() === "PUT" && request.url().includes(`/api/story/${slug}`)) puts.push(request.url())
        })

        await field(page, "Nom").fill("si")

        await expect(panelOf(page).getByText("Mot réservé")).toBeVisible()
        await expect(saveStatus(page)).toHaveText(/Non enregistré.*corrige les erreurs du panneau/)
        await expect(page.getByRole("button", { name: "Réessayer" })).toHaveCount(0)
        // L'autosave part ~1 s après la dernière modification : on observe 2,5 s de silence (aucun PUT) avant de conclure.
        const until = Date.now() + 2_500
        await expect
            .poll(() => (puts.length > 0 ? "PUT envoyé" : Date.now() >= until ? "silence" : "attente"), { timeout: 8_000, intervals: [200] })
            .toBe("silence")
        expect(variableById(await storedFull(page.request, slug), "v1").name).toBe("courage")

        await field(page, "Nom").fill("vaillance")

        await expect(panelOf(page).getByText("Mot réservé")).toHaveCount(0)
        await stored(page, slug, (g) => variableById(g, "v1").name).toBe("vaillance")
        await expect(saveStatus(page)).toHaveText(/^\s*Enregistré/)
    })

    test("nom au mauvais format (commence par un chiffre) : « Lettres, chiffres et _ (commence par une lettre) »", async ({ page }) => {
        await openWith(page, withVariables([variable("v1", "courage", "number", 0)]))
        await openVariables(page)

        await field(page, "Nom").fill("1courage")

        await expect(panelOf(page).getByText("Lettres, chiffres et _ (commence par une lettre)")).toBeVisible()
        await expect(saveStatus(page)).toHaveText(/Non enregistré/)
    })

    test("nom déjà pris par une autre variable : « Nom déjà utilisé »", async ({ page }) => {
        await openWith(page, withVariables([variable("v1", "courage", "number", 0), variable("v2", "or", "number", 0)]))
        await openVariables(page)

        await field(page, "Nom", 1).fill("courage")

        await expect(panelOf(page).getByText("Nom déjà utilisé")).toBeVisible()
        await expect(saveStatus(page)).toHaveText(/Non enregistré/)
    })

    test("variable utilisée dans une condition : « Supprimer la variable » et « Type » désactivés (une variable libre reste modifiable)", async ({ page }) => {
        const graph = withVariables([variable("v1", "courage", "number", 0), variable("v2", "libre", "number", 0)])
        ;(graph.edges as Json[])[1] = choiceEdge("c1", "p1", "e1", {
            label: "Continuer",
            conditions: [[{ var: "v1", op: ">=", value: 1 }]],
        })
        await openWith(page, graph)
        await openVariables(page)

        const remove = panelOf(page).getByRole("button", { name: /^Supprimer la variable/ })
        await expect(remove).toHaveCount(2)
        await expect(remove.nth(0)).toBeDisabled()
        await expect(field(page, "Type", 0)).toBeDisabled()
        await expect(remove.nth(1)).toBeEnabled()
        await expect(field(page, "Type", 1)).toBeEnabled()
    })

    test("« Valeur initiale » négative (-5) est enregistrée telle quelle", async ({ page }) => {
        const slug = await openWith(page, withVariables([variable("v1", "courage", "number", 0)]))
        await openVariables(page)

        await field(page, "Valeur initiale").fill("-5")

        await stored(page, slug, (g) => variableById(g, "v1").initial).toBe(-5)
    })

    // Un brouillon invalide bloque la sauvegarde ; « Annuler » le supprime : le statut ne doit pas rester bloqué.
    test("nom invalide puis « Annuler » (barre) : la variable disparaît, le statut n'est plus bloqué, une modification suivante est enregistrée", async ({ page }) => {
        const slug = await openWith(page, lighthouse())
        await openVariables(page)
        await panelButton(page, "Ajouter une variable").click()
        await field(page, "Nom").fill("1")
        await expect(saveStatus(page)).toHaveText(/Non enregistré.*corrige les erreurs du panneau/)

        await page.getByRole("button", { name: "Annuler", exact: true }).click()

        await expect(panelOf(page).getByText("Variables (0)")).toBeVisible()
        await expect(saveStatus(page)).not.toHaveText(/corrige les erreurs du panneau/)
        await panelButton(page, "Ajouter une variable").click()
        await stored(page, slug, (g) => g.variables).toMatchObject([{ name: "variable1" }])
        await expect(saveStatus(page)).toHaveText(/^\s*Enregistré/)
    })

    // Décision lead dev : un brouillon invalide est abandonné dès que la liste des variables change.
    test("nom en doublon puis suppression de l'autre variable : le champ affiche le nom enregistré, plus d'erreur", async ({ page }) => {
        const slug = await openWith(page, withVariables([variable("v1", "a", "number", 0), variable("v2", "b", "number", 0)]))
        await openVariables(page)
        await field(page, "Nom", 0).fill("b")
        await expect(panelOf(page).getByText("Nom déjà utilisé")).toBeVisible()

        await panelOf(page).getByRole("button", { name: /^Supprimer la variable/ }).nth(1).click()

        await expect(panelOf(page).getByText("Variables (1)")).toBeVisible()
        await expect(field(page, "Nom")).toHaveValue("a")
        await expect(panelOf(page).getByText("Nom déjà utilisé")).toHaveCount(0)
        await expect(saveStatus(page)).not.toHaveText(/corrige les erreurs du panneau/)
        await stored(page, slug, (g) => g.variables.map((v) => v.name)).toEqual(["a"])
    })

    test("« Supprimer la variable » retire une variable inutilisée (enregistré)", async ({ page }) => {
        const slug = await openWith(page, withVariables([variable("v1", "libre", "number", 0)]))
        await openVariables(page)

        await panelButton(page, /^Supprimer la variable/).click()

        await expect(panelOf(page).getByText("Variables (0)")).toBeVisible()
        await stored(page, slug, (g) => g.variables).toEqual([])
    })
})

// ---------------------------------------------------------------------------------------------------------
// {{nom}} vérifié
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — panneau : {{nom}} vérifié", () => {
    test("{{inconnue}} dans un paragraphe : le compteur d'alertes augmente ; créer la variable `inconnue` fait disparaître l'alerte", async ({ page }) => {
        await openWith(page, lighthouse())
        await expect(alertBadge(page, 0)).toBeVisible()
        await selectAndWait(page, PAGE, "Le phare")

        await field(page, "Paragraphe 1").fill("Tu as trouvé {{inconnue}}.")

        await expect(alertBadge(page, 1)).toBeVisible()

        await railButton(page, "Variables").click()
        await panelButton(page, "Ajouter une variable").click()
        await field(page, "Nom").fill("inconnue")

        await expect(alertBadge(page, 0)).toBeVisible()
    })
})

// ---------------------------------------------------------------------------------------------------------
// Annuler / rétablir
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — panneau : annuler / rétablir", () => {
    // Le focus quitte le champ (clic sur le canevas) avant Ctrl+Z : on teste l'historique du studio, pas l'annulation native du champ.
    test("une frappe continue dans « Titre » puis Ctrl+Z restaure le titre d'avant la frappe, en une seule étape", async ({ page }) => {
        await openWith(page, lighthouse())
        await selectAndWait(page, PAGE, "Le phare")
        const title = field(page, "Titre")
        await title.focus()
        await page.keyboard.press("End")

        await page.keyboard.type(" noir et blanc", { delay: 30 })
        await expect(nodeOf(page, "Page Le phare noir et blanc")).toBeVisible()
        await clickCanvasAt(page, SLOTS.bottomCenter)
        await page.keyboard.press("Control+z")

        await expect(nodeOf(page, PAGE)).toBeVisible()
        await expect(nodeOf(page, "Page Le phare noir et blanc")).toHaveCount(0)
    })
})
