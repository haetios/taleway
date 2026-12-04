/**
 * Pages « Bientôt » (décision PO 2026-12-03, docs/DESIGN.md §5 « Pages à venir ») : /read/{slug} en attendant
 * sa construction (/library : tests/e2e/library.spec.ts ; /studio et /studio/{slug} : tests/e2e/studio.spec.ts).
 * Elle répond 200 (ni 404, ni 500) et affiche un H1, « Bientôt disponible. », une phrase et le bouton
 * « Explorer les histoires » → `/`. Visiteur déconnecté : publique le temps qu'elle soit vide.
 */

import { expect, test, type Page } from "@playwright/test"

const main = (page: Page) => page.getByRole("main")

const PAGES = [
    { path: "/read/un-slug", title: "Lecteur", sentence: "La lecture des histoires arrive bientôt." },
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
        await page.goto("/read/un-slug")
        const explore = main(page).getByRole("link", { name: "Explorer les histoires" })
        await expect(explore).toHaveAttribute("href", "/")

        await explore.click()

        await expect(page).toHaveURL((url) => url.pathname === "/")
        await expect(page.getByRole("main").getByRole("heading", { level: 1, name: "Explorer", exact: true })).toBeVisible()
    })

    test("« Créer une histoire » du header mène à « Mes histoires » (/studio, plus « Bientôt »)", async ({ page }) => {
        await page.goto("/")
        const create = page.getByRole("banner").getByRole("link", { name: "Créer une histoire" }).filter({ visible: true })

        await create.click()

        await expect(page).toHaveURL((url) => url.pathname === "/studio")
        await expect(main(page).getByRole("heading", { level: 1, name: "Mes histoires", exact: true })).toBeVisible()
    })
})
