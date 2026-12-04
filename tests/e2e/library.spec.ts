/**
 * Bibliothèque `/library` (demande PO : « crée la Bibliothèque (/library) qui, je pense, est plus simple
 * à mettre en place »). Décisions PO 2026-12-03 : « En cours seulement » = les histoires qui ont un
 * marque-page, de la plus récemment lue à la plus ancienne ; carte du catalogue + « Lu le … » +
 * « Reprendre » et « Retirer » (avec confirmation) ; visiteur déconnecté = invitation (pas de redirection).
 *
 * Fixtures : un auteur et ses histoires sont créés une fois (jamais modifiés ensuite) ; chaque test crée
 * SON lecteur (connexion API) et pose ses marque-pages en ouvrant les histoires (`POST /api/read/{slug}`), puis fixe leurs dates par
 * SQL (« Lu le … » et ordre déterministes). Les tests qui retirent des histoires n'agissent donc que sur
 * les marque-pages de leur propre lecteur.
 * Les cartes sont vérifiées par leur href, sans naviguer vers /read/{slug} (tests/e2e/reader.spec.ts).
 */

import { expect, test, type Page } from "@playwright/test"
import { getProfileIdByUsername, detachStory, setBookmarkUpdatedAt } from "../helpers/db"
import { login, runId } from "./helpers/auth"
import { COVER_DATA_URL, createAuthor, createStory, type Author, type CreatedStory } from "./helpers/stories"

test.use({ viewport: { width: 1280, height: 900 }, timezoneId: "Europe/Paris" })

const main = (page: Page) => page.getByRole("main")
const h1 = (page: Page) => main(page).getByRole("heading", { level: 1, name: "Bibliothèque", exact: true })
/** Carte d'une histoire de la bibliothèque (article contenant son titre). */
const card = (page: Page, title: string) => main(page).getByRole("article").filter({ hasText: title })
const cards = (page: Page) => main(page).getByRole("article")
const counter = (page: Page, n: number) =>
    main(page).getByText(new RegExp(`(^|\\D)${n}\\s+${n === 1 ? "histoire" : "histoires"}\\s+en\\s+cours`))
const anyCounter = (page: Page) => main(page).getByText(/histoires?\s+en\s+cours/)
const removeDialog = (page: Page) => page.getByRole("dialog", { name: "Retirer cette histoire ?" })
const decodedPath = (href: string, base: string) => decodeURIComponent(new URL(href, base).pathname)

/** Ouvre la modale « Retirer cette histoire ? » : un clic avant l'hydratation peut être perdu, on reclique. */
async function openRemoveDialog(page: Page, title: string) {
    const button = card(page, title).getByRole("button", { name: "Retirer" })
    await expect(async () => {
        if (!(await removeDialog(page).isVisible())) await button.click()
        await expect(removeDialog(page)).toBeVisible({ timeout: 3_000 })
    }).toPass({ timeout: 30_000 })
}

interface Fixtures {
    author: Author
    manoir: CreatedStory // horreur, avec couverture
    rivage: CreatedStory // romance, sans couverture
    orpheline: CreatedStory // sans auteur
    brouillon: CreatedStory // marque-page posé puis histoire repassée en brouillon
    autre: CreatedStory // marquée seulement par un autre lecteur
}

const READ_AT = {
    manoir: { iso: "2026-12-03T12:00:00Z", label: "Lu le 3 déc. 2026" },
    rivage: { iso: "2026-11-20T12:00:00Z", label: "Lu le 20 nov. 2026" },
    orpheline: { iso: "2026-02-05T12:00:00Z", label: "Lu le 5 févr. 2026" },
}

/**
 * Pose un marque-page pour l'utilisateur connecté de `page`, avec une date de dernière lecture fixée.
 * Le serveur l'écrit à l'ouverture de l'histoire (`POST /api/read/{slug}`) : `POST /api/bookmark` n'existe plus.
 */
