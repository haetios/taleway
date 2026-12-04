/**
 * Page d'accueil = catalogue des histoires publiées (demande PO : « passe à la page d'accueil »).
 * Spec : docs/DESIGN.md §5 « Accueil — catalogue » — décisions PO : pas de hero, recherche `?q=`
 * (`@pseudo`, `:catégorie`, titre), pas de #tag, visuel de secours sans couverture, scroll infini.
 *
 * Base partagée (des centaines d'histoires publiées) : chaque describe crée ses histoires via l'API
 * avec un marqueur unique par run dans le titre, puis cible ses données par `?q=<marqueur>`.
 * Les describes à fixture tournent en mode « default » (séquentiel, un seul beforeAll par worker)
 * pour ne pas recréer les histoires sur chaque worker du projet fullyParallel.
 * Les cartes sont vérifiées par leur href, sans naviguer vers /read/{slug} (tests/e2e/reader.spec.ts).
 * Décision PO 2026-12-03 : « par @pseudo » mène à la page auteur `/@pseudo` (et non plus à `/?q=@pseudo`).
 */

import { expect, test, type Locator, type Page } from "@playwright/test"
import { runId } from "./helpers/auth"
import { detachStory } from "../helpers/db"
import { COVER_DATA_URL, createAuthor, createStory, type Author, type CreatedStory } from "./helpers/stories"

const CATEGORY_LABELS = ["Romance", "Horreur", "Aventure", "Science-fiction", "Historique", "Enquête", "Fantasy"]

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
/** Marqueur alphanumérique unique (un seul « mot » de recherche). */
const marker = (prefix: string) => `${prefix}${runId().replace(/_/g, "")}`

const main = (page: Page) => page.getByRole("main")
const home = (q: string) => `/?q=${encodeURIComponent(q)}`

/** Lien(s) vers le lecteur d'une histoire (couverture et/ou titre selon l'implémentation). */
const readLinks = (page: Page, slug: string) => main(page).locator(`a[href="/read/${slug}"]`)

/** Sélecteur XPath d'un lien vers une page auteur (`/@pseudo`, ou `/%40pseudo` si l'arobase est encodée). */
const AUTHOR_LINK_XPATH = `a[starts-with(@href, "/@") or starts-with(@href, "/%40")]`

/** Pathname d'un href/URL décodé (« %40 » ≡ « @ »). */
const decodedPath = (href: string, base: string) => decodeURIComponent(new URL(href, base).pathname)

/**
 * Carte d'une histoire : plus proche ancêtre du lien lecteur qui contient aussi le lien auteur
 * (`/@pseudo`). Indépendant du balisage (carte-lien étirée, article, li…).
 */
const card = (page: Page, slug: string) =>
    readLinks(page, slug).first().locator(`xpath=ancestor::*[.//${AUTHOR_LINK_XPATH}][1]`)

/** Chip de catégorie : bouton ou lien, nom exact (les badges des cartes ne sont ni l'un ni l'autre). */
const chip = (page: Page, name: string) =>
    main(page).getByRole("button", { name, exact: true }).or(main(page).getByRole("link", { name, exact: true }))

/** Chip active : `aria-pressed="true"` (bouton bascule) ou `aria-current` (lien). */
async function expectChipActive(locator: Locator, active: boolean) {
    await expect
        .poll(() =>
            locator.evaluate(
                (el) => el.getAttribute("aria-pressed") === "true" || ["page", "true"].includes(el.getAttribute("aria-current") ?? ""),
            ),
        )
        .toBe(active)
}

const clearSearch = (page: Page) =>
    main(page)
        .getByRole("link", { name: "Effacer la recherche" })
        .or(main(page).getByRole("button", { name: "Effacer la recherche" }))
        .first()

const resultsFor = (page: Page, q: string) => main(page).getByText(new RegExp(`Résultats pour\\s*«\\s*${escapeRegExp(q)}\\s*»`))
const counter = (page: Page, n: number) => main(page).getByText(new RegExp(`(^|\\D)${n}\\s+histoires\\b`)).first()

const qOf = (page: Page) => new URL(page.url()).searchParams.get("q")

/**
 * Clique jusqu'à ce que l'URL corresponde : un clic avant l'hydratation peut être perdu.
 * On ne reclique que si l'URL n'a pas encore changé (les actions testées sont idempotentes).
 */
