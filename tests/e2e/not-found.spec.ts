/**
 * Page introuvable (docs/DESIGN.md, « Page introuvable ») : le Header et le Footer du site vivent dans
 * `(client)/layout.tsx` ; une URL inconnue doit quand même afficher la navigation, pas la 404 brute de Next.
 */

import { expect, test } from "@playwright/test"
import { runId } from "./helpers/auth"

test.describe("Page introuvable", () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    test("URL inconnue : statut 404, header et footer du site, H1, explication et lien « Explorer les histoires »", async ({ page }) => {
        const response = await page.goto(`/nimporte-quoi-${runId()}`)

        expect(response!.status()).toBe(404)
        await expect(page.getByRole("banner")).toBeVisible()
        await expect(page.getByRole("contentinfo")).toBeVisible()
        await expect(page.getByRole("heading", { level: 1, name: "Page introuvable", exact: true })).toBeVisible()
        await expect(page.getByText("Cette page n'existe pas ou a été déplacée.")).toBeVisible()
        await expect(page.getByRole("link", { name: "Explorer les histoires" })).toHaveAttribute("href", "/")
    })
})
