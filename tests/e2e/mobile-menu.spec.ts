/**
 * Menu mobile du header (demande PO : « créer le menu mobile »).
 * - < 768 px    : barre = logo, « Créer une histoire », ☰ ; le panneau contient recherche, navigation, compte.
 * - 768–1023 px : barre = logo, nav, compte, « Créer une histoire », ☰ ; le panneau ne contient QUE la recherche
 *                 (décision PO : le compte reste dans la barre entre 768 et 1023 px).
 * - ≥ 1024 px   : pas de ☰, header desktop inchangé (recherche dans la barre).
 * Le panneau est une carte sous le header : on le cherche dans le landmark `banner`
 * (le footer contient aussi un lien « Explorer » → toujours scoper au header).
 */

import { expect, test, type Locator, type Page } from "@playwright/test"
import { login } from "./helpers/auth"

const MOBILE = { width: 390, height: 844 }
const TABLET = { width: 900, height: 1000 }
const DESKTOP = { width: 1280, height: 900 }

const PLACEHOLDER = "Titre, @auteur, :catégorie…"

/** Seuls les éléments réellement affichés (le header peut contenir des variantes masquées par CSS). */
const visible = (locator: Locator) => locator.filter({ visible: true })

const header = (page: Page) => page.getByRole("banner")
/** Bouton ☰ : nom accessible contenant « menu » (« Ouvrir le menu » / « Fermer le menu »). */
const menuButton = (page: Page) => header(page).getByRole("button", { name: /menu/i })
const searchField = (page: Page) => visible(header(page).getByLabel("Rechercher une histoire"))
const mainNav = (page: Page) => visible(header(page).getByRole("navigation", { name: "Navigation principale" }))
const headerLink = (page: Page, name: string) => visible(header(page).getByRole("link", { name, exact: true }))
const signInLink = (page: Page) => headerLink(page, "Se connecter")
const accountButton = (page: Page) => visible(header(page).getByRole("button", { name: "Mon compte" }))

/**
 * Ouvre le panneau. Le bouton est rendu côté serveur : un clic avant l'hydratation est perdu,
 * d'où le retry — on ne reclique que si le panneau n'est pas déjà ouvert (sinon on le refermerait).
 */
async function openMenu(page: Page) {
    const button = menuButton(page)
    await expect(button).toBeVisible()
    await expect(async () => {
        if ((await button.getAttribute("aria-expanded")) !== "true") await button.click()
        await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 })
    }).toPass({ timeout: 15_000 })
    await expect(searchField(page)).toBeVisible()
}

/** Panneau fermé : bouton à jour et recherche (présente seulement dans le panneau sous 1024 px) masquée. */
async function expectMenuClosed(page: Page) {
    await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false")
    await expect(searchField(page)).toHaveCount(0)
}

test.describe("Header — barre selon la largeur (déconnecté)", () => {
    for (const width of [375, 767]) {
        test(`< 768 px (${width} px) : logo, « Créer une histoire » et ☰ ; ni nav, ni compte, ni recherche`, async ({ page }) => {
            await page.setViewportSize({ width, height: 844 })
            await page.goto("/")

            await expect(visible(header(page).getByRole("link", { name: "Taleway — accueil" }))).toHaveCount(1)
            await expect(headerLink(page, "Créer une histoire")).toHaveCount(1)
            await expect(menuButton(page)).toBeVisible()
            await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false")

            await expect(mainNav(page)).toHaveCount(0)
            await expect(signInLink(page)).toHaveCount(0)
            await expect(searchField(page)).toHaveCount(0)
        })
    }

    for (const width of [768, 1023]) {
        test(`768–1023 px (${width} px) : nav, « Se connecter », « Créer une histoire » et ☰ dans la barre ; recherche masquée`, async ({ page }) => {
            await page.setViewportSize({ width, height: 900 })
            await page.goto("/")

            await expect(mainNav(page)).toHaveCount(1)
            await expect(signInLink(page)).toHaveCount(1)
            await expect(headerLink(page, "Créer une histoire")).toHaveCount(1)
            await expect(menuButton(page)).toBeVisible()
            await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false")
            await expect(searchField(page)).toHaveCount(0)
        })
    }

    for (const width of [1024, 1280]) {
        test(`≥ 1024 px (${width} px) : pas de ☰, recherche et nav dans la barre`, async ({ page }) => {
            await page.setViewportSize({ width, height: 900 })
            await page.goto("/")

            await expect(searchField(page)).toHaveCount(1)
            await expect(mainNav(page)).toHaveCount(1)
            await expect(visible(menuButton(page))).toHaveCount(0)
        })
    }
})