async function clickUntilUrl(page: Page, locator: Locator, matches: (url: URL) => boolean) {
    await expect(async () => {
        if (!matches(new URL(page.url()))) await locator.click()
        await expect(page).toHaveURL(matches, { timeout: 3_000 })
    }).toPass({ timeout: 30_000 })
}

// ---------------------------------------------------------------------------
// Catalogue : cartes, recherche, chips, états
// ---------------------------------------------------------------------------

test.describe("Accueil — catalogue", () => {
    test.describe.configure({ mode: "default" })
    test.use({ viewport: { width: 1280, height: 900 } })

    let author: Author
    let M: string
    let manoir: CreatedStory // horreur + couverture
    let rivage: CreatedStory // romance, sans couverture
    let orbite: CreatedStory // science-fiction
    let sansGenre: CreatedStory // sans catégorie
    let brouillon: CreatedStory // jamais affiché

    test.beforeAll(async ({ playwright }, testInfo) => {
        testInfo.setTimeout(120_000)
        M = marker("cat")
        author = await createAuthor(playwright, testInfo)
        manoir = await createStory(author, `${M} Manoir`, { category: "horror", coverUrl: COVER_DATA_URL })
        rivage = await createStory(author, `${M} Rivage`, { category: "romance" })
        orbite = await createStory(author, `${M} Orbite`, { category: "sci_fi" })
        sansGenre = await createStory(author, `${M} Sans genre`)
        brouillon = await createStory(author, `${M} Brouillon`, { status: "draft" })
    })

    test.afterAll(async () => {
        await author?.api.dispose()
    })

    test("sans recherche : titre « Explorer », compteur, chips « Toutes » active, pas de « Effacer la recherche »", async ({ page }) => {
        await page.goto("/")

        await expect(main(page).getByRole("heading", { level: 1, name: "Explorer" })).toBeVisible()
        // Total des histoires publiées de la base (≥ 4 grâce à la fixture)
        await expect(main(page).getByText(/\d+\s+histoires\b/).first()).toBeVisible()

        for (const name of ["Toutes", ...CATEGORY_LABELS]) await expect(chip(page, name)).toBeVisible()
        await expectChipActive(chip(page, "Toutes"), true)
        await expectChipActive(chip(page, "Horreur"), false)

        await expect(main(page).getByText(/Résultats pour/)).toHaveCount(0)
        await expect(clearSearch(page)).toHaveCount(0)
    })

    test("recherche : « Résultats pour « … » », compteur filtré, brouillons jamais affichés", async ({ page }) => {
        await page.goto(home(M))

        await expect(resultsFor(page, M)).toBeVisible()
        await expect(counter(page, 4)).toBeVisible()
        await expect(clearSearch(page)).toBeVisible()
        for (const story of [manoir, rivage, orbite, sansGenre]) await expect(readLinks(page, story.slug).first()).toBeVisible()
        await expect(readLinks(page, brouillon.slug)).toHaveCount(0)
        await expect(main(page).getByText(brouillon.title)).toHaveCount(0)
    })

    test("carte : lien lecteur, titre, badge de catégorie en français, « par @pseudo » vers la page auteur /@pseudo, couverture", async ({ page }) => {
        await page.goto(home(M))
        const c = card(page, manoir.slug)

        await expect(readLinks(page, manoir.slug).first()).toBeVisible()
        await expect(c).toContainText(manoir.title)
        await expect(c.getByText("Horreur", { exact: true })).toBeVisible()
        await expect(c).toContainText(new RegExp(`par\\s+@${escapeRegExp(author.username)}`))

        const authorLink = c.getByRole("link", { name: new RegExp(`@${escapeRegExp(author.username)}$`) })
        const href = await authorLink.getAttribute("href")
        expect(decodedPath(href!, page.url())).toBe(`/@${author.username}`)

        // coverUrl renseigné → image de couverture affichée
        await expect(c.locator("img").first()).toBeVisible()
    })

    test("carte sans couverture : visuel de secours (pas d'image), titre et badge visibles", async ({ page }) => {
        await page.goto(home(M))
        const c = card(page, rivage.slug)

        await expect(c).toContainText(rivage.title)
        await expect(c.getByText("Romance", { exact: true })).toBeVisible()
        await expect(c.locator("img")).toHaveCount(0)
    })

    test("carte sans catégorie : aucun badge de catégorie", async ({ page }) => {
        await page.goto(home(M))
        const c = card(page, sansGenre.slug)

        await expect(c).toContainText(sansGenre.title)
        for (const label of CATEGORY_LABELS) await expect(c.getByText(label, { exact: true })).toHaveCount(0)
    })

    test("recherche par titre : sous-chaîne insensible à la casse", async ({ page }) => {
        await page.goto(home(`${M.toUpperCase()} MANOIR`))

        await expect(readLinks(page, manoir.slug).first()).toBeVisible()
        await expect(readLinks(page, rivage.slug)).toHaveCount(0)
        await expect(readLinks(page, orbite.slug)).toHaveCount(0)
    })

    test("compteur au singulier pour un seul résultat : « 1 histoire »", async ({ page }) => {
        await page.goto(home(`${M} Orbite`))

        await expect(readLinks(page, orbite.slug).first()).toBeVisible()
        await expect(main(page).getByText(/(^|\D)1\s+histoire\b/).first()).toBeVisible()
        await expect(main(page).getByText(/(^|\D)1\s+histoires/)).toHaveCount(0)
    })

    test("recherche @auteur : toutes les histoires publiées de l'auteur", async ({ page }) => {
        await page.goto(home(`@${author.username}`))

        await expect(counter(page, 4)).toBeVisible()
        for (const story of [manoir, rivage, orbite, sansGenre]) await expect(readLinks(page, story.slug).first()).toBeVisible()
        await expect(readLinks(page, brouillon.slug)).toHaveCount(0)
    })

    test("recherche :catégorie (libellé français) : filtre et chip correspondante active", async ({ page }) => {
        await page.goto(home(`${M} :science-fiction`))

        await expect(readLinks(page, orbite.slug).first()).toBeVisible()
        await expect(readLinks(page, manoir.slug)).toHaveCount(0)
        await expect(readLinks(page, rivage.slug)).toHaveCount(0)
        await expectChipActive(chip(page, "Science-fiction"), true)
        await expectChipActive(chip(page, "Toutes"), false)
    })

    test("cliquer « @pseudo » sur une carte ouvre la page de l'auteur", async ({ page }) => {
        await page.goto(home(`${M} :horreur`))
        const authorLink = card(page, manoir.slug).getByRole("link", { name: new RegExp(`@${escapeRegExp(author.username)}$`) })

        await clickUntilUrl(page, authorLink, (url) => decodeURIComponent(url.pathname) === `/@${author.username}`)

        await expect(main(page).getByRole("heading", { level: 1, name: `@${author.username}` })).toBeVisible()
        // 4 histoires publiées (le brouillon n'est pas compté) : la recherche « :horreur » n'est pas conservée
        await expect(counter(page, 4)).toBeVisible()
        await expect(readLinks(page, rivage.slug).first()).toBeVisible()
    })

    test("chips : ajoutent, remplacent puis retirent le jeton :catégorie en conservant le reste de la recherche", async ({ page }) => {
        await page.goto(home(M))
        await expect(readLinks(page, rivage.slug).first()).toBeVisible()

        // Ajout (le reste de la recherche est conservé)
        await clickUntilUrl(page, chip(page, "Horreur"), (url) => url.searchParams.get("q") === `${M} :horreur`)
        await expect(readLinks(page, manoir.slug).first()).toBeVisible()
        await expect(readLinks(page, rivage.slug)).toHaveCount(0)
        await expectChipActive(chip(page, "Horreur"), true)

        // Remplacement : une seule catégorie à la fois
        await clickUntilUrl(page, chip(page, "Romance"), (url) => url.searchParams.get("q") === `${M} :romance`)
        await expect(readLinks(page, rivage.slug).first()).toBeVisible()
        await expect(readLinks(page, manoir.slug)).toHaveCount(0)
        await expectChipActive(chip(page, "Romance"), true)
        await expectChipActive(chip(page, "Horreur"), false)

        // « Toutes » retire le jeton
        await clickUntilUrl(page, chip(page, "Toutes"), (url) => url.searchParams.get("q") === M)
        await expect(counter(page, 4)).toBeVisible()
        await expectChipActive(chip(page, "Toutes"), true)
    })

    test("le champ de recherche du header met à jour les résultats de l'accueil", async ({ page }) => {
        await page.goto(home(M))
        await expect(readLinks(page, manoir.slug).first()).toBeVisible()
        const search = page.getByRole("banner").getByLabel("Rechercher une histoire").filter({ visible: true })
        const q = `${M} rivage`

        await expect(async () => {
            if (qOf(page) !== q) {
                await search.fill(q)
                await search.press("Enter")
            }
            await expect(page).toHaveURL((url) => url.searchParams.get("q") === q, { timeout: 3_000 })
        }).toPass({ timeout: 30_000 })

        await expect(readLinks(page, rivage.slug).first()).toBeVisible()
        await expect(readLinks(page, manoir.slug)).toHaveCount(0)
    })

    test("aucun résultat : message dédié, « Effacer la recherche » ramène à /", async ({ page }) => {
        await page.goto(home(`zzz${M}`))

        await expect(main(page).getByText("Aucune histoire ne correspond à ta recherche.")).toBeVisible()

        await clickUntilUrl(page, clearSearch(page), (url) => url.pathname === "/" && !url.searchParams.has("q"))

        await expect(main(page).getByText("Aucune histoire ne correspond à ta recherche.")).toHaveCount(0)
        await expect(main(page).getByText(/Résultats pour/)).toHaveCount(0)
        await expect(main(page).getByRole("heading", { level: 1, name: "Explorer" })).toBeVisible()
    })

    test("grille : 2 colonnes < 768 px, 3 à partir de 768 px, 4 à partir de 1024 px", async ({ page }) => {
        await page.goto(home(M))
        const cards = [manoir, rivage, orbite, sansGenre].map((s) => card(page, s.slug))
        await expect(cards[0]).toBeVisible()

        /** Nombre de cartes sur la première ligne (même ordonnée que la plus haute). */
        const firstRowCount = async () => {
            const tops = await Promise.all(cards.map(async (c) => (await c.boundingBox())!.y))
            const min = Math.min(...tops)
            return tops.filter((y) => Math.abs(y - min) < 2).length
        }

        for (const [width, columns] of [[390, 2], [767, 2], [768, 3], [1023, 3], [1024, 4], [1280, 4]] as const) {
            await page.setViewportSize({ width, height: 900 })
            await expect.poll(firstRowCount, { message: `${width} px → ${columns} colonnes` }).toBe(columns)
        }
    })
})

