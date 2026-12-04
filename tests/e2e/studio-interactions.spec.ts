/**
 * Studio, retours du PO sur le panneau et la souris (décisions PO 2026-12-04, docs/DESIGN.md §5 : lignes « Souris »,
 * « Clic droit = menu contextuel », « Retours du PO (2026-12-04) »).
 * Demande : « La panneau est coupé (pas assez large). Poubelle rouge (tout ce qui est suppression doit être en rouge).
 * Pas besoin du sous-texte [« Afficher le titre au lecteur »]. Pas besoin du sous-texte entre parenthèses
 * [« Choix unique »]. L'icone de fermeture du panneau doit être en haut. Toutes les icones doivent être à gauche
 * [pastille d'un choix]. Que penses-tu de ça : clic molette = bouger canva; clic gauche = sélection; molette = zoom;
 * clic droit; double clic (sur noeud ou lien) = ouverture du panneau. »
 * Le rouge des suppressions est du style pur : pas de test (on ne teste pas les classes CSS).
 * Chaque test crée son utilisateur et son histoire (quota de création par utilisateur).
 */

import { expect, test, type Locator, type Page } from "@playwright/test"
import { choiceEdge, endNode, graphOf, nextEdge, pageNode, startNode, variable, type Json } from "../helpers/story-graph"
import { login, runId } from "./helpers/auth"
import { at, clickCanvasAt, field, panelOf, railButton, railOf } from "./helpers/panel"
import {
    SLOTS,
    alertBadge,
    choiceLabel,
    createDraft,
    nodeOf,
    openCanvas,
    pointIn,
    selectNode,
    storedGraph,
} from "./helpers/studio"

test.use({ viewport: { width: 1600, height: 900 } })

/** Début → « Le phare » → « La fin » (choix « Continuer »), nœuds espacés : aucune alerte, rien ne se chevauche. */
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
const END = "Fin La fin"

/** Connecte un auteur, crée l'histoire de fixture et ouvre son canevas hydraté. */
async function openWith(page: Page, graph: Json = lighthouse()) {
    await login(page)
    const slug = await createDraft(page.request, `Interactions ${runId()}`, { graph })
    await openCanvas(page, slug)
    return slug
}

const boxOf = async (locator: Locator) => {
    await expect(locator).toBeVisible()
    return (await locator.boundingBox())!
}

/** Attend N images d'animation : laisse jouer une éventuelle transition de zoom avant de constater son absence. */
const settle = (page: Page, frames = 30) =>
    page.evaluate(
        (n) =>
            new Promise<void>((resolve) => {
                const tick = (left: number) => (left <= 0 ? resolve() : requestAnimationFrame(() => tick(left - 1)))
                tick(n)
            }),
        frames,
    )

/** Clic droit (ou autre bouton) sur une zone libre du canevas ; renvoie le point cliqué. */
async function clickEmpty(page: Page, slot: { fx: number; fy: number }, button: "left" | "right" = "right") {
    const point = await pointIn(page, slot.fx, slot.fy)
    await page.mouse.move(point.x, point.y, { steps: 3 })
    await page.mouse.click(point.x, point.y, { button })
    return point
}

const menuOf = (page: Page) => page.getByRole("menu")
const menuItem = (page: Page, name: string) => menuOf(page).getByRole("menuitem", { name, exact: true })

/** Clic droit sur un nœud (près de son coin haut-gauche : en-tête, hors poignées et boutons). */
const rightClickNode = (page: Page, name: string) => nodeOf(page, name).click({ button: "right", position: { x: 14, y: 10 } })

