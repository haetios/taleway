/**
 * Pages légales : mentions légales `/legal`, politique de confidentialité `/privacy`, CGU `/terms`
 * (demande PO : « crée les mentions légales, la politique de confidentialité et les CGU avec ce que tu sais
 * du projet (les CGV arriveront plus tard) »). Décisions PO 2026-12-03 : éditeur particulier non
 * professionnel anonyme (hébergeur Vercel + contact contact@taleway.co), âge minimum 15 ans.
 *
 * On ne teste PAS le texte juridique complet (fragile) : seulement les repères décidés.
 * Pages publiques : aucun test ne se connecte.
 */

import { expect, test, type Page } from "@playwright/test"

test.use({ viewport: { width: 1280, height: 900 } })

const main = (page: Page) => page.getByRole("main")

const PAGES = [
    { path: "/legal", title: "Mentions légales", footerLink: "Mentions légales" },
    { path: "/privacy", title: "Politique de confidentialité", footerLink: "Confidentialité" },
    { path: "/terms", title: "Conditions générales d'utilisation", footerLink: "CGU" },
]

test.describe("Pages légales — repères communs", () => {
    for (const { path, title, footerLink } of PAGES) {
        test(`${path} : statut 200 sans session, H1 « ${title} », date de mise à jour et contact`, async ({ page }) => {
            const response = await page.goto(path)

            expect(response!.status()).toBe(200)
            await expect(main(page).getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible()
            await expect(main(page).getByText("Dernière mise à jour : 3 décembre 2026")).toBeVisible()
            await expect(main(page).locator('a[href="mailto:contact@taleway.co"]').first()).toBeVisible()
        })

        test(`le lien « ${footerLink} » du pied de page mène à ${path}`, async ({ page }) => {
            await page.goto("/")
            const link = page.getByRole("contentinfo").getByRole("link", { name: footerLink, exact: true })
            await expect(link).toHaveAttribute("href", path)

            await link.click()

            await expect(page).toHaveURL((url) => url.pathname === path)
            await expect(main(page).getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible()
        })
    }
})

test.describe("Pages légales — contenu propre à chaque page", () => {
    test("mentions légales : l'hébergeur Vercel est indiqué", async ({ page }) => {
        await page.goto("/legal")

        await expect(main(page).getByText(/Vercel/).first()).toBeVisible()
    })

    test("confidentialité : mentionne la CNIL et renvoie vers /settings (suppression du compte, modification des données)", async ({ page }) => {
        await page.goto("/privacy")

        await expect(main(page).getByText(/CNIL/).first()).toBeVisible()
        await expect(main(page).locator('a[href="/settings"]').first()).toBeVisible()
    })

    test("CGU : âge minimum de 15 ans et lien vers la politique de confidentialité", async ({ page }) => {
        await page.goto("/terms")

        await expect(main(page).getByText(/15 ans/).first()).toBeVisible()
        await expect(main(page).locator('a[href="/privacy"]').first()).toBeVisible()
    })
})

test.describe("Page de connexion — acceptation des CGU", () => {
    test("la saisie de l'e-mail mentionne les CGU et la politique de confidentialité, avec leurs liens", async ({ page }) => {
        await page.goto("/auth")

        await expect(page.getByLabel("Adresse e-mail")).toBeVisible()
        await expect(main(page).getByText("En continuant, tu acceptes les CGU et la politique de confidentialité.")).toBeVisible()
        await expect(main(page).getByRole("link", { name: "CGU", exact: true })).toHaveAttribute("href", "/terms")
        await expect(main(page).getByRole("link", { name: "politique de confidentialité", exact: true })).toHaveAttribute(
            "href",
            "/privacy",
        )
    })
})