test.describe("Menu mobile < 768 px — déconnecté", () => {
    test.use({ viewport: MOBILE })

    test("☰ ouvre le panneau : recherche, navigation avec lien actif, « Se connecter »", async ({ page }) => {
        await page.goto("/")
        await openMenu(page)

        await expect(menuButton(page)).toHaveAccessibleName(/menu/i)
        await expect(searchField(page)).toHaveAttribute("placeholder", PLACEHOLDER)

        await expect(headerLink(page, "Explorer")).toHaveAttribute("href", "/")
        await expect(headerLink(page, "Explorer")).toHaveAttribute("aria-current", "page")
        await expect(headerLink(page, "Bibliothèque")).toHaveAttribute("href", "/library")
        await expect(headerLink(page, "Bibliothèque")).not.toHaveAttribute("aria-current", "page")
        // On vérifie seulement la cible (la page Studio est couverte par coming-soon.spec.ts)
        await expect(headerLink(page, "Studio")).toHaveAttribute("href", "/studio")

        await expect(signInLink(page)).toHaveAttribute("href", "/auth")
    })

    test("un second clic sur ☰ referme le panneau", async ({ page }) => {
        await page.goto("/")
        await openMenu(page)

        await menuButton(page).click()
        await expectMenuClosed(page)
        await expect(headerLink(page, "Explorer")).toHaveCount(0)
    })

    test("Échap referme le panneau et rend le focus au bouton ☰", async ({ page }) => {
        await page.goto("/")
        await openMenu(page)

        // Focus dans le panneau (cas le plus exigeant : le champ ne doit pas absorber Échap)
        await searchField(page).click()
        await page.keyboard.press("Escape")

        await expectMenuClosed(page)
        await expect(menuButton(page)).toBeFocused()
    })

    test("un clic hors du header referme le panneau", async ({ page }) => {
        await page.goto("/")
        await openMenu(page)

        // Clic réel aux coordonnées d'un texte inerte du footer (atteint aussi un éventuel fond d'overlay)
        const outside = page.getByRole("contentinfo").getByText("Romans interactifs à lire et à écrire")
        await outside.scrollIntoViewIfNeeded()
        const box = await outside.boundingBox()
        expect(box).not.toBeNull()
        await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2)

        await expectMenuClosed(page)
        await expect(page).toHaveURL((url) => url.pathname === "/")
    })

    test("suivre un lien du panneau referme le panneau (lien actif suivant la page)", async ({ page }) => {
        // Page « Bientôt » : le header y est rendu et marque « Bibliothèque » comme page courante
        await page.goto("/library")
        await openMenu(page)
        await expect(headerLink(page, "Bibliothèque")).toHaveAttribute("aria-current", "page")
        await expect(headerLink(page, "Explorer")).not.toHaveAttribute("aria-current", "page")

        await headerLink(page, "Explorer").click()

        await expect(page).toHaveURL((url) => url.pathname === "/")
        await expectMenuClosed(page)
    })

    test("Entrée dans la recherche navigue vers /?q=… et referme le panneau", async ({ page }) => {
        await page.goto("/")
        await openMenu(page)

        // Même page (/) avant et après : la fermeture ne peut pas reposer sur un changement de pathname
        await searchField(page).fill("dragon #quête")
        await searchField(page).press("Enter")

        await expect(page).toHaveURL((url) => url.pathname === "/" && url.searchParams.get("q") === "dragon #quête")
        await expectMenuClosed(page)
    })

    test("retour arrière du navigateur (popstate) referme le panneau", async ({ page }) => {
        await page.goto("/")
        // Signal d'hydratation observable : un clic sur ☰ n'a d'effet (aria-expanded) que si le header est
        // hydraté. openMenu retente le clic jusque-là ; on referme ensuite pour repartir d'un panneau fermé.
        // Sans cela, le hash et l'ouverture se faisaient avant l'hydratation, donc avant que l'écouteur
        // popstate (et l'état d'historique du routeur Next) soient en place → test instable sous charge.
        await openMenu(page)
        await menuButton(page).click()
        await expectMenuClosed(page)

        // Entrée d'historique « / → /#e2e » : pathname ET query identiques des deux côtés. Le retour
        // ne change donc rien côté routeur Next (ni usePathname ni useSearchParams) : seul un écouteur
        // popstate peut refermer le panneau → ce test échoue si cet écouteur est absent.
        await page.evaluate(() => { window.location.hash = "e2e" })
        await expect(page).toHaveURL((url) => url.hash === "#e2e")

        // Marqueur posé sur window : s'il survit au retour, on est resté dans le même document (pas de rechargement)
        await page.evaluate(() => { (window as unknown as { __e2eDoc?: number }).__e2eDoc = 1 })
        await openMenu(page)

        await page.goBack()

        await expect(page).toHaveURL((url) => url.pathname === "/" && url.hash === "")
        expect(await page.evaluate(() => (window as unknown as { __e2eDoc?: number }).__e2eDoc)).toBe(1)
        await expectMenuClosed(page)
    })

    test("passer ≥ 1024 px referme le panneau (pas de doublon avec le header desktop)", async ({ page }) => {
        await page.goto("/")
        await openMenu(page)

        await page.setViewportSize(DESKTOP)
        await expect(visible(menuButton(page))).toHaveCount(0)
        await expect(searchField(page)).toHaveCount(1)
        await expect(headerLink(page, "Explorer")).toHaveCount(1)

        // De retour sous 1024 px, le panneau ne se rouvre pas tout seul
        await page.setViewportSize(MOBILE)
        await expectMenuClosed(page)
    })
})