// ---------------------------------------------------------------------------------------------------------
// Souris : sélection
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — souris : sélection", () => {
    test("clic gauche glissé dans le vide : sélection par zone (Suppr retire les deux nœuds), le canevas ne bouge pas", async ({ page }) => {
        await openWith(page)
        const startBefore = await boxOf(nodeOf(page, "Début"))
        const p1 = await boxOf(nodeOf(page, PAGE))
        const e1 = await boxOf(nodeOf(page, END))

        // Part d'un point vide au-dessus à gauche de la page, finit sous la fin : le Début reste hors zone.
        const from = { x: p1.x - 30, y: p1.y - 40 }
        const to = { x: e1.x + e1.width + 30, y: e1.y + e1.height + 40 }
        await page.mouse.move(from.x, from.y)
        await page.mouse.down()
        await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 8 })
        await page.mouse.move(to.x, to.y, { steps: 8 })
        await page.mouse.up()
        await page.keyboard.press("Delete")

        await expect(nodeOf(page, PAGE)).toHaveCount(0)
        await expect(nodeOf(page, END)).toHaveCount(0)
        await expect(nodeOf(page, "Début")).toBeVisible()
        // Un glisser dans le vide ne déplace plus le canevas.
        const startAfter = await boxOf(nodeOf(page, "Début"))
        expect(startAfter.x).toBeCloseTo(startBefore.x, 0)
        expect(startAfter.y).toBeCloseTo(startBefore.y, 0)
    })

    test("Maj + clic : sélection multiple (Suppr retire les deux nœuds cliqués, pas le Début)", async ({ page }) => {
        await openWith(page)

        await selectNode(page, PAGE)
        await nodeOf(page, END).click({ position: { x: 14, y: 10 }, modifiers: ["Shift"] })
        await page.keyboard.press("Delete")

        await expect(nodeOf(page, PAGE)).toHaveCount(0)
        await expect(nodeOf(page, END)).toHaveCount(0)
        await expect(nodeOf(page, "Début")).toBeVisible()
    })
})

// ---------------------------------------------------------------------------------------------------------
// Souris : déplacer le canevas, zoom
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — souris : déplacement du canevas et zoom", () => {
    /**
     * Déplace le canevas de (dx, dy) et vérifie que TOUT bouge ensemble (le Début et la page gardent leur écart :
     * c'est le canevas qui glisse, aucun nœud n'est déplacé, donc aucune position enregistrée ne change).
     */
    async function expectCanvasPanned(page: Page, pan: () => Promise<void>, dx: number, dy: number) {
        const start = nodeOf(page, "Début")
        const p1 = nodeOf(page, PAGE)
        const startBefore = await boxOf(start)
        const p1Before = await boxOf(p1)

        await pan()

        // `toBeCloseTo(n, -1)` : écart < 5 px.
        await expect.poll(async () => (await boxOf(start)).x - startBefore.x).toBeCloseTo(dx, -1)
        await expect.poll(async () => (await boxOf(start)).y - startBefore.y).toBeCloseTo(dy, -1)
        await expect.poll(async () => (await boxOf(p1)).x - p1Before.x).toBeCloseTo(dx, -1)
        await expect.poll(async () => (await boxOf(p1)).y - p1Before.y).toBeCloseTo(dy, -1)
    }

    async function dragEmpty(page: Page, button: "left" | "middle", dx: number, dy: number) {
        const from = await pointIn(page, SLOTS.bottomLeft.fx, SLOTS.bottomLeft.fy)
        await page.mouse.move(from.x, from.y)
        await page.mouse.down({ button })
        await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 8 })
        await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 })
        await page.mouse.up({ button })
    }

    test("Espace + glisser : le canevas se déplace, aucun nœud n'est déplacé", async ({ page }) => {
        await openWith(page)

        await expectCanvasPanned(
            page,
            async () => {
                await page.keyboard.down("Space")
                await dragEmpty(page, "left", 150, -60)
                await page.keyboard.up("Space")
            },
            150,
            -60,
        )
    })

    test("clic molette glissé : le canevas se déplace, aucun nœud n'est déplacé", async ({ page }) => {
        await openWith(page)

        await expectCanvasPanned(page, () => dragEmpty(page, "middle", -120, 80), -120, 80)
    })

    test("molette : zoom (la taille des nœuds change à l'écran)", async ({ page }) => {
        await openWith(page)
        const before = (await boxOf(nodeOf(page, PAGE))).width
        const point = await pointIn(page, SLOTS.bottomLeft.fx, SLOTS.bottomLeft.fy)
        await page.mouse.move(point.x, point.y)

        await page.mouse.wheel(0, -400)

        await expect.poll(async () => Math.abs((await boxOf(nodeOf(page, PAGE))).width - before) / before).toBeGreaterThan(0.05)
    })

    test("double-clic dans le vide : plus de zoom (taille des nœuds inchangée)", async ({ page }) => {
        await openWith(page)
        const before = await boxOf(nodeOf(page, PAGE))
        const point = await pointIn(page, SLOTS.bottomLeft.fx, SLOTS.bottomLeft.fy)

        await page.mouse.dblclick(point.x, point.y)
        await settle(page) // une transition de zoom (~250 ms) aurait eu le temps de se jouer

        const after = await boxOf(nodeOf(page, PAGE))
        expect(after.width).toBeCloseTo(before.width, 0)
        expect(after.x).toBeCloseTo(before.x, 0)
    })
})

