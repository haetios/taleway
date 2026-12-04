/**
 * Retour après connexion : `/auth?next=…` (demande du PO : « Ajoute le ?next= sur /auth pour revenir à l'histoire »).
 * Réponses du PO : TOUS les liens « Se connecter » (et « Choisir mon pseudo ») portent `?next=` (lecteur, header bureau et
 * menu mobile, bibliothèque, studio…) : on revient toujours à la page où l'on était ; seulement une adresse du site, jamais
 * un autre domaine ; après la création du pseudo aussi ; OAuth Google / Discord compris.
 *
 * Les hrefs de la bibliothèque, du studio et du lecteur sont vérifiés dans library.spec.ts, studio.spec.ts et reader.spec.ts
 * (là où ces pages sont testées) ; ici : le header, le menu mobile, la page /auth elle-même et le parcours de connexion
 * par le vrai formulaire (code reçu par e-mail via Mailpit), pour prouver la redirection.
 *
 * Idempotence : chaque test crée ses comptes (e-mail et pseudo uniques par appel).
 */

import { expect, test, type Locator, type Page } from "@playwright/test"
import { createTestUser } from "../helpers/auth"
import { getNewOtpCode, inboxSnapshot } from "../helpers/mailpit"
import { login, runId } from "./helpers/auth"
import { createAuthor, createStory, type Author, type CreatedStory } from "./helpers/stories"

const DESKTOP = { width: 1280, height: 900 }
const MOBILE = { width: 390, height: 844 }

/** Page du site sans dépendance (statique, sans fixture) pour vérifier un retour. */
const TERMS = "/terms"
const TERMS_NEXT = "/auth?next=%2Fterms"

// --------------------------------------------------------------------------- Locators et gestes

const visible = (locator: Locator) => locator.filter({ visible: true })
const header = (page: Page) => page.getByRole("banner")
const headerLink = (page: Page, name: string) => visible(header(page).getByRole("link", { name, exact: true }))

/** Ouvre le menu mobile (le clic avant l'hydratation est perdu : on reclique tant que le panneau n'est pas ouvert). */
async function openMenu(page: Page) {
    const button = header(page).getByRole("button", { name: /menu/i })
    await expect(button).toBeVisible()
    await expect(async () => {
        if ((await button.getAttribute("aria-expanded")) !== "true") await button.click()
        await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 })
    }).toPass({ timeout: 15_000 })
}

/**
 * Étape « e-mail » → « code » de /auth par le formulaire, puis saisie du code reçu (Mailpit).
 * L'étape e-mail n'est affichée qu'une fois la page hydratée (elle remplace un squelette de chargement) :
 * le formulaire ne peut donc pas être envoyé « à nu » (rechargement qui perdrait le `next`).
 */
async function requestAndEnterCode(page: Page, email: string) {
    const seen = await inboxSnapshot(email) // ignore d'éventuels anciens codes de ce compte
    const field = page.getByLabel("Adresse e-mail")
    await expect(field).toBeVisible()
    await field.fill(email)
    await page.getByRole("button", { name: "Recevoir mon code" }).click()
    await expect(page.getByRole("heading", { name: "Vérifie tes e-mails" })).toBeVisible()

    const code = await getNewOtpCode(email, seen)
    await page.getByLabel("Chiffre 1 sur 6").fill(code) // 6 chiffres d'un coup : le composant les répartit et valide
}

/** URL courante : pathname + query (sans l'origine). */
const currentPath = (page: Page) => {
    const url = new URL(page.url())
    return url.pathname + url.search
}

/** Intercepte le départ OAuth (la navigation vers le provider n'a pas lieu) et renvoie les URL demandées. */
async function captureOAuthStarts(page: Page): Promise<URL[]> {
    const started: URL[] = []
    await page.route("**/api/auth/oauth/**", (route) => {
        started.push(new URL(route.request().url()))
        return route.fulfill({ status: 200, contentType: "text/plain", body: "oauth" })
    })
    return started
}

