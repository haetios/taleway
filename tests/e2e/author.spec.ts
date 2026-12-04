/**
 * Page auteur `/@pseudo` (demande PO : « passe à la page auteur »).
 * Spec : docs/DESIGN.md §5 « Page auteur — `/@pseudo` » — décisions PO 2026-12-02/03 : bio, nombre
 * d'histoires, « Membre depuis », « Modifier mon profil » sur sa propre page, « Mon profil » dans le menu
 * du compte, liens « par @pseudo » des cartes → page auteur, grille + scroll infini comme l'accueil,
 * cartes SANS « par @pseudo » sur cette page (« Non, ligne masquée »), pseudo sensible à la casse.
 *
 * Base partagée : chaque describe crée ses auteurs (pseudo unique par run) et ne regarde que leurs
 * histoires. Les describes à fixtures tournent en mode « default » (un seul beforeAll par worker).
 * Les quotas (création 10/h/utilisateur) sont contournés pour la pagination par insertion SQL directe.
 * Les cartes sont vérifiées par leur href, sans naviguer vers /read/{slug} (tests/e2e/reader.spec.ts).
 */

import { expect, test, type Locator, type Page } from "@playwright/test"
import { getProfileIdByUsername, insertStories, setProfileCreatedAt } from "../helpers/db"
import { login, runId } from "./helpers/auth"
import { COVER_DATA_URL, createAuthor, createStory, type Author, type CreatedStory } from "./helpers/stories"

const DESKTOP = { width: 1280, height: 900 }
const MOBILE = { width: 390, height: 844 }

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const main = (page: Page) => page.getByRole("main")
const header = (page: Page) => page.getByRole("banner")
const visible = (locator: Locator) => locator.filter({ visible: true })

const profileUrl = (username: string) => `/@${username}`
/** Pathname d'une URL/href décodé (« %40 » ≡ « @ »). */
const decodedPath = (href: string, base: string) => decodeURIComponent(new URL(href, base).pathname)

const h1 = (page: Page, name: string) => main(page).getByRole("heading", { level: 1, name, exact: true })
/** Lien(s) vers le lecteur d'une histoire (couverture et/ou titre selon l'implémentation). */
const readLinks = (page: Page, slug: string) => main(page).locator(`a[href="/read/${slug}"]`)
/** Lien « Modifier mon profil » (bouton-lien, ou bouton) du contenu de la page. */
const editProfile = (page: Page) =>
    main(page).getByRole("link", { name: "Modifier mon profil" }).or(main(page).getByRole("button", { name: "Modifier mon profil" }))
/** Liens vers une page auteur (`/@…`, éventuellement `/%40…`) dans le contenu. */
const authorLinks = (page: Page) => main(page).locator('a[href^="/@"], a[href^="/%40"]')

// ---------------------------------------------------------------------------
// En-tête, histoires affichées, état vide, « Modifier mon profil »
// ---------------------------------------------------------------------------