// Histoire sans auteur (profile_id → null) : données antérieures au 2026-12-02. Depuis, supprimer son
// compte supprime ses histoires (couvert par settings.spec.ts) ; l'état orphelin est préparé en SQL.
test.describe("Accueil — histoire sans auteur", () => {
    test("la carte reste affichée, sans ligne « par @pseudo »", async ({ page, playwright }, testInfo) => {
        const orphan = await createAuthor(playwright, testInfo)
        const story = await createStory(orphan, `${marker("orph")} Orpheline`)
        await orphan.api.dispose()
        await detachStory(story.id)

        await page.goto(home(story.title))

        await expect(readLinks(page, story.slug).first()).toBeVisible()
        // Carte = plus proche ancêtre article/li du lien lecteur (pas de lien auteur pour la repérer ici)
        const orphanCard = readLinks(page, story.slug).first().locator("xpath=ancestor::*[self::article or self::li][1]")
        await expect(orphanCard).toContainText(story.title)
        await expect(orphanCard.getByText(/par\s+@/)).toHaveCount(0)
        await expect(orphanCard.locator(`a[href^="/@"], a[href^="/%40"]`)).toHaveCount(0)
    })
})

// ---------------------------------------------------------------------------
// Scroll infini : 24 histoires par page
// ---------------------------------------------------------------------------