// ---------------------------------------------------------------------------------------------------------
// Souris : double-clic = ouvre le panneau
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — souris : double-clic ouvre le panneau", () => {
    test("double-clic sur une page, panneau réduit : le panneau s'ouvre et le focus est sur « Titre »", async ({ page }) => {
        await openWith(page)
        await railButton(page, "Réduire le panneau").click()
        await expect(panelOf(page)).toBeHidden()

        await nodeOf(page, PAGE).dblclick({ position: { x: 14, y: 10 } })

        await expect(panelOf(page)).toBeVisible()
        await expect(panelOf(page).getByRole("heading", { level: 2, name: "Le phare", exact: true })).toBeVisible()
        await expect(field(page, "Titre")).toBeFocused()
    })

    test("double-clic sur une page, panneau déjà ouvert : le focus va aussi sur « Titre »", async ({ page }) => {
        await openWith(page)
        await expect(panelOf(page)).toBeVisible()

        await nodeOf(page, PAGE).dblclick({ position: { x: 14, y: 10 } })

        await expect(field(page, "Titre")).toBeFocused()
    })

    test("double-clic sur la pastille d'un choix, panneau réduit : le panneau s'ouvre, focus sur « Texte du choix »", async ({ page }) => {
        await openWith(page)
        await railButton(page, "Réduire le panneau").click()
        await expect(panelOf(page)).toBeHidden()

        await choiceLabel(page, "Continuer").dblclick()

        await expect(panelOf(page)).toBeVisible()
        await expect(field(page, "Texte du choix")).toBeFocused()
        await expect(field(page, "Texte du choix")).toHaveValue("Continuer")
    })
})