// --------------------------------------------------------------------------- Liens du header

test.describe("Liens « Se connecter » du header — retour à la page courante", () => {
    test.use({ viewport: DESKTOP })

    for (const [path, href] of [
        ["/?q=horreur", "/auth?next=%2F%3Fq%3Dhorreur"], // la recherche est conservée
        [TERMS, TERMS_NEXT],
        ["/", "/auth"], // revenir à l'accueil est déjà le comportement par défaut : pas de next
    ] as const) {
        test(`visiteur sur ${path} : href ${href}`, async ({ page }) => {
            await page.goto(path)

            await expect(headerLink(page, "Se connecter")).toHaveAttribute("href", href)
        })
    }

    test("sur /auth : pas de next (pas de boucle), même si la page a un next", async ({ page }) => {
        await page.goto("/auth?next=%2Fterms")

        await expect(headerLink(page, "Se connecter")).toHaveAttribute("href", "/auth")
    })

    test("navigation côté client : le lien suit la page courante (sans rechargement)", async ({ page }) => {
        await page.goto("/")
        await expect(headerLink(page, "Se connecter")).toHaveAttribute("href", "/auth")

        await page.getByRole("contentinfo").getByRole("link", { name: "CGU", exact: true }).click()

        await expect(page).toHaveURL((url) => url.pathname === TERMS)
        await expect(headerLink(page, "Se connecter")).toHaveAttribute("href", TERMS_NEXT)
    })

    test("connecté sans pseudo : « Choisir mon pseudo » porte aussi le next", async ({ page }) => {
        await login(page, { withProfile: false })
        await page.goto(TERMS)

        await expect(headerLink(page, "Choisir mon pseudo")).toHaveAttribute("href", TERMS_NEXT)
    })
})

test.describe("Menu mobile (< 768 px) — retour à la page courante", () => {
    test.use({ viewport: MOBILE })

    test("visiteur : « Se connecter » du panneau porte le next de la page", async ({ page }) => {
        await page.goto(TERMS)
        await openMenu(page)

        await expect(headerLink(page, "Se connecter")).toHaveAttribute("href", TERMS_NEXT)
    })

    test("connecté sans pseudo : « Choisir mon pseudo » du panneau porte le next de la page", async ({ page }) => {
        await login(page, { withProfile: false })
        await page.goto(TERMS)
        await openMenu(page)

        await expect(headerLink(page, "Choisir mon pseudo")).toHaveAttribute("href", TERMS_NEXT)
    })
})

// --------------------------------------------------------------------------- Connexion par le formulaire