test.describe("Accueil — scroll infini", () => {
    test.describe.configure({ mode: "default" })
    test.use({ viewport: { width: 1280, height: 800 } })

    const TOTAL = 26
    let S: string
    /** Dans l'ordre de création : stories[0] = n°01 (la plus ancienne, affichée en dernier). */
    const stories: CreatedStory[] = []
    const authors: Author[] = []

    test.beforeAll(async ({ playwright }, testInfo) => {
        testInfo.setTimeout(240_000)
        S = marker("inf")
        // Rate limit : 10 créations/h/utilisateur → 3 auteurs (9 + 9 + 8)
        for (let a = 0; a < 3; a++) authors.push(await createAuthor(playwright, testInfo))
        // Séquentiel : ids croissants = ordre d'affichage inverse connu
        for (let i = 1; i <= TOTAL; i++) {
            const n = String(i).padStart(2, "0")
            stories.push(await createStory(authors[Math.floor((i - 1) / 9)], `${S} n°${n}`))
        }
    })

    test.afterAll(async () => {
        await Promise.all(authors.map((a) => a.api.dispose()))
    })

    const loadMore = (page: Page) => main(page).getByRole("button", { name: "Charger plus" })
    /** Les 2 plus anciennes (n°01, n°02) sont sur la 2e page ; n°03 est la 24e et dernière de la 1re. */
    const nth = (n: number) => stories[n - 1]

    async function expectFirstPageOnly(page: Page) {
        await expect(counter(page, TOTAL)).toBeVisible()
        await expect(readLinks(page, nth(26).slug).first()).toBeVisible()
        await expect(readLinks(page, nth(3).slug).first()).toBeAttached()
        await expect(readLinks(page, nth(2).slug)).toHaveCount(0)
        await expect(loadMore(page)).toHaveCount(1)
    }

    test("24 histoires d'abord, la suite se charge en approchant du bas, plus de bouton en fin de liste", async ({ page }) => {
        await page.goto(home(S))
        await expectFirstPageOnly(page)

        // Défilement réel (molette) : répété tant que la suite n'est pas là (effet client à hydrater)
        await expect(async () => {
            await page.mouse.wheel(0, 20_000)
            await expect(readLinks(page, nth(1).slug).first()).toBeAttached({ timeout: 2_000 })
        }).toPass({ timeout: 30_000 })

        await expect(readLinks(page, nth(2).slug).first()).toBeAttached()
        await expect(loadMore(page)).toHaveCount(0)
    })

    test("« Charger plus » est utilisable au clavier (sans défiler)", async ({ page }) => {
        await page.goto(home(S))
        await expectFirstPageOnly(page)

        // Focus sans défilement : seule l'activation clavier du bouton peut charger la suite
        await expect(async () => {
            if ((await readLinks(page, nth(2).slug).count()) === 0) {
                await loadMore(page).evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }))
                await page.keyboard.press("Enter")
            }
            await expect(readLinks(page, nth(2).slug).first()).toBeAttached({ timeout: 2_000 })
        }).toPass({ timeout: 30_000 })

        await expect(readLinks(page, nth(1).slug).first()).toBeAttached()
        await expect(loadMore(page)).toHaveCount(0)
    })

    test("pendant le chargement de la page suivante, la liste des cartes est marquée aria-busy", async ({ page }) => {
        await page.goto(home(S))
        await expectFirstPageOnly(page)

        // Retient les requêtes de données du client jusqu'à libération explicite (pas de délai arbitraire)
        let release!: () => void
        const gate = new Promise<void>((resolve) => (release = resolve))
        await page.route("**/*", async (route) => {
            const request = route.request()
            const isData = ["fetch", "xhr"].includes(request.resourceType())
            if (isData && !new URL(request.url()).pathname.startsWith("/_next/")) await gate
            await route.continue()
        })

        // « La liste des cartes » : élément aria-busy qui contient les cartes déjà affichées (sans imposer de rôle)
        const busyList = main(page).locator('[aria-busy="true"]').filter({ has: page.locator(`a[href="/read/${nth(26).slug}"]`) })
        await expect(async () => {
            if ((await busyList.count()) === 0) {
                await loadMore(page).evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }))
                await page.keyboard.press("Enter")
            }
            await expect(busyList).toHaveCount(1, { timeout: 2_000 })
        }).toPass({ timeout: 30_000 })
        await expect(readLinks(page, nth(2).slug)).toHaveCount(0)

        release()

        await expect(readLinks(page, nth(2).slug).first()).toBeAttached()
        await expect(readLinks(page, nth(1).slug).first()).toBeAttached()
        await expect(main(page).locator('[aria-busy="true"]')).toHaveCount(0)
    })

    test("échec du chargement de la page suivante : « Réessayer » relance le chargement", async ({ page }) => {
        await page.goto(home(S))
        await expectFirstPageOnly(page)

        // Coupe les requêtes de données du client (API, server actions, RSC) — pas les assets Next
        await page.route("**/*", (route) => {
            const request = route.request()
            const isData = ["fetch", "xhr"].includes(request.resourceType())
            if (isData && !new URL(request.url()).pathname.startsWith("/_next/")) return route.abort()
            return route.continue()
        })

        const retry = main(page).getByRole("button", { name: "Réessayer" })
        await expect(async () => {
            if (!(await retry.isVisible())) {
                await loadMore(page).evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }))
                await page.keyboard.press("Enter")
            }
            await expect(retry).toBeVisible({ timeout: 2_000 })
        }).toPass({ timeout: 30_000 })
        await expect(readLinks(page, nth(2).slug)).toHaveCount(0)

        await page.unroute("**/*")
        await retry.click()

        await expect(readLinks(page, nth(1).slug).first()).toBeAttached()
        await expect(readLinks(page, nth(2).slug).first()).toBeAttached()
    })
})