// ---------------------------------------------------------------------------------------------------------
// Souris : clic droit = menu contextuel
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — clic droit : menu contextuel", () => {
    test("clic droit dans le vide : menu avec les quatre « … ici »", async ({ page }) => {
        await openWith(page)

        await clickEmpty(page, SLOTS.bottomLeft)

        await expect(menuOf(page)).toBeVisible()
        await expect(menuOf(page).getByRole("menuitem")).toHaveCount(4)
        for (const name of ["Nouvelle page ici", "Nouvelle fin ici", "Nouvel aiguillage ici", "Nouvelle note ici"]) {
            await expect(menuItem(page, name)).toBeVisible()
        }
    })

    test("« Nouvelle page ici » : « Page Nouvelle page » est posée à l'endroit du clic, le menu se ferme", async ({ page }) => {
        await openWith(page)
        await expect(nodeOf(page, "Page Nouvelle page")).toHaveCount(0)

        const point = await clickEmpty(page, SLOTS.bottomLeft)
        await menuItem(page, "Nouvelle page ici").click()

        const created = nodeOf(page, "Page Nouvelle page")
        await expect(created).toBeVisible()
        await expect(menuOf(page)).toBeHidden()
        // « À l'endroit du clic » : le point cliqué est dans le nœud (ou tout près, selon son ancrage).
        const box = (await created.boundingBox())!
        const margin = 40
        expect(point.x).toBeGreaterThanOrEqual(box.x - margin)
        expect(point.x).toBeLessThanOrEqual(box.x + box.width + margin)
        expect(point.y).toBeGreaterThanOrEqual(box.y - margin)
        expect(point.y).toBeLessThanOrEqual(box.y + box.height + margin)
    })

    test("« Nouvelle fin ici », « Nouvel aiguillage ici » et « Nouvelle note ici » créent leur nœud (enregistré)", async ({ page }) => {
        const slug = await openWith(page)

        await clickEmpty(page, SLOTS.bottomLeft)
        await menuItem(page, "Nouvelle fin ici").click()
        await expect(nodeOf(page, "Fin Nouvelle fin")).toBeVisible()
        await clickEmpty(page, SLOTS.bottomCenter)
        await menuItem(page, "Nouvel aiguillage ici").click()
        await expect(nodeOf(page, "Aiguillage Aiguillage")).toBeVisible()
        await clickEmpty(page, SLOTS.bottomRight)
        await menuItem(page, "Nouvelle note ici").click()

        await expect
            .poll(async () => (await storedGraph(page.request, slug)).nodes.map((n) => n.type).sort(), { timeout: 15_000 })
            .toEqual(["end", "end", "note", "page", "router", "start"])
    })

    test("Échap ferme le menu sans rien créer", async ({ page }) => {
        await openWith(page)
        await clickEmpty(page, SLOTS.bottomLeft)
        await expect(menuOf(page)).toBeVisible()

        await page.keyboard.press("Escape")

        await expect(menuOf(page)).toBeHidden()
        await expect(nodeOf(page, "Page Nouvelle page")).toHaveCount(0)
        await expect(alertBadge(page, 0)).toBeVisible()
    })

    test("un clic ailleurs ferme le menu sans rien créer", async ({ page }) => {
        await openWith(page)
        await clickEmpty(page, SLOTS.bottomLeft)
        await expect(menuOf(page)).toBeVisible()

        await clickCanvasAt(page, SLOTS.bottomCenter)

        await expect(menuOf(page)).toBeHidden()
        await expect(nodeOf(page, "Page Nouvelle page")).toHaveCount(0)
    })

    test("clic droit sur une page, panneau réduit : « Ouvrir dans le panneau » l'ouvre sur cette page ; pas d'entrées « … ici »", async ({ page }) => {
        await openWith(page)
        await railButton(page, "Réduire le panneau").click()
        await expect(panelOf(page)).toBeHidden()

        await rightClickNode(page, PAGE)

        await expect(menuItem(page, "Supprimer")).toBeVisible()
        await expect(menuItem(page, "Nouvelle page ici")).toHaveCount(0)
        await menuItem(page, "Ouvrir dans le panneau").click()
        await expect(panelOf(page)).toBeVisible()
        await expect(panelOf(page).getByRole("heading", { level: 2, name: "Le phare", exact: true })).toBeVisible()
    })

    test("clic droit sur une page puis « Supprimer » : la page disparaît avec son lien", async ({ page }) => {
        await openWith(page)

        await rightClickNode(page, PAGE)
        await menuItem(page, "Supprimer").click()

        await expect(nodeOf(page, PAGE)).toHaveCount(0)
        await expect(choiceLabel(page, "Continuer")).toHaveCount(0)
        await expect(nodeOf(page, "Début")).toBeVisible()
        await expect(nodeOf(page, END)).toBeVisible()
    })

    test("clic droit sur le Début : « Ouvrir dans le panneau » seulement, pas de « Supprimer »", async ({ page }) => {
        await openWith(page)

        await rightClickNode(page, "Début")

        await expect(menuItem(page, "Ouvrir dans le panneau")).toBeVisible()
        await expect(menuItem(page, "Supprimer")).toHaveCount(0)
    })

    test("clic droit sur la pastille d'un choix : « Ouvrir dans le panneau » et « Supprimer » (retire le lien)", async ({ page }) => {
        await openWith(page)

        await choiceLabel(page, "Continuer").click({ button: "right" })

        await expect(menuItem(page, "Ouvrir dans le panneau")).toBeVisible()
        await menuItem(page, "Supprimer").click()
        await expect(choiceLabel(page, "Continuer")).toHaveCount(0)
        await expect(nodeOf(page, PAGE)).toBeVisible()
        await expect(nodeOf(page, END)).toBeVisible()
    })
})