test.describe("Page auteur — en-tête et histoires", () => {
    test.describe.configure({ mode: "default" })
    test.use({ viewport: DESKTOP })

    const BIO = `Bio e2e ${runId()}`
    let A: Author // bio, 2 publiées + 1 brouillon, inscrit en mars 2024
    let other: Author // une histoire publiée (ne doit jamais apparaître chez A)
    let D: Author // 1 seule histoire publiée, inscrit en août 2025
    let C: Author // aucune histoire publiée (un brouillon seulement), sans bio
    let manoir: CreatedStory
    let rivage: CreatedStory
    let brouillon: CreatedStory
    let autre: CreatedStory
    let solo: CreatedStory

    test.beforeAll(async ({ playwright }, testInfo) => {
        testInfo.setTimeout(120_000)
        const marker = runId().replace(/_/g, "")
        A = await createAuthor(playwright, testInfo)
        other = await createAuthor(playwright, testInfo)
        D = await createAuthor(playwright, testInfo)
        C = await createAuthor(playwright, testInfo)

        const bioRes = await A.api.put("/api/profile/settings", { data: { bio: BIO } })
        expect(bioRes.status(), "PUT /api/profile/settings (bio)").toBe(204)

        manoir = await createStory(A, `Manoir ${marker}`, { category: "horror", coverUrl: COVER_DATA_URL })
        rivage = await createStory(A, `Rivage ${marker}`, { category: "romance" })
        brouillon = await createStory(A, `Brouillon ${marker}`, { status: "draft" })
        autre = await createStory(other, `Autre ${marker}`)
        solo = await createStory(D, `Solo ${marker}`)
        await createStory(C, `Secret ${marker}`, { status: "draft" })

        // Dates d'inscription fixes (mi-mois, milieu de journée : insensible au fuseau)
        await setProfileCreatedAt(await getProfileIdByUsername(A.username), "2024-03-15T12:00:00Z")
        await setProfileCreatedAt(await getProfileIdByUsername(D.username), "2025-08-20T12:00:00Z")
    })

    test.afterAll(async () => {
        await Promise.all([A, other, D, C].map((a) => a?.api.dispose()))
    })

    test("en-tête : statut 200, avatar, H1 « @pseudo », bio, « 2 histoires publiées », « Membre depuis mars 2024 »", async ({ page }) => {
        const response = await page.goto(profileUrl(A.username))

        expect(response!.status()).toBe(200)
        await expect(h1(page, `@${A.username}`)).toBeVisible()
        await expect(main(page).getByRole("img", { name: new RegExp(escapeRegExp(A.username)) })).toBeVisible()
        await expect(main(page).getByText(BIO)).toBeVisible()
        // 2 publiées ; le brouillon n'est pas compté
        await expect(main(page).getByText(/(^|\D)2 histoires publiées/)).toBeVisible()
        await expect(main(page).getByText("Membre depuis mars 2024")).toBeVisible()
    })

    test("un seul récit publié : « 1 histoire publiée » (singulier) et mois accentué « août 2025 »", async ({ page }) => {
        await page.goto(profileUrl(D.username))

        await expect(h1(page, `@${D.username}`)).toBeVisible()
        await expect(main(page).getByText(/(^|\D)1 histoire publiée/)).toBeVisible()
        await expect(main(page).getByText(/(^|\D)1 histoires/)).toHaveCount(0)
        await expect(main(page).getByText("Membre depuis août 2025")).toBeVisible()
        await expect(readLinks(page, solo.slug).first()).toBeVisible()
    })

    test("grille : seulement SES histoires publiées (ni brouillon, ni celles d'un autre auteur)", async ({ page }) => {
        await page.goto(profileUrl(A.username))

        for (const story of [manoir, rivage]) {
            await expect(readLinks(page, story.slug).first()).toBeVisible()
            await expect(main(page).getByText(story.title).first()).toBeVisible()
        }
        await expect(readLinks(page, brouillon.slug)).toHaveCount(0)
        await expect(main(page).getByText(brouillon.title)).toHaveCount(0)
        await expect(readLinks(page, autre.slug)).toHaveCount(0)
        await expect(main(page).getByText(autre.title)).toHaveCount(0)
        // Pas d'état vide ni de bouton de pagination pour 2 histoires
        await expect(main(page).getByText(/n'a encore publié aucune histoire/)).toHaveCount(0)
        await expect(main(page).getByRole("button", { name: "Charger plus" })).toHaveCount(0)
    })

    test("cartes : badge de catégorie conservé, mais aucune ligne « par @pseudo » ni lien auteur (décision PO)", async ({ page }) => {
        await page.goto(profileUrl(A.username))
        await expect(readLinks(page, manoir.slug).first()).toBeVisible()

        await expect(main(page).getByText("Horreur", { exact: true })).toBeVisible()
        await expect(main(page).getByText(/par\s+@/)).toHaveCount(0)
        await expect(authorLinks(page)).toHaveCount(0)
    })

    test("auteur sans histoire publiée : « Aucune histoire publiée », message d'état vide, pas de bio ni de grille", async ({ page }) => {
        // C n'a qu'un brouillon : il ne compte pas
        await page.goto(profileUrl(C.username))

        await expect(h1(page, `@${C.username}`)).toBeVisible()
        await expect(main(page).getByText("Aucune histoire publiée", { exact: false }).first()).toBeVisible()
        await expect(main(page).getByText(`@${C.username} n'a encore publié aucune histoire.`)).toBeVisible()
        await expect(main(page).locator('a[href^="/read/"]')).toHaveCount(0)
        await expect(main(page).getByRole("button", { name: "Charger plus" })).toHaveCount(0)
        // Bio absente : aucune valeur « vide » rendue à sa place
        await expect(main(page).getByText(/\b(null|undefined)\b/)).toHaveCount(0)
    })

    test("« Modifier mon profil » : absent pour un visiteur déconnecté", async ({ page }) => {
        await page.goto(profileUrl(A.username))
        await expect(h1(page, `@${A.username}`)).toBeVisible()

        await expect(editProfile(page)).toHaveCount(0)
    })

    test("« Modifier mon profil » : absent sur la page d'un autre auteur quand on est connecté", async ({ page }) => {
        const { username } = await login(page)
        // Connecté : le header affiche « Mon compte » (preuve que la session est lue sur cette page)
        await page.goto(profileUrl(A.username))
        await expect(h1(page, `@${A.username}`)).toBeVisible()
        await expect(visible(header(page).getByRole("button", { name: "Mon compte" }))).toBeVisible()
        expect(username).not.toBe(A.username)

        await expect(editProfile(page)).toHaveCount(0)
    })

    test("pseudo inconnu : statut 404, « Auteur introuvable », « Explorer les histoires » ramène à /", async ({ page }) => {
        const response = await page.goto(profileUrl(`inconnu_${runId()}`))

        expect(response!.status()).toBe(404)
        await expect(h1(page, "Auteur introuvable")).toBeVisible()
        await expect(main(page).getByText("Ce pseudo n'existe pas ou a changé.")).toBeVisible()

        const explore = main(page).getByRole("link", { name: "Explorer les histoires" })
        await expect(explore).toHaveAttribute("href", "/")
        await explore.click()
        await expect(page).toHaveURL((url) => url.pathname === "/")
    })

    test("pseudo sensible à la casse : les MAJUSCULES d'un pseudo minuscule donnent un 404", async ({ page }) => {
        expect(A.username).toBe(A.username.toLowerCase())

        const response = await page.goto(profileUrl(A.username.toUpperCase()))

        expect(response!.status()).toBe(404)
        await expect(h1(page, "Auteur introuvable")).toBeVisible()
    })

    // Adresse technique /author/{pseudo} : redirection permanente vers /@pseudo (dette : elle répondait 200
    // avec un pseudo inconnu au lieu de finir en 404).
    test("/author/<pseudo> : redirection permanente (301/308) vers /@pseudo", async ({ request }) => {
        const res = await request.get(`/author/${A.username}`, { maxRedirects: 0 })

        expect([301, 308]).toContain(res.status())
        expect(decodedPath(res.headers()["location"], res.url())).toBe(profileUrl(A.username))
    })

    test("/author/<pseudo existant> : l'URL finale est /@pseudo et la page de l'auteur s'affiche", async ({ page }) => {
        const response = await page.goto(`/author/${A.username}`)

        expect(decodedPath(page.url(), page.url())).toBe(profileUrl(A.username))
        expect(response!.status()).toBe(200)
        await expect(h1(page, `@${A.username}`)).toBeVisible()
        await expect(main(page).getByText(/(^|\D)2 histoires publiées/)).toBeVisible()
    })

    test("/author/<pseudo inconnu> : l'URL finale est /@pseudo, statut final 404 et « Auteur introuvable »", async ({ page }) => {
        const unknown = `inconnu_${runId()}`
        const response = await page.goto(`/author/${unknown}`)

        expect(decodedPath(page.url(), page.url())).toBe(profileUrl(unknown))
        expect(response!.status()).toBe(404)
        await expect(h1(page, "Auteur introuvable")).toBeVisible()
        await expect(main(page).getByText("Ce pseudo n'existe pas ou a changé.")).toBeVisible()
    })
})

test.describe("Page auteur — sa propre page", () => {
    test.use({ viewport: DESKTOP })

    test("« Modifier mon profil » est affiché et mène à /settings", async ({ page }) => {
        const { username } = await login(page)
        await page.goto(profileUrl(username!))

        await expect(h1(page, `@${username}`)).toBeVisible()
        await expect(editProfile(page)).toBeVisible()
        await expect(editProfile(page)).toHaveAttribute("href", "/settings")

        await editProfile(page).click()

        await expect(page).toHaveURL((url) => url.pathname === "/settings")
    })

    test("une bio effacée n'est plus affichée", async ({ page }) => {
        const { username } = await login(page)
        const bio = `Ma bio ${runId()}`
        const set = await page.request.put("/api/profile/settings", { data: { bio } })
        expect(set.status(), "PUT bio").toBe(204)

        await page.goto(profileUrl(username!))
        await expect(main(page).getByText(bio)).toBeVisible()

        const cleared = await page.request.put("/api/profile/settings", { data: { bio: "" } })
        expect(cleared.status(), "PUT bio vide").toBe(204)
        await page.reload()

        await expect(h1(page, `@${username}`)).toBeVisible()
        await expect(main(page).getByText(bio)).toHaveCount(0)
    })
})

// ---------------------------------------------------------------------------
// Scroll infini : 24 histoires par page (une seule requête GET /api/story?authors=<uuid> par page)
// ---------------------------------------------------------------------------

test.describe("Page auteur — scroll infini", () => {
    test.describe.configure({ mode: "default" })
    test.use({ viewport: { width: 1280, height: 800 } })

    const TOTAL = 25
    let author: Author
    let outsider: Author
    /** Slugs dans l'ordre de création : slugs[0] = n°01 (la plus ancienne, affichée en dernier). */
    let slugs: string[]
    let draftSlug: string
    let outsiderStory: CreatedStory

    test.beforeAll(async ({ playwright }, testInfo) => {
        testInfo.setTimeout(120_000)
        author = await createAuthor(playwright, testInfo)
        outsider = await createAuthor(playwright, testInfo)
        const profileId = await getProfileIdByUsername(author.username)
        const S = `pag${runId().replace(/_/g, "")}`
        // 25 histoires d'UN auteur : quota API de 10/h → insertion SQL (helpers/db.ts)
        slugs = await insertStories(profileId, S, TOTAL)
        draftSlug = (await insertStories(profileId, `${S} brouillon`, 1, "draft"))[0]
        // Un autre auteur, plus récent : sans filtre par auteur il s'intercalerait en tête / sur la page 2
        outsiderStory = await createStory(outsider, `${S} intrus`)
    })

    test.afterAll(async () => {
        await Promise.all([author, outsider].map((a) => a?.api.dispose()))
    })

    const loadMore = (page: Page) => main(page).getByRole("button", { name: "Charger plus" })
    const nth = (n: number) => slugs[n - 1]

    async function expectFirstPageOnly(page: Page) {
        await expect(h1(page, `@${author.username}`)).toBeVisible()
        // Compteur = total publié (pas seulement les 24 chargées) ; le brouillon n'est pas compté
        await expect(main(page).getByText(/(^|\D)25 histoires publiées/)).toBeVisible()
        await expect(readLinks(page, nth(25)).first()).toBeVisible()
        await expect(readLinks(page, nth(2)).first()).toBeAttached()
        await expect(readLinks(page, nth(1))).toHaveCount(0)
        await expect(loadMore(page)).toHaveCount(1)
    }

    /** La grille ne contient que les 25 histoires de l'auteur, sans doublon, sans brouillon ni intrus. */
    async function expectOnlyOwnStories(page: Page) {
        const hrefs = await main(page).locator('a[href^="/read/"]').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute("href")))])
        expect(hrefs.sort()).toEqual(slugs.map((s) => `/read/${s}`).sort())
        await expect(readLinks(page, draftSlug)).toHaveCount(0)
        await expect(readLinks(page, outsiderStory.slug)).toHaveCount(0)
    }

    test("24 histoires d'abord, la suite se charge en approchant du bas, plus de bouton en fin de liste", async ({ page }) => {
        await page.goto(profileUrl(author.username))
        await expectFirstPageOnly(page)

        // Défilement réel (molette), répété tant que la suite n'est pas là (effet client à hydrater)
        await expect(async () => {
            await page.mouse.wheel(0, 20_000)
            await expect(readLinks(page, nth(1)).first()).toBeAttached({ timeout: 2_000 })
        }).toPass({ timeout: 30_000 })

        await expect(loadMore(page)).toHaveCount(0)
        await expectOnlyOwnStories(page)
    })

    test("« Charger plus » est utilisable au clavier (sans défiler)", async ({ page }) => {
        await page.goto(profileUrl(author.username))
        await expectFirstPageOnly(page)

        // Focus sans défilement : seule l'activation clavier du bouton peut charger la suite
        await expect(async () => {
            if ((await readLinks(page, nth(1)).count()) === 0) {
                await loadMore(page).evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }))
                await page.keyboard.press("Enter")
            }
            await expect(readLinks(page, nth(1)).first()).toBeAttached({ timeout: 2_000 })
        }).toPass({ timeout: 30_000 })

        await expect(loadMore(page)).toHaveCount(0)
        await expectOnlyOwnStories(page)
    })
})