async function bookmark(page: Page, username: string, story: CreatedStory, readAtIso?: string) {
    const res = await page.request.post(`/api/read/${story.slug}`, { data: {} })
    expect(res.status(), `POST /api/read/${story.slug}`).toBe(200)
    if (readAtIso) await setBookmarkUpdatedAt(await getProfileIdByUsername(username), story.id, readAtIso)
}

// ---------------------------------------------------------------------------
// Visiteur sans pseudo : invitation à se connecter
// ---------------------------------------------------------------------------

test.describe("Bibliothèque — non connecté", () => {
    const expectInvitation = async (page: Page) => {
        await expect(h1(page)).toBeVisible()
        await expect(main(page).getByText("Connecte-toi pour retrouver tes lectures sur tous tes appareils.")).toBeVisible()
        await expect(main(page).getByRole("link", { name: "Se connecter" })).toHaveAttribute("href", "/auth?next=%2Flibrary") // retour sur la bibliothèque après la connexion
        await expect(cards(page)).toHaveCount(0)
        await expect(anyCounter(page)).toHaveCount(0)
    }

    test("visiteur : statut 200 (pas de redirection) et invitation « Se connecter » → /auth?next=/library", async ({ page }) => {
        const response = await page.goto("/library")

        expect(response!.status()).toBe(200)
        expect(new URL(page.url()).pathname).toBe("/library")
        await expectInvitation(page)

        await main(page).getByRole("link", { name: "Se connecter" }).click()
        await expect(page).toHaveURL((url) => url.pathname === "/auth" && url.searchParams.get("next") === "/library")
    })

    test("session sans pseudo : même invitation (pas de bibliothèque sans profil)", async ({ page }) => {
        await login(page, { withProfile: false })

        const response = await page.goto("/library")

        expect(response!.status()).toBe(200)
        await expectInvitation(page)
    })
})

// ---------------------------------------------------------------------------
// Connecté : liste, cartes, état vide
// ---------------------------------------------------------------------------