// ---------------------------------------------------------------------------------------------------------
// Panneau : rail, sous-textes, largeur
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — panneau : retours du PO", () => {
    test("rail : « Réduire le panneau » est le premier bouton, au-dessus de « Élément » ; réduit : « Ouvrir le panneau » en premier", async ({ page }) => {
        await openWith(page)

        const first = railOf(page).getByRole("button").first()
        await expect(first).toHaveAccessibleName("Réduire le panneau")
        const closeBox = await boxOf(railButton(page, "Réduire le panneau"))
        const elementBox = await boxOf(railButton(page, "Élément"))
        expect(closeBox.y).toBeLessThan(elementBox.y)

        await first.click()

        await expect(panelOf(page)).toBeHidden()
        await expect(railOf(page).getByRole("button").first()).toHaveAccessibleName("Ouvrir le panneau")
    })

    test("« Afficher le titre au lecteur » n'a plus de sous-texte", async ({ page }) => {
        await openWith(page)

        await selectNode(page, PAGE)

        await expect(field(page, "Afficher le titre au lecteur")).toBeVisible()
        await expect(panelOf(page).getByText(/repérer dans le studio/)).toHaveCount(0)
        await expect(field(page, "Afficher le titre au lecteur")).toHaveAccessibleDescription("")
    })

    test("« Choix unique » : sous-texte « Disparaît une fois pris. » sans parenthèses", async ({ page }) => {
        await openWith(page)

        await choiceLabel(page, "Continuer").click()

        await expect(field(page, "Choix unique")).toBeVisible()
        const hint = panelOf(page).getByText("Disparaît une fois pris.")
        await expect(hint).toBeVisible()
        await expect(hint).not.toContainText("(")
        await expect(panelOf(page).getByText(/utile dans les boucles/)).toHaveCount(0)
    })

    test("rien n'est coupé : panneau d'au moins 400 px, boutons « Ajouter un paragraphe / Image / Son » dans ses bords", async ({ page }) => {
        await openWith(page)

        await selectNode(page, PAGE)
        await expect(panelOf(page).getByRole("heading", { level: 2, name: "Le phare", exact: true })).toBeVisible()

        const panel = await boxOf(panelOf(page))
        expect(panel.width).toBeGreaterThanOrEqual(400)
        expect(panel.x + panel.width).toBeLessThanOrEqual(1600 + 0.5) // pas rogné par le bord de la fenêtre
        const buttons = [
            panelOf(page).getByRole("button", { name: "Ajouter un paragraphe", exact: true }),
            panelOf(page).getByRole("button", { name: /^Image/ }),
            panelOf(page).getByRole("button", { name: /^Son/ }),
        ]
        for (const button of buttons) {
            const box = await boxOf(button)
            expect(box.x, "bord gauche du bouton").toBeGreaterThanOrEqual(panel.x - 0.5)
            expect(box.x + box.width, "bord droit du bouton").toBeLessThanOrEqual(panel.x + panel.width + 0.5)
        }
    })
})

// ---------------------------------------------------------------------------------------------------------
// Canevas : pastille d'un choix
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — pastille d'un choix", () => {
    test("choix conditionnel avec effet et unique : toutes les icônes sont à gauche du libellé", async ({ page }) => {
        const graph = graphOf(
            [
                at(startNode(), 0, 0),
                at(pageNode("p1", { title: "Le phare" }), 450, 0),
                at(endNode("e1", { title: "La fin" }), 900, 0),
            ],
            [
                nextEdge("n1", "start", "p1"),
                choiceEdge("c1", "p1", "e1", {
                    label: "Continuer",
                    conditions: [[{ var: "v1", op: ">=", value: 1 }]],
                    whenUnmet: "locked",
                    effects: [{ var: "v1", op: "+=", value: 1 }],
                    once: true,
                }),
            ],
            [variable("v1", "courage", "number", 0)],
        )
        await openWith(page, graph)
        const pill = choiceLabel(page, "Continuer")
        await expect(pill).toBeVisible()

        // Géométrie réelle : position du texte du libellé, des icônes (svg) et de tout autre glyphe de la pastille.
        const layout = await pill.evaluate((el, label) => {
            const rangeRect = (node: Node) => {
                const range = document.createRange()
                range.selectNodeContents(node)
                return range.getBoundingClientRect()
            }
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
            let labelRect: DOMRect | null = null
            const otherGlyphs: number[] = []
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                const text = (node.textContent ?? "").trim()
                if (!text) continue
                if (text === label) labelRect = rangeRect(node)
                else otherGlyphs.push(rangeRect(node).right)
            }
            return {
                labelLeft: labelRect ? labelRect.left : null,
                icons: [...el.querySelectorAll("svg")].map((svg) => svg.getBoundingClientRect().right),
                otherGlyphs,
            }
        }, "Continuer")

        expect(layout.labelLeft, "texte « Continuer » trouvé dans la pastille").not.toBeNull()
        expect(layout.icons.length, "icônes condition + effet").toBeGreaterThanOrEqual(2)
        for (const right of [...layout.icons, ...layout.otherGlyphs]) expect(right).toBeLessThanOrEqual(layout.labelLeft! + 1)
    })
})
