/**
 * Studio — « Tester » / « Tester d'ici » et mode debug (demande PO : « mode debug du lecteur (variables éditables, aller à
 * une page, parcours, Recommencer / Éditer) et « Tester » / « Tester d'ici » du studio, brouillon compris. Le moteur est côté
 * serveur (src/story/engine.ts, POST /api/read/{slug}) et le lecteur ne reçoit pas le graphe. Décidé : un brouillon est
 * introuvable dans le lecteur public. »). Réponses du PO 2026-12-04 : le test vit dans la route du studio (plein écran par-dessus
 * le canevas) ; il fait tourner le MÊME moteur dans le navigateur sur le graphe affiché (modifications non enregistrées
 * comprises), avec le même rendu de page que le lecteur public ; rien n'est écrit en base (pas de marque-page) ; progression non
 * gardée ; pas de debug dans /read. « Éditer » ou Échap ferme le test et sélectionne le nœud courant (historique Annuler / Rétablir
 * gardé). Docs : docs/DESIGN.md « Lecteur », ADR 0023 et 0040.
 *
 * Fixtures : un auteur et une histoire BROUILLON par test (jamais publiée : un brouillon doit être testable), graphe de lecture
 * `readerGraph()` (tests/helpers/story-graph.ts) aux nœuds espacés pour pouvoir les sélectionner sur le canevas.
 * Le son n'est pas joué (navigateur headless).
 */

import { expect, test, type Locator, type Page } from "@playwright/test"
import { READER, graphOf, nextEdge, pageNode, readerGraph, routerNode, startNode, type Json } from "../helpers/story-graph"
import { login, runId } from "./helpers/auth"
import { at, field, panelButton, panelOf, storedFull } from "./helpers/panel"
import { createDraft, nodeOf, openCanvas, selectNode } from "./helpers/studio"

test.use({ viewport: { width: 1600, height: 900 } })

// --------------------------------------------------------------------------- Fixtures

/** `readerGraph()` dont les nœuds sont bien espacés (aucun chevauchement : chacun reste sélectionnable à la souris). */
function spreadReaderGraph(): Json {
    const positions: Record<string, [number, number]> = {
        start: [0, 0],
        p1: [400, 0],
        r1: [800, 0],
        lumiere: [1200, -130],
        ombre: [1200, 130],
        e1: [1600, 0],
    }
    const graph = readerGraph() as { nodes: Json[] }
    return { ...graph, nodes: graph.nodes.map((node) => at(node, ...positions[node.id as string])) }
}

/** Début → page, plus un aiguillage SANS aucune route : l'atteindre (« Y aller ») rend la lecture impossible. */
const deadRouterGraph = (): Json =>
    graphOf(
        [at(startNode(), 0, 0), at(pageNode("p1", { title: "Le phare", showTitle: true }), 450, 0), at(routerNode("r_mort", { title: "Impasse" }), 900, 0)],
        [nextEdge("n1", "start", "p1")],
    )

/** Connecte un auteur, crée un BROUILLON avec ce graphe et ouvre son canevas hydraté. */
async function openWith(page: Page, graph: Json = spreadReaderGraph()) {
    await login(page)
    const title = `Test ${runId()}`
    const slug = await createDraft(page.request, title, { graph })
    await openCanvas(page, slug)
    return { slug, title }
}

// --------------------------------------------------------------------------- Locators et gestes