// ---------------------------------------------------------------------------
// « Mon profil » dans le menu du compte
// ---------------------------------------------------------------------------

test.describe("Page auteur — « Mon profil » dans le menu du compte", () => {
    test("menu avatar (desktop) : « Mon profil » en tête des liens, mène à sa page", async ({ page }) => {
        await page.setViewportSize(DESKTOP)
        const { username } = await login(page)
        await page.goto("/")

        const account = visible(header(page).getByRole("button", { name: "Mon compte" }))
        const menu = page.getByRole("menu", { name: "Mon compte" })
        await expect(account).toBeVisible()
        // Le clic avant hydratation est perdu : on ne reclique que si le menu n'est pas ouvert
        await expect(async () => {
            if (!(await menu.isVisible())) await account.click()
            await expect(menu).toBeVisible({ timeout: 1_000 })
        }).toPass({ timeout: 15_000 })

        const first = menu.getByRole("menuitem").first()
        await expect(first).toHaveAccessibleName("Mon profil")
        const href = await first.getAttribute("href")
        expect(decodedPath(href!, page.url())).toBe(profileUrl(username!))

        await first.click()

        await expect(page).toHaveURL((url) => decodeURIComponent(url.pathname) === profileUrl(username!))
        await expect(h1(page, `@${username}`)).toBeVisible()
    })

    test("menu mobile (< 768 px) : « Mon profil » avant « Mes histoires », mène à sa page", async ({ page }) => {
        await page.setViewportSize(MOBILE)
        const { username } = await login(page)
        await page.goto("/")

        const burger = header(page).getByRole("button", { name: /menu/i })
        await expect(burger).toBeVisible()
        await expect(async () => {
            if ((await burger.getAttribute("aria-expanded")) !== "true") await burger.click()
            await expect(burger).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 })
        }).toPass({ timeout: 15_000 })

        const profile = visible(header(page).getByRole("link", { name: "Mon profil", exact: true }))
        await expect(profile).toHaveCount(1)
        const href = await profile.getAttribute("href")
        expect(decodedPath(href!, page.url())).toBe(profileUrl(username!))

        // « En tête des liens du compte » : avant « Mes histoires »
        const order = await visible(header(page).getByRole("link")).evaluateAll((els) => els.map((e) => e.textContent?.trim()))
        const at = (label: string) => order.findIndex((text) => text?.includes(label))
        expect(at("Mon profil")).toBeGreaterThanOrEqual(0)
        expect(at("Mon profil")).toBeLessThan(at("Mes histoires"))

        await profile.click()

        await expect(page).toHaveURL((url) => decodeURIComponent(url.pathname) === profileUrl(username!))
        await expect(h1(page, `@${username}`)).toBeVisible()
    })
})
