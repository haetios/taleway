/**
 * Helpers E2E du studio (`/studio`, `/studio/{slug}`) : histoires de fixtures via l'API, locators du canevas
 * (noms accessibles du contrat « Étape canevas », docs/DESIGN.md §5) et gestes souris (placement, liens, glisser).
 */

import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test"
import { choiceEdge, endNode, graphOf, nextEdge, pageNode, startNode, type Json } from "../../helpers/story-graph"

// --- Fixtures d'histoires (session de `page.request`, ou de tout contexte de requêtes) -------------------

type Requester = APIRequestContext

/** Crée un brouillon (Début seul) et renvoie son slug ; `graph` le remplace ensuite (et `status` le publie). */
export async function createDraft(
    request: Requester,
    title: string,
    options: { graph?: Json; status?: "published" } = {},
): Promise<string> {
    const created = await request.post("/api/story", { data: { title } })
    expect(created.status(), `POST /api/story « ${title} »`).toBe(201)
    const { slug } = (await created.json()).data as { slug: string }
    if (options.graph) {
        const updated = await request.put(`/api/story/${slug}`, {
            data: { graph: options.graph, ...(options.status ? { status: options.status } : {}) },
        })
        expect(updated.status(), `PUT /api/story/${slug}`).toBe(200)
    }
    return slug
}

/** Graphe stocké (lu comme l'auteur : `?withGraph=true`). */
export async function storedGraph(request: Requester, slug: string): Promise<{ nodes: Json[]; edges: Json[] }> {
    const res = await request.get(`/api/story/${slug}?withGraph=true`)
    expect(res.status(), `GET /api/story/${slug}?withGraph=true`).toBe(200)
    return (await res.json()).data.graph
}

const at = (node: Json, x: number, y: number): Json => ({ ...node, position: { x, y } })

/** Début → page → fin, nœuds bien espacés (aucun chevauchement à l'écran) : publiable, aucune alerte. */
export function spreadPublishableGraph(): Json {
    return graphOf(
        [at(startNode(), 0, 0), at(pageNode("p1"), 450, 0), at(endNode("e1"), 900, 0)],
        [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1", { label: "Continuer" })],
    )
}

// --- Locators --------------------------------------------------------------------------------------------

export const canvasOf = (page: Page) => page.getByRole("region", { name: "Canevas" })
export const toolbarOf = (page: Page) => page.getByRole("toolbar", { name: "Outils" })
/** Nœud par son nom accessible exact (« Début », « Page Nouvelle page », « Fin Nouvelle fin »…). */
export const nodeOf = (page: Page, name: string) => canvasOf(page).getByLabel(name, { exact: true })
/** Libellé d'un choix : bouton posé sur l'arête. */
export const choiceLabel = (page: Page, label: string) => canvasOf(page).getByRole("button", { name: label, exact: true })
/** État de sauvegarde (les toasts sont aussi des `status` : on filtre sur le texte). */
export const saveStatus = (page: Page) => page.getByRole("status").filter({ hasText: /enregistr/i })
/** Compteur d'alertes du badge de stats (« 1 alerte », « 2 alertes », « Aucune alerte »). */
export function alertBadge(page: Page, count: number): Locator {
    const pattern = count === 0 ? /Aucune alerte/ : new RegExp(`(^|\\D)${count} alertes?(\\D|$)`)
    return page.getByText(pattern).first()
}

/** Ouvre le canevas d'une histoire et attend son hydratation (le Début, rendu par le client, est visible). */
export async function openCanvas(page: Page, slug: string) {
    await page.goto(`/studio/${slug}`)
    await expect(nodeOf(page, "Début")).toBeVisible()
}

// --- Gestes ----------------------------------------------------------------------------------------------

/** Point du canevas en fractions de sa boîte (0–1) : évite barre d'outils, badge, zoom et minimap (bords). */
export async function pointIn(page: Page, fx: number, fy: number) {
    const box = await canvasOf(page).boundingBox()
    expect(box, "région « Canevas » affichée").not.toBeNull()
    return { x: box!.x + box!.width * fx, y: box!.y + box!.height * fy }
}

/** Zones libres du canevas (le Début d'une histoire neuve est cadré au centre). */
export const SLOTS = {
    topRight: { fx: 0.8, fy: 0.3 },
    bottomRight: { fx: 0.8, fy: 0.7 },
    topLeft: { fx: 0.2, fy: 0.3 },
    bottomLeft: { fx: 0.2, fy: 0.7 },
    bottomCenter: { fx: 0.5, fy: 0.8 },
}

export type Tool = "Page" | "Fin" | "Aiguillage" | "Note"

/** Outil de la barre → clic sur le canevas : pose le nœud. Un outil resté actif est d'abord annulé (Échap). */
export async function placeNode(page: Page, tool: Tool, slot: { fx: number; fy: number }) {
    const button = toolbarOf(page).getByRole("button", { name: tool })
    if ((await button.getAttribute("aria-pressed")) === "true") await page.keyboard.press("Escape")
    await button.click()
    await expect(button).toHaveAttribute("aria-pressed", "true")
    const { x, y } = await pointIn(page, slot.fx, slot.fy)
    await page.mouse.move(x, y, { steps: 3 })
    await page.mouse.click(x, y)
}

async function centerOf(locator: Locator) {
    await expect(locator).toBeVisible()
    const box = (await locator.boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** Glisse de `from` (centre d'un élément) vers un point, par étapes (le canevas ignore les sauts instantanés). */
export async function dragToPoint(page: Page, from: Locator, to: { x: number; y: number }) {
    const start = await centerOf(from)
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move((start.x + to.x) / 2, (start.y + to.y) / 2, { steps: 8 })
    await page.mouse.move(to.x, to.y, { steps: 8 })
    await page.mouse.up()
}

/** Lien : glisse la poignée « Sortie » du nœud source vers la poignée « Entrée » du nœud cible. */
export async function linkNodes(page: Page, sourceName: string, targetName: string) {
    const target = await centerOf(nodeOf(page, targetName).getByLabel("Entrée", { exact: true }))
    await dragToPoint(page, nodeOf(page, sourceName).getByLabel("Sortie", { exact: true }), target)
}

/** Lien lâché dans le vide, à une zone libre du canevas. */
export async function dragLinkToEmpty(page: Page, sourceName: string, slot: { fx: number; fy: number }) {
    const { x, y } = await pointIn(page, slot.fx, slot.fy)
    await dragToPoint(page, nodeOf(page, sourceName).getByLabel("Sortie", { exact: true }), { x, y })
}

/** Sélectionne un nœud (clic près de son coin haut-gauche : en-tête, hors poignées et boutons). */
export async function selectNode(page: Page, name: string) {
    await nodeOf(page, name).click({ position: { x: 14, y: 10 } })
}