const testerButton = (page: Page) => page.getByRole("button", { name: "Tester", exact: true })
const dialogOf = (page: Page) => page.getByRole("dialog", { name: "Tester l'histoire" })
const debugOf = (page: Page) => dialogOf(page).getByRole("complementary", { name: "Mode debug" })
const debugSwitch = (page: Page) => dialogOf(page).getByLabel("Debug", { exact: true })
const choicesList = (page: Page) => dialogOf(page).getByRole("list", { name: "Choix" })
/** Bouton d'un choix (le nom accessible contient le numéro et le libellé, plus la condition si le choix est verrouillé). */
const choiceButton = (page: Page, label: string | RegExp) => choicesList(page).getByRole("button", { name: label })
const h2 = (page: Page, name: string) => dialogOf(page).getByRole("heading", { level: 2, name, exact: true })
const textOf = (page: Page, value: string) => dialogOf(page).getByText(value)
/** Champ d'une variable dans le panneau debug (nom exact de la variable). */
const variableField = (page: Page, name: string) => debugOf(page).getByLabel(name, { exact: true })
const parcours = (page: Page, count: number) => debugOf(page).getByText(`Parcours (${count})`)
const backToStudio = (page: Page) => dialogOf(page).getByRole("button", { name: "Retour au studio" }).first()

/** Ouvre le test par le bouton « Tester » de la barre du canevas et attend la première page (le Début est traversé). */
async function openTest(page: Page) {
    await testerButton(page).click()
    await expect(dialogOf(page)).toBeVisible()
    await expect(h2(page, "Le phare")).toBeVisible()
}

/**
 * Fait `action` jusqu'à ce que `marker` soit visible : un clic ou une touche juste après l'ouverture peut précéder l'attache des
 * écouteurs. On recommence tant que le résultat n'est pas là, JAMAIS une fois qu'il y est (pas de double choix).
 */
async function until(marker: Locator, action: () => Promise<void>) {
    await expect(async () => {
        if (!(await marker.isVisible())) await action()
        await expect(marker).toBeVisible({ timeout: 3_000 })
    }).toPass({ timeout: 30_000 })
}

/** Choisit un choix à la souris et attend la page suivante (`next`). */
const choose = (page: Page, label: string | RegExp, next: Locator) => until(next, () => choiceButton(page, label).click())

/** « Aller à la page » : choisit la destination (option « Type · titre ») puis « Y aller ». */
async function goTo(page: Page, option: string) {
    await debugOf(page).getByLabel("Aller à la page").selectOption({ label: option })
    await debugOf(page).getByRole("button", { name: "Y aller" }).click()
}

// ---------------------------------------------------------------------------------------------------------
// Entrées : « Tester » et « Tester d'ici »
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — « Tester » et « Tester d'ici »", () => {
    test("« Tester » (barre du canevas) ouvre le test au début de l'histoire : première page après le Début et les aiguillages, histoire en brouillon", async ({ page }) => {
        await openWith(page)
        await expect(dialogOf(page)).toHaveCount(0)

        await testerButton(page).click()

        await expect(dialogOf(page)).toBeVisible()
        await expect(h2(page, "Le phare")).toBeVisible()
        await expect(textOf(page, READER.texts.p1Dark)).toBeVisible()
    })

    test("le test est une fenêtre modale plein écran « Tester l'histoire » : le focus clavier reste dedans", async ({ page }) => {
        await openWith(page)

        await openTest(page)

        await expect(dialogOf(page)).toHaveAttribute("aria-modal", "true")
        const box = await dialogOf(page).boundingBox()
        expect(box, "fenêtre affichée").not.toBeNull()
        expect(box!.width).toBeGreaterThanOrEqual(1590)
        expect(box!.height).toBeGreaterThanOrEqual(890)
        for (let i = 0; i < 15; i++) {
            await page.keyboard.press("Tab")
            expect(await dialogOf(page).evaluate((el) => el.contains(document.activeElement)), `focus dans la fenêtre après ${i + 1} Tab`).toBe(true)
        }
    })

    test("« Tester d'ici » dans le panneau d'une page : le test s'ouvre sur cette page, avec les valeurs initiales", async ({ page }) => {
        await openWith(page)
        await selectNode(page, "Page Salle claire")
        await expect(panelOf(page).getByRole("heading", { level: 2, name: "Salle claire", exact: true })).toBeVisible()

        await panelButton(page, "Tester d'ici").click()

        await expect(dialogOf(page)).toBeVisible()
        await expect(textOf(page, READER.texts.lumiere)).toBeVisible()
        await expect(textOf(page, "courage 0")).toBeVisible() // valeur initiale, pas celle d'un passage par la lanterne
        await expect(variableField(page, "lanterne")).not.toBeChecked()
        await expect(parcours(page, 1)).toBeVisible()
    })

    test("« Tester d'ici » dans le panneau du Début : comme « Tester » (première page)", async ({ page }) => {
        await openWith(page)
        await selectNode(page, "Début")

        await panelButton(page, "Tester d'ici").click()

        await expect(dialogOf(page)).toBeVisible()
        await expect(textOf(page, READER.texts.p1Dark)).toBeVisible()
    })

    test("progression non gardée : fermer puis rouvrir « Tester » repart du début avec les valeurs initiales", async ({ page }) => {
        await openWith(page)
        await openTest(page)
        await choose(page, /Entrer/, textOf(page, READER.texts.ombre))
        await expect(textOf(page, "courage 1")).toBeVisible()
        await backToStudio(page).click()
        await expect(dialogOf(page)).toHaveCount(0)

        await openTest(page)

        await expect(textOf(page, "courage 0")).toBeVisible()
        await expect(parcours(page, 1)).toBeVisible()
    })
})