test.describe("Bibliothèque — connecté", () => {
    test.describe.configure({ mode: "default" })

    let f: Fixtures

    test.beforeAll(async ({ playwright }, testInfo) => {
        testInfo.setTimeout(120_000)
        const marker = runId().replace(/_/g, "")
        const author = await createAuthor(playwright, testInfo)
        const manoir = await createStory(author, `Manoir ${marker}`, { category: "horror", coverUrl: COVER_DATA_URL })
        const rivage = await createStory(author, `Rivage ${marker}`, { category: "romance" })
        const orpheline = await createStory(author, `Orpheline ${marker}`)
        const brouillon = await createStory(author, `Brouillon ${marker}`)
        const autre = await createStory(author, `Autre ${marker}`)
        await detachStory(orpheline.id)
        f = { author, manoir, rivage, orpheline, brouillon, autre }
    })

    test("sans marque-page : état vide « Tu n'as encore commencé aucune histoire. » avec « Explorer les histoires » → /, compteur masqué", async ({ page }) => {
        await login(page)
        const response = await page.goto("/library")

        expect(response!.status()).toBe(200)
        await expect(h1(page)).toBeVisible()
        await expect(main(page).getByText("Tu n'as encore commencé aucune histoire.")).toBeVisible()
        await expect(main(page).getByRole("link", { name: "Explorer les histoires" })).toHaveAttribute("href", "/")
        await expect(anyCounter(page)).toHaveCount(0)
        await expect(cards(page)).toHaveCount(0)
        // Pas d'invitation à se connecter : on est connecté
        await expect(main(page).getByText("Connecte-toi pour retrouver tes lectures")).toHaveCount(0)
    })

    test("liste sémantique, ordre de dernière lecture décroissante, compteur « 3 histoires en cours »", async ({ page }) => {
        const me = await login(page)
        // Posés dans le désordre : l'ordre affiché suit la date de lecture, pas l'ordre de création
        await bookmark(page, me.username!, f.orpheline, READ_AT.orpheline.iso)
        await bookmark(page, me.username!, f.manoir, READ_AT.manoir.iso)
        await bookmark(page, me.username!, f.rivage, READ_AT.rivage.iso)

        await page.goto("/library")

        await expect(h1(page)).toBeVisible()
        await expect(counter(page, 3)).toBeVisible()
        // ul > li > article
        await expect(main(page).getByRole("list")).toBeVisible()
        await expect(main(page).getByRole("listitem")).toHaveCount(3)
        await expect(main(page).getByRole("listitem").getByRole("article")).toHaveCount(3)
        await expect(cards(page).nth(0)).toContainText(f.manoir.title)
        await expect(cards(page).nth(1)).toContainText(f.rivage.title)
        await expect(cards(page).nth(2)).toContainText(f.orpheline.title)
    })

    test("carte : badge de catégorie, titre → /read/{slug}, « par @pseudo » → page auteur, « Lu le … », « Reprendre » → /read/{slug}", async ({ page }) => {
        const me = await login(page)
        await bookmark(page, me.username!, f.manoir, READ_AT.manoir.iso)
        await bookmark(page, me.username!, f.rivage, READ_AT.rivage.iso)

        await page.goto("/library")

        const manoir = card(page, f.manoir.title)
        await expect(manoir).toBeVisible()
        await expect(manoir).toContainText("Horreur")
        await expect(manoir).toContainText(READ_AT.manoir.label)
        const title = manoir.getByRole("link", { name: f.manoir.title, exact: true }).first()
        await expect(title).toHaveAttribute("href", `/read/${f.manoir.slug}`)
        await expect(manoir.getByRole("link", { name: "Reprendre" })).toHaveAttribute("href", `/read/${f.manoir.slug}`)
        const author = manoir.getByRole("link", { name: `@${f.author.username}` })
        expect(decodedPath((await author.getAttribute("href"))!, page.url())).toBe(`/@${f.author.username}`)
        await expect(manoir.getByRole("button", { name: "Retirer" })).toBeVisible()

        // Deuxième carte : autre catégorie, autre date
        const rivage = card(page, f.rivage.title)
        await expect(rivage).toContainText("Romance")
        await expect(rivage).toContainText(READ_AT.rivage.label)
        await expect(rivage.getByRole("link", { name: "Reprendre" })).toHaveAttribute("href", `/read/${f.rivage.slug}`)
    })

    test("histoire sans auteur : pas de ligne « par @pseudo », mais « Lu le … » et « Reprendre » présents", async ({ page }) => {
        const me = await login(page)
        await bookmark(page, me.username!, f.orpheline, READ_AT.orpheline.iso)

        await page.goto("/library")

        const orphan = card(page, f.orpheline.title)
        await expect(orphan).toBeVisible()
        await expect(orphan).toContainText(READ_AT.orpheline.label)
        await expect(orphan.getByRole("link", { name: "Reprendre" })).toHaveAttribute("href", `/read/${f.orpheline.slug}`)
        await expect(orphan.locator('a[href^="/@"], a[href^="/%40"]')).toHaveCount(0)
        await expect(orphan).not.toContainText("par @")
    })

    test("n'affiche ni les marque-pages d'un autre lecteur, ni une histoire repassée en brouillon", async ({ page, playwright }, testInfo) => {
        // Un autre lecteur marque « Autre » (compte et contexte distincts)
        const otherReader = await createAuthor(playwright, testInfo)
        const otherBookmark = await otherReader.api.post(`/api/read/${f.autre.slug}`, { data: {} })
        expect(otherBookmark.status()).toBe(200)

        const me = await login(page)
        await bookmark(page, me.username!, f.manoir)
        await bookmark(page, me.username!, f.brouillon)
        // L'auteur repasse « Brouillon » en brouillon : le marque-page existe toujours mais n'est plus listé
        const draft = await f.author.api.put(`/api/story/${f.brouillon.slug}`, { data: { status: "draft" } })
        expect(draft.status()).toBe(200)

        await page.goto("/library")

        await expect(card(page, f.manoir.title)).toBeVisible()
        await expect(counter(page, 1)).toBeVisible()
        await expect(cards(page)).toHaveCount(1)
        await expect(main(page).getByText(f.autre.title)).toHaveCount(0)
        await expect(main(page).getByText(f.brouillon.title)).toHaveCount(0)
        await otherReader.api.dispose()
    })

    // -----------------------------------------------------------------------
    // Retirer
    // -----------------------------------------------------------------------

    test("« Retirer » ouvre la modale de confirmation ; « Annuler » la ferme sans rien changer", async ({ page }) => {
        const me = await login(page)
        await bookmark(page, me.username!, f.manoir, READ_AT.manoir.iso)
        await bookmark(page, me.username!, f.rivage, READ_AT.rivage.iso)
        await page.goto("/library")

        await openRemoveDialog(page, f.manoir.title)

        const dialog = removeDialog(page)
        await expect(dialog).toContainText(`« ${f.manoir.title} » quittera ta bibliothèque et ta progression sera perdue.`)
        await dialog.getByRole("button", { name: "Annuler" }).click()

        await expect(dialog).toBeHidden()
        await expect(cards(page)).toHaveCount(2)
        await expect(counter(page, 2)).toBeVisible()
        await expect(page.getByText("Histoire retirée de ta bibliothèque.")).toHaveCount(0)
        const still = await page.request.get(`/api/bookmark/${f.manoir.slug}`)
        expect(still.status()).toBe(200)
    })

    test("Échap ferme la modale de confirmation sans rien retirer", async ({ page }) => {
        const me = await login(page)
        await bookmark(page, me.username!, f.manoir, READ_AT.manoir.iso)
        await page.goto("/library")

        await openRemoveDialog(page, f.manoir.title)
        await page.keyboard.press("Escape")

        await expect(removeDialog(page)).toBeHidden()
        await expect(card(page, f.manoir.title)).toBeVisible()
    })

    test("confirmer « Retirer » : la carte disparaît, compteur à jour, toast, marque-page supprimé (rechargement)", async ({ page }) => {
        const me = await login(page)
        await bookmark(page, me.username!, f.manoir, READ_AT.manoir.iso)
        await bookmark(page, me.username!, f.rivage, READ_AT.rivage.iso)
        await page.goto("/library")
        await expect(counter(page, 2)).toBeVisible()

        await openRemoveDialog(page, f.manoir.title)
        await removeDialog(page).getByRole("button", { name: "Retirer", exact: true }).click()

        await expect(removeDialog(page)).toBeHidden()
        await expect(page.getByText("Histoire retirée de ta bibliothèque.")).toBeVisible()
        await expect(card(page, f.manoir.title)).toHaveCount(0)
        await expect(counter(page, 1)).toBeVisible() // singulier
        await expect(card(page, f.rivage.title)).toBeVisible()

        // Réellement supprimé côté serveur : absent après rechargement, 404 sur l'API, l'autre reste
        await page.reload()
        await expect(card(page, f.rivage.title)).toBeVisible()
        await expect(card(page, f.manoir.title)).toHaveCount(0)
        const gone = await page.request.get(`/api/bookmark/${f.manoir.slug}`)
        expect(gone.status()).toBe(404)
        const kept = await page.request.get(`/api/bookmark/${f.rivage.slug}`)
        expect(kept.status()).toBe(200)
    })

    test("retirer la dernière histoire : retour à l'état vide, sans compteur, et vide au rechargement", async ({ page }) => {
        const me = await login(page)
        await bookmark(page, me.username!, f.rivage, READ_AT.rivage.iso)
        await page.goto("/library")
        await expect(counter(page, 1)).toBeVisible()

        await openRemoveDialog(page, f.rivage.title)
        await removeDialog(page).getByRole("button", { name: "Retirer", exact: true }).click()

        await expect(main(page).getByText("Tu n'as encore commencé aucune histoire.")).toBeVisible()
        await expect(main(page).getByRole("link", { name: "Explorer les histoires" })).toHaveAttribute("href", "/")
        await expect(anyCounter(page)).toHaveCount(0)
        await expect(cards(page)).toHaveCount(0)

        await page.reload()
        await expect(main(page).getByText("Tu n'as encore commencé aucune histoire.")).toBeVisible()
    })
})
