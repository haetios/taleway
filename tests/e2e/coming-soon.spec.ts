/**
 * Historique : pages « Bientôt » (décision PO 2026-12-03, docs/DESIGN.md §5). Plus aucune ne subsiste :
 * /library et /studio sont construits, et le lecteur /read/{slug} aussi (tests/e2e/reader.spec.ts — ce n'est plus
 * une page « Bientôt »). Reste ici le lien d'en-tête « Créer une histoire », qui mène à « Mes histoires ».
 */

import { expect, test, type Page } from "@playwright/test"

const main = (page: Page) => page.getByRole("main")

test.describe("En-tête — « Créer une histoire »", () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test("« Créer une histoire » du header mène à « Mes histoires » (/studio, plus « Bientôt »)", async ({ page }) => {
        await page.goto("/")
        const create = page.getByRole("banner").getByRole("link", { name: "Créer une histoire" }).filter({ visible: true })

        await create.click()

        await expect(page).toHaveURL((url) => url.pathname === "/studio")
        await expect(main(page).getByRole("heading", { level: 1, name: "Mes histoires", exact: true })).toBeVisible()
    })
})