// ---------------------------------------------------------------------------------------------------------
// Barre et rendu de la page (même rendu que le lecteur public)
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — test : barre et page", () => {
    test("barre : « Retour au studio », titre de l'histoire, variables visibles en badges (la cachée n'y est pas), « Taille du texte », bouton son ; ni état de sauvegarde ni invitation à se connecter", async ({ page }) => {
        const { title } = await openWith(page)

        await openTest(page)

        await expect(backToStudio(page)).toBeVisible()
        await expect(dialogOf(page).getByText(title, { exact: true })).toBeVisible()
        await expect(textOf(page, "courage 0")).toBeVisible()
        await expect(textOf(page, "clé non")).toBeVisible()
        await expect(textOf(page, "nom Mara")).toBeVisible()
        await expect(dialogOf(page).getByText(/^lanterne (oui|non)$/)).toHaveCount(0)
        await expect(dialogOf(page).getByRole("group", { name: "Taille du texte" }).getByRole("button")).toHaveCount(3)
        await expect(dialogOf(page).getByRole("button", { name: /^(Couper|Activer) le son$/ })).toHaveAttribute("aria-pressed", /^(true|false)$/)
        await expect(dialogOf(page).getByText(/enregistr/i)).toHaveCount(0)
        await expect(dialogOf(page).getByText("Progression gardée sur cet appareil")).toHaveCount(0)
        await expect(dialogOf(page).getByRole("link", { name: "Se connecter" })).toHaveCount(0)
    })

    test("sous-titre de la barre : le titre d'une page n'y est que si l'auteur l'affiche (toujours pour une fin)", async ({ page }) => {
        await openWith(page)
        await openTest(page)
        // Debug désactivé : plus de panneau, donc le titre d'une page ne peut venir que de la barre ou de la page elle-même
        await debugSwitch(page).click()
        await expect(debugOf(page)).toBeHidden()

        await choose(page, /Prendre la lanterne/, textOf(page, READER.texts.lumiere))
        await expect(dialogOf(page).getByText("Salle claire")).toHaveCount(0) // showTitle = non

        await choose(page, /Monter/, h2(page, "La lumière"))
        await expect(dialogOf(page).getByText("La lumière", { exact: true })).toHaveCount(2) // barre + titre de la fin
    })

    test("page : texte calculé (`{{nom}}`, `{{si}}`), liste « Choix » numérotée, choix verrouillé désactivé avec « Nécessite … »", async ({ page }) => {
        await openWith(page)

        await openTest(page)

        await expect(textOf(page, READER.texts.p1Dark)).toBeVisible()
        await expect(choiceButton(page, /Entrer/)).toContainText("1")
        await expect(choiceButton(page, /Prendre la lanterne/)).toContainText("2")
        await expect(choiceButton(page, /Entrer/)).toBeEnabled()
        const locked = choiceButton(page, /Forcer la porte/)
        await expect(locked).toBeDisabled()
        await expect(locked).toContainText("Nécessite courage ≥ 5")
    })

    test("choisir à la souris : aiguillage traversé avec les variables après effets, badges mis à jour, choix unique pris disparu au retour", async ({ page }) => {
        await openWith(page)
        await openTest(page)

        await choose(page, /Prendre la lanterne/, textOf(page, READER.texts.lumiere)) // lanterne = oui → aiguillage → « Salle claire »

        await expect(textOf(page, "courage 1")).toBeVisible()
        await expect(textOf(page, "courage 0")).toHaveCount(0)

        await choose(page, /Redescendre/, h2(page, "Le phare"))

        await expect(textOf(page, READER.texts.p1Lit)).toBeVisible() // {{si lanterne}} : la lanterne brille
        await expect(choiceButton(page, /Prendre la lanterne/)).toHaveCount(0) // choix unique déjà pris : absent, même en debug
        await expect(choiceButton(page, /Entrer/)).toBeVisible()
    })

    test("touches 1–9 : le chiffre choisit le choix de ce numéro ; un choix verrouillé garde son numéro mais la touche ne fait rien", async ({ page }) => {
        await openWith(page)
        await openTest(page)

        await page.keyboard.press("3") // « Forcer la porte » : verrouillé
        await until(textOf(page, READER.texts.lumiere), () => page.keyboard.press("2")) // « Prendre la lanterne »

        // Arrivé à « Salle claire » : le « 3 » n'a rien fait (sinon on aurait quitté « Le phare » par « Forcer la porte »)
        await expect(textOf(page, "courage 1")).toBeVisible()
        await expect(parcours(page, 2)).toBeVisible()
    })

    test("fin : badge « Fin · Victoire », titre, blocs, « Recommencer » et « Retour au studio »", async ({ page }) => {
        await openWith(page)
        await openTest(page)

        await goTo(page, "Fin · La lumière")

        await expect(dialogOf(page).getByText("Fin · Victoire")).toBeVisible()
        await expect(h2(page, "La lumière")).toBeVisible()
        await expect(textOf(page, READER.texts.end)).toBeVisible()
        await expect(dialogOf(page).getByRole("button", { name: "Recommencer" }).last()).toBeVisible()
        await expect(dialogOf(page).getByRole("button", { name: "Retour au studio" }).last()).toBeVisible()

        // « Recommencer » : retour à la première page, valeurs initiales
        await dialogOf(page).getByRole("button", { name: "Recommencer" }).last().click()

        await expect(h2(page, "Le phare")).toBeVisible()
        await expect(parcours(page, 1)).toBeVisible()
    })
})