test.describe("/auth?next= — connexion par le formulaire, puis retour sur la page", () => {
    test.use({ viewport: DESKTOP })

    let author: Author
    let story: CreatedStory

    test.beforeAll(async ({ playwright }, testInfo) => {
        testInfo.setTimeout(120_000)
        author = await createAuthor(playwright, testInfo)
        story = await createStory(author, `Retour ${runId().replace(/_/g, "")}`)
    })

    test.afterAll(async () => {
        await author?.api.dispose()
    })

    test("depuis le lecteur : « Se connecter » → /auth?next=/read/{slug} ; compte existant, code saisi → retour sur l'histoire, connecté", async ({ page }) => {
        const user = await createTestUser("nxtlogin", { viaEmail: true })
        await page.goto(`/read/${story.slug}`)
        await expect(page.getByRole("heading", { level: 1, name: story.title, exact: true })).toBeVisible()

        await header(page).getByRole("link", { name: "Se connecter" }).first().click()
        await expect(page).toHaveURL((url) => url.pathname === "/auth")
        expect(currentPath(page)).toBe(`/auth?next=${encodeURIComponent(`/read/${story.slug}`)}`)

        await requestAndEnterCode(page, user.email)

        await expect(page).toHaveURL((url) => url.pathname === `/read/${story.slug}`, { timeout: 20_000 })
        await expect(page.getByRole("heading", { level: 1, name: story.title, exact: true })).toBeVisible()
        await expect(page.getByRole("link", { name: "Se connecter" })).toHaveCount(0) // la session est ouverte
    })

    test("compte neuf : code → étape « Choisis ton pseudo » → après « Créer mon profil », retour sur la page (avec sa query)", async ({ page }) => {
        const id = runId()
        await page.goto(`/auth?next=${encodeURIComponent(`${TERMS}?from=${id}`)}`)

        await requestAndEnterCode(page, `e2e-nxt-${id}@taleway.dev`)
        await expect(page.getByRole("heading", { name: "Choisis ton pseudo" })).toBeVisible()
        await page.getByLabel("Pseudo").fill(`e2e_${id}`)
        await page.getByRole("button", { name: "Créer mon profil" }).click()

        await expect(page).toHaveURL((url) => url.pathname === TERMS && url.searchParams.get("from") === id, { timeout: 20_000 })
    })

    test("next vers un autre domaine : ignoré, retour à l'accueil du site", async ({ page }, testInfo) => {
        const user = await createTestUser("nxtevil", { viaEmail: true })
        await page.goto(`/auth?next=${encodeURIComponent("//evil.com/phishing")}`)

        await requestAndEnterCode(page, user.email)

        const origin = new URL(testInfo.project.use.baseURL!).origin
        await expect(page).toHaveURL((url) => url.origin === origin && url.pathname === "/", { timeout: 20_000 })
    })

    test("déjà connecté (avec pseudo) en ouvrant /auth?next= : redirigé directement vers la page", async ({ page }) => {
        await login(page)

        await page.goto("/auth?next=%2Fterms")

        await expect(page).toHaveURL((url) => url.pathname === TERMS, { timeout: 20_000 })
    })

    test("déjà connecté avec un next invalide : redirigé vers l'accueil, pas vers l'adresse donnée", async ({ page }, testInfo) => {
        await login(page)

        await page.goto(`/auth?next=${encodeURIComponent("https://evil.com")}`)

        const origin = new URL(testInfo.project.use.baseURL!).origin
        await expect(page).toHaveURL((url) => url.origin === origin && url.pathname === "/", { timeout: 20_000 })
    })
})

// --------------------------------------------------------------------------- OAuth

test.describe("/auth?next= — Google / Discord", () => {
    test.use({ viewport: DESKTOP })

    for (const [provider, label] of [
        ["google", "Continuer avec Google"],
        ["discord", "Continuer avec Discord"],
    ] as const) {
        test(`« ${label} » transmet le next à /api/auth/oauth/${provider}`, async ({ page }) => {
            const started = await captureOAuthStarts(page)
            await page.goto("/auth?next=%2Fread%2Fphare-abc234")

            await page.getByRole("button", { name: label }).click()

            await expect.poll(() => started.length).toBe(1)
            expect(started[0].pathname).toBe(`/api/auth/oauth/${provider}`)
            expect(started[0].searchParams.get("next")).toBe("/read/phare-abc234")
        })
    }

    test("sans next : le départ OAuth n'en porte pas", async ({ page }) => {
        const started = await captureOAuthStarts(page)
        await page.goto("/auth")

        await page.getByRole("button", { name: "Continuer avec Google" }).click()

        await expect.poll(() => started.length).toBe(1)
        expect(started[0].searchParams.has("next")).toBe(false)
    })

    test("retour OAuth en erreur : l'alerte s'affiche et le next est gardé pour la connexion suivante", async ({ page }) => {
        const started = await captureOAuthStarts(page)

        await page.goto("/auth?error=access_denied&next=%2Fterms")

        await expect(page.getByText("Connexion annulée")).toBeVisible()
        await page.getByRole("button", { name: "Continuer avec Discord" }).click()
        await expect.poll(() => started.length).toBe(1)
        expect(started[0].searchParams.get("next")).toBe(TERMS)
    })
})
