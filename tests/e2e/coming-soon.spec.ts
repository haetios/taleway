/**
 * Pages « Bientôt » (décision PO 2026-12-03, docs/DESIGN.md §5 « Pages à venir ») : /studio, /studio/{id},
 * /read/{slug} et /library en attendant leur construction. Chacune répond 200 (ni 404, ni 500) et affiche
 * un H1, « Bientôt disponible. », une phrase et le bouton « Explorer les histoires » → `/`.
 * Visiteur déconnecté : ces pages sont publiques le temps qu'elles soient vides.
 */

import { expect, test, type Page } from "@playwright/test"

const main = (page: Page) => page.getByRole("main")

const PAGES = [
    { path: "/studio", title: "Studio", sentence: "Le studio d'écriture arrive bientôt : tu pourras y créer tes romans interactifs." },
    // Hypothèse : la page d'une histoire du studio reprend la page Studio (à confirmer, cf. rapport)
    { path: "/studio/123", title: "Studio", sentence: "Le studio d'écriture arrive bientôt : tu pourras y créer tes romans interactifs." },
    { path: "/read/un-slug", title: "Lecteur", sentence: "La lecture des histoires arrive bientôt." },
    { path: "/library", title: "Bibliothèque", sentence: "Ta bibliothèque arrive bientôt : tu y retrouveras les histoires que tu lis." },
]

test.describe("Pages « Bientôt »", () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    for (const { path, title, sentence } of PAGES) {
        test(`${path} : statut 200, H1 « ${title} », « Bientôt disponible. » et sa phrase`, async ({ page }) => {
            const response = await page.goto(path)

            expect(response!.status()).toBe(200)
            await expect(main(page).getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible()
            await expect(main(page).getByText("Bientôt disponible.")).toBeVisible()
            await expect(main(page).getByText(sentence)).toBeVisible()
        })
    }

    test("« Explorer les histoires » ramène au catalogue /", async ({ page }) => {
        await page.goto("/library")
        const explore = main(page).getByRole("link", { name: "Explorer les histoires" })
        await expect(explore).toHaveAttribute("href", "/")

        await explore.click()

        await expect(page).toHaveURL((url) => url.pathname === "/")
        await expect(page.getByRole("main").getByRole("heading", { level: 1, name: "Explorer", exact: true })).toBeVisible()
    })

    test("« Créer une histoire » du header mène à une page Studio fonctionnelle (pas d'erreur)", async ({ page }) => {
        await page.goto("/")
        const create = page.getByRole("banner").getByRole("link", { name: "Créer une histoire" }).filter({ visible: true })

        await create.click()

        await expect(page).toHaveURL((url) => url.pathname === "/studio")
        await expect(main(page).getByRole("heading", { level: 1, name: "Studio", exact: true })).toBeVisible()
    })
})