// ---------------------------------------------------------------------------------------------------------
// Mode debug
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — test : mode debug", () => {
    test("« Debug » est activé à l'ouverture : panneau « Mode debug · auteur » à gauche, nœud courant, toutes les variables (la cachée marquée)", async ({ page }) => {
        await openWith(page)

        await openTest(page)

        await expect(debugSwitch(page)).toBeChecked()
        await expect(debugOf(page)).toBeVisible()
        await expect(debugOf(page).getByText("Mode debug · auteur")).toBeVisible()
        await expect(debugOf(page).getByText("Nœud courant")).toBeVisible()
        await expect(debugOf(page)).toContainText("Le phare")
        await expect(debugOf(page).getByText("Variables")).toBeVisible()
        for (const name of ["courage", "lanterne", "clé", "nom"]) await expect(variableField(page, name)).toBeVisible()
        await expect(variableField(page, "courage")).toHaveValue("0")
        await expect(variableField(page, "nom")).toHaveValue("Mara")
        await expect(variableField(page, "clé")).not.toBeChecked()
        await expect(debugOf(page).getByText("(cachée)")).toHaveCount(1) // « lanterne » seulement
    })

    test("choix masqué : visible en debug (désactivé, « Masqué au lecteur : {condition} ») ; « Debug » désactivé → il disparaît avec le panneau ; réactivé → il revient", async ({ page }) => {
        await openWith(page)
        await openTest(page)
        const secret = choiceButton(page, /Passage secret/)

        await expect(secret).toBeVisible()
        await expect(secret).toBeDisabled()
        await expect(secret).toContainText("Masqué au lecteur : courage ≥ 5")

        await debugSwitch(page).click()

        await expect(debugSwitch(page)).not.toBeChecked()
        await expect(secret).toHaveCount(0)
        await expect(debugOf(page)).toBeHidden()
        await expect(choiceButton(page, /Forcer la porte/)).toContainText("Nécessite courage ≥ 5") // le verrouillé reste

        await debugSwitch(page).click()

        await expect(secret).toBeVisible()
        await expect(debugOf(page)).toBeVisible()
    })

    test("variable numérique : la modifier met à jour tout de suite le badge et l'état des choix, sans changer de page", async ({ page }) => {
        await openWith(page)
        await openTest(page)
        await expect(choiceButton(page, /Forcer la porte/)).toBeDisabled()

        await variableField(page, "courage").fill("5")

        await expect(textOf(page, "courage 5")).toBeVisible()
        await expect(choiceButton(page, /Forcer la porte/)).toBeEnabled()
        await expect(choiceButton(page, /Forcer la porte/)).not.toContainText("Nécessite")
        const secret = choiceButton(page, /Passage secret/)
        await expect(secret).toBeEnabled() // condition remplie : plus « masqué au lecteur »
        await expect(secret).not.toContainText("Masqué au lecteur")
        // Toujours la même page, le même parcours
        await expect(h2(page, "Le phare")).toBeVisible()
        await expect(parcours(page, 1)).toBeVisible()
    })

    test("variables oui-non et texte : le texte de la page se recalcule (`{{si lanterne}}`, `{{nom}}`)", async ({ page }) => {
        await openWith(page)
        await openTest(page)
        await expect(textOf(page, READER.texts.p1Dark)).toBeVisible()

        await variableField(page, "lanterne").click() // variable cachée : seulement dans le panneau debug
        await expect(variableField(page, "lanterne")).toBeChecked()
        await expect(textOf(page, READER.texts.p1Lit)).toBeVisible()

        await variableField(page, "nom").fill("Iris")

        await expect(textOf(page, "Tu arrives, Iris. La lanterne brille.")).toBeVisible()
        await expect(textOf(page, "nom Iris")).toBeVisible() // badge de la barre
        await expect(h2(page, "Le phare")).toBeVisible() // pas de changement de page
    })

    test("« Aller à la page » : liste des pages, fins et aiguillages ; « Y aller » désactivé tant que rien n'est choisi", async ({ page }) => {
        await openWith(page)
        await openTest(page)
        const select = debugOf(page).getByLabel("Aller à la page")
        const go = debugOf(page).getByRole("button", { name: "Y aller" })

        await expect(go).toBeDisabled()
        await expect
            .poll(async () => (await select.locator("option").allTextContents()).map((text) => text.trim()))
            .toEqual(expect.arrayContaining(["Page · Le phare", "Page · Salle claire", "Page · Salle sombre", "Fin · La lumière", "Aiguillage · Aiguillage r1"]))

        await select.selectOption({ label: "Page · Salle sombre" })

        await expect(go).toBeEnabled()
    })

    test("« Y aller » sur une page : affichage immédiat, variables actuelles conservées", async ({ page }) => {
        await openWith(page)
        await openTest(page)
        await variableField(page, "courage").fill("4")

        await goTo(page, "Page · Salle sombre")

        await expect(textOf(page, READER.texts.ombre)).toBeVisible()
        await expect(textOf(page, "courage 4")).toBeVisible()
        await expect(parcours(page, 2)).toBeVisible()
    })

    test("« Y aller » sur un aiguillage : traversé avec les variables actuelles (lanterne → « Salle claire »)", async ({ page }) => {
        await openWith(page)
        await openTest(page)
        await variableField(page, "lanterne").click()
        await expect(variableField(page, "lanterne")).toBeChecked()

        await goTo(page, "Aiguillage · Aiguillage r1")

        await expect(textOf(page, READER.texts.lumiere)).toBeVisible()
        await expect(variableField(page, "lanterne")).toBeChecked()
    })

    test("« Parcours » : pages et fins traversées dans l'ordre ; cliquer une entrée antérieure y revient (variables conservées, suite retirée) ; la courante est désactivée", async ({ page }) => {
        await openWith(page)
        await openTest(page)
        await expect(parcours(page, 1)).toBeVisible()

        await choose(page, /Entrer/, textOf(page, READER.texts.ombre)) // aiguillage traversé : « Salle sombre »
        await choose(page, /Monter/, h2(page, "La lumière"))

        await expect(parcours(page, 3)).toBeVisible()
        const entry = (title: string) => debugOf(page).getByRole("button", { name: new RegExp(title) })
        await expect(entry("Le phare")).toBeEnabled()
        await expect(entry("Salle sombre")).toBeEnabled()
        await expect(entry("La lumière")).toBeDisabled()

        await entry("Le phare").click()

        await expect(h2(page, "Le phare")).toBeVisible()
        await expect(parcours(page, 1)).toBeVisible()
        await expect(entry("Salle sombre")).toHaveCount(0) // la suite du parcours est retirée
        await expect(textOf(page, "courage 1")).toBeVisible() // variables actuelles conservées (effet d'« Entrer »)
        await expect(entry("Le phare")).toBeDisabled()
    })

    test("« Recommencer » (panneau debug) : retour au début, valeurs initiales, parcours remis à 1", async ({ page }) => {
        await openWith(page)
        await openTest(page)
        await choose(page, /Prendre la lanterne/, textOf(page, READER.texts.lumiere))
        await expect(textOf(page, "courage 1")).toBeVisible()

        await debugOf(page).getByRole("button", { name: "Recommencer" }).click()

        await expect(h2(page, "Le phare")).toBeVisible()
        await expect(textOf(page, "courage 0")).toBeVisible()
        await expect(parcours(page, 1)).toBeVisible()
        await expect(choiceButton(page, /Prendre la lanterne/)).toBeVisible() // le choix unique est de nouveau proposé
    })
})