// Décision PO « Compte » dans le menu < 768 px : l'état « Choisir mon pseudo » de la barre desktop y migre aussi
test.describe("Menu mobile < 768 px — session sans pseudo", () => {
    test.use({ viewport: MOBILE })

    test("le panneau propose « Choisir mon pseudo » (vers /auth) au lieu de « Se connecter »", async ({ page }) => {
        await login(page, { withProfile: false })
        await page.goto("/")

        await expect(headerLink(page, "Choisir mon pseudo")).toHaveCount(0)
        await openMenu(page)

        await expect(headerLink(page, "Choisir mon pseudo")).toHaveAttribute("href", "/auth")
        await expect(signInLink(page)).toHaveCount(0)
    })
})

test.describe("Menu mobile < 768 px — connecté", () => {
    test.use({ viewport: MOBILE })

    test("l'avatar quitte la barre ; le panneau affiche @pseudo et les liens du compte", async ({ page }) => {
        const { username } = await login(page)
        await page.goto("/")

        await expect(menuButton(page)).toBeVisible()
        await expect(accountButton(page)).toHaveCount(0)

        await openMenu(page)
        await expect(visible(header(page).getByText(`@${username}`))).toHaveCount(1)
        await expect(headerLink(page, "Mes histoires")).toHaveAttribute("href", "/studio")
        await expect(headerLink(page, "Ma bibliothèque")).toHaveAttribute("href", "/library")
        await expect(headerLink(page, "Paramètres")).toHaveAttribute("href", "/settings")
        await expect(visible(header(page).getByRole("button", { name: "Se déconnecter" }))).toHaveCount(1)
        await expect(signInLink(page)).toHaveCount(0)
        // La navigation reste accessible quand on est connecté
        await expect(headerLink(page, "Explorer")).toHaveCount(1)
    })

    test("« Se déconnecter » ferme la session : la page affiche ensuite « Se connecter »", async ({ page }) => {
        const { username } = await login(page)
        await page.goto("/")
        await openMenu(page)

        await visible(header(page).getByRole("button", { name: "Se déconnecter" })).click()

        // Le panneau peut s'être refermé après la déconnexion : openMenu ne reclique que si besoin
        await expect(async () => {
            await openMenu(page)
            await expect(signInLink(page)).toHaveCount(1, { timeout: 1_000 })
        }).toPass({ timeout: 20_000 })
        await expect(visible(header(page).getByText(`@${username}`))).toHaveCount(0)
    })
})

test.describe("Menu tablette 768–1023 px — recherche seule dans le panneau", () => {
    test.use({ viewport: TABLET })

    test("déconnecté : le panneau contient la recherche, sans dupliquer la nav ni « Se connecter »", async ({ page }) => {
        await page.goto("/")
        await openMenu(page)

        await expect(searchField(page)).toHaveAttribute("placeholder", PLACEHOLDER)
        await expect(mainNav(page)).toHaveCount(1)
        await expect(headerLink(page, "Explorer")).toHaveCount(1)
        await expect(headerLink(page, "Bibliothèque")).toHaveCount(1)
        await expect(headerLink(page, "Studio")).toHaveCount(1)
        await expect(signInLink(page)).toHaveCount(1)
    })

    // Décision PO : le compte reste dans la barre entre 768 et 1023 px
    test("connecté : l'avatar reste dans la barre et le panneau ne contient pas les liens du compte", async ({ page }) => {
        const { username } = await login(page)
        await page.goto("/")

        await expect(accountButton(page)).toHaveCount(1)
        await openMenu(page)

        await expect(accountButton(page)).toHaveCount(1)
        await expect(visible(header(page).getByText(`@${username}`))).toHaveCount(0)
        await expect(headerLink(page, "Mes histoires")).toHaveCount(0)
        await expect(visible(header(page).getByText("Se déconnecter"))).toHaveCount(0)
    })

    test("connecté : Échap ferme d'abord le menu « Mon compte », puis le panneau (couche la plus haute d'abord)", async ({ page }) => {
        await login(page)
        await page.goto("/")
        await openMenu(page)

        await accountButton(page).click()
        const accountMenu = page.getByRole("menu", { name: "Mon compte" })
        await expect(accountMenu).toBeVisible()

        // 1er Échap : seul le menu avatar se ferme, le panneau reste ouvert
        await page.keyboard.press("Escape")
        await expect(accountMenu).toBeHidden()
        await expect(accountButton(page)).toBeFocused()
        await expect(menuButton(page)).toHaveAttribute("aria-expanded", "true")
        await expect(searchField(page)).toBeVisible()

        // 2e Échap : le panneau se ferme et le focus revient sur ☰
        await page.keyboard.press("Escape")
        await expectMenuClosed(page)
        await expect(menuButton(page)).toBeFocused()
    })
})
