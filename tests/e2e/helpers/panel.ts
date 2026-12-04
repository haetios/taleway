/**
 * Helpers E2E du panneau latéral du studio (contrat « Étape panneau latéral », docs/DESIGN.md §5) :
 * locators du panneau et du rail, saisie dans les contrôles (select natif ou groupe d'options), graphe stocké complet.
 */

import { expect, type APIRequestContext, type Page } from "@playwright/test"
import { canvasOf } from "./studio"
import type { Json } from "../../helpers/story-graph"

export const panelOf = (page: Page) => page.getByRole("complementary", { name: "Panneau" })
export const railOf = (page: Page) => page.getByRole("navigation", { name: "Panneaux" })
/** Bouton du rail : « Élément », « Variables », « Réduire le panneau » / « Ouvrir le panneau ». */
export const railButton = (page: Page, name: string) => railOf(page).getByRole("button", { name, exact: true })
/** Bouton du panneau (nom exact). */
export const panelButton = (page: Page, name: string | RegExp) =>
    panelOf(page).getByRole("button", typeof name === "string" ? { name, exact: true } : { name })
/** Champ du panneau par son libellé exact (« Titre » ne doit pas attraper « Afficher le titre au lecteur »). */
export const field = (page: Page, label: string, nth = 0) => panelOf(page).getByLabel(label, { exact: true }).nth(nth)
/** Ligne d'une liste du panneau (choix, sorties) contenant `text`. */
export const rowOf = (page: Page, text: string) => panelOf(page).getByRole("listitem").filter({ hasText: text })

/** Place un nœud de fixture à une position précise (nœuds bien espacés : aucun chevauchement à l'écran). */
export const at = (node: Json, x: number, y: number): Json => ({ ...node, position: { x, y } })

/** Choix d'une option dans un contrôle du panneau : `<select>` natif, ou groupe d'options (segmenté / radios). */
export async function choose(page: Page, label: string, option: string, nth = 0) {
    const panel = panelOf(page)
    const control = panel
        .getByLabel(label, { exact: true })
        .or(panel.getByRole("radiogroup", { name: label, exact: true }))
        .or(panel.getByRole("group", { name: label, exact: true }))
        .nth(nth)
    await expect(control, `contrôle « ${label} » du panneau`).toBeVisible()
    const isSelect = await control.evaluate((el) => el.tagName === "SELECT")
    if (isSelect) {
        const texts = (await control.locator("option").allTextContents()).map((t) => t.trim())
        const index = texts.includes(option) ? texts.indexOf(option) : texts.findIndex((t) => t.includes(option))
        expect(index, `option « ${option} » dans « ${label} » (options : ${texts.join(" | ")})`).toBeGreaterThanOrEqual(0)
        await control.selectOption({ index })
    } else {
        await control
            .getByRole("radio", { name: option, exact: true })
            .or(control.getByRole("button", { name: option, exact: true }))
            .or(control.getByText(option, { exact: true }))
            .first()
            .click()
    }
}

/** Clic sur un point libre du canevas (fractions de sa boîte) : désélectionne, ou pose un nœud si un outil est actif. */
export async function clickCanvasAt(page: Page, slot: { fx: number; fy: number }) {
    const box = await canvasOf(page).boundingBox()
    expect(box, "région « Canevas » affichée").not.toBeNull()
    const x = box!.x + box!.width * slot.fx
    const y = box!.y + box!.height * slot.fy
    await page.mouse.move(x, y, { steps: 3 })
    await page.mouse.click(x, y)
}


// --- Graphe stocké (relu par l'API comme l'auteur) -------------------------------------------------------

export type Stored = { nodes: Json[]; edges: Json[]; variables: Json[] }

export async function storedFull(request: APIRequestContext, slug: string): Promise<Stored> {
    const res = await request.get(`/api/story/${slug}?withGraph=true`)
    expect(res.status(), `GET /api/story/${slug}?withGraph=true`).toBe(200)
    return (await res.json()).data.graph
}

export const nodeById = (graph: Stored, id: string) => graph.nodes.find((n) => n.id === id)!
export const edgeById = (graph: Stored, id: string) => graph.edges.find((e) => e.id === id)!
export const dataOf = (item: Json | undefined) => (item?.data ?? {}) as Json
export const variableById = (graph: Stored, id: string) => graph.variables.find((v) => v.id === id)!