// ---------------------------------------------------------------------------------------------------------
// Fermeture : Éditer, Échap, Retour au studio
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — test : fermeture", () => {
    test("« Éditer » ferme le test, sélectionne le nœud courant et l'ouvre dans le panneau « Élément »", async ({ page }) => {
        await openWith(page)
        await openTest(page)
        await choose(page, /Prendre la lanterne/, textOf(page, READER.texts.lumiere))

        await debugOf(page).getByRole("button", { name: "Éditer" }).click()

        await expect(dialogOf(page)).toHaveCount(0)
        await expect(panelOf(page).getByRole("heading", { level: 2, name: "Salle claire", exact: true })).toBeVisible()
        await expect(nodeOf(page, "Page Salle claire")).toBeVisible()
    })

    test("Échap ferme le test et sélectionne le nœud courant", async ({ page }) => {
        await openWith(page)
        await openTest(page)

        await page.keyboard.press("Escape")

        await expect(dialogOf(page)).toHaveCount(0)
        await expect(panelOf(page).getByRole("heading", { level: 2, name: "Le phare", exact: true })).toBeVisible()
    })

    test("« Retour au studio » ferme le test", async ({ page }) => {
        await openWith(page)
        await openTest(page)

        await backToStudio(page).click()

        await expect(dialogOf(page)).toHaveCount(0)
        await expect(nodeOf(page, "Début")).toBeVisible()
    })

    test("l'historique Annuler / Rétablir du canevas est gardé : une modification faite avant le test s'annule après", async ({ page }) => {
        await openWith(page)
        await selectNode(page, "Page Le phare")
        await field(page, "Titre").fill("Le phare noir")
        await expect(nodeOf(page, "Page Le phare noir")).toBeVisible()
        await testerButton(page).click()
        await expect(h2(page, "Le phare noir")).toBeVisible() // le test utilise la modification
        await backToStudio(page).click()
        await expect(dialogOf(page)).toHaveCount(0)

        await page.getByRole("button", { name: "Annuler", exact: true }).click()

        await expect(nodeOf(page, "Page Le phare")).toBeVisible()
        await expect(nodeOf(page, "Page Le phare noir")).toHaveCount(0)
    })
})

// ---------------------------------------------------------------------------------------------------------
// Graphe utilisé, lecture impossible, aucune écriture
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — test : graphe du canevas et lecture impossible", () => {
    test("le graphe du canevas est utilisé tel quel, modifications non enregistrées comprises", async ({ page }) => {
        const { slug } = await openWith(page)
        // Les enregistrements sont retenus : la modification n'atteint jamais la base pendant ce test
        await page.route((url) => url.pathname === `/api/story/${slug}`, (route) => (route.request().method() === "PUT" ? undefined : route.continue()))
        await selectNode(page, "Page Le phare")
        await field(page, "Paragraphe 1").fill("Texte tout neuf, pas encore enregistré.")

        await testerButton(page).click()

        await expect(textOf(page, "Texte tout neuf, pas encore enregistré.")).toBeVisible()
        const saved = await storedFull(page.request, slug)
        expect(JSON.stringify(saved)).not.toContain("Texte tout neuf")
    })

    test("aucune écriture pendant un test : ni POST /api/read, ni marque-page", async ({ page }) => {
        await openWith(page)
        const requests: string[] = []
        page.on("request", (request) => {
            if (/\/api\/(read|bookmark)/.test(new URL(request.url()).pathname)) requests.push(`${request.method()} ${request.url()}`)
        })

        await openTest(page)
        await choose(page, /Prendre la lanterne/, textOf(page, READER.texts.lumiere))
        await choose(page, /Monter/, h2(page, "La lumière"))
        await debugOf(page).getByRole("button", { name: "Recommencer" }).click()
        await expect(h2(page, "Le phare")).toBeVisible()

        expect(requests).toEqual([])
    })

    test("Début sans suite : « Ce passage mène nulle part : vérifie les liens du Début et des aiguillages. » et « Recommencer »", async ({ page }) => {
        await openWith(page, graphOf([startNode()]))

        await testerButton(page).click()

        await expect(dialogOf(page)).toBeVisible()
        await expect(textOf(page, "Ce passage mène nulle part : vérifie les liens du Début et des aiguillages.")).toBeVisible()
        await expect(dialogOf(page).getByRole("button", { name: "Recommencer" }).first()).toBeVisible()
        await page.keyboard.press("Escape")
        await expect(dialogOf(page)).toHaveCount(0) // on peut toujours fermer
    })

    test("aiguillage sans issue atteint par « Y aller » : même message ; « Recommencer » repart du début", async ({ page }) => {
        await openWith(page, deadRouterGraph())
        await testerButton(page).click()
        await expect(h2(page, "Le phare")).toBeVisible()

        await goTo(page, "Aiguillage · Impasse")

        await expect(textOf(page, "Ce passage mène nulle part : vérifie les liens du Début et des aiguillages.")).toBeVisible()

        await dialogOf(page).getByRole("button", { name: "Recommencer" }).first().click()

        await expect(h2(page, "Le phare")).toBeVisible()
        await expect(dialogOf(page).getByText("Ce passage mène nulle part")).toHaveCount(0)
    })
})
