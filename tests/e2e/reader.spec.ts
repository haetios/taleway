/**
 * Lecteur de production `/read/{slug}` (demande PO : « construire le lecteur de production à /read/[slug], qui affiche
 * aujourd'hui une page « Bientôt » » ; ADR 0023 : page par page, sauvegarde automatique, pas de barre de progression,
 * titre de page seulement si l'auteur l'active, pas de numéro de page ; docs/DESIGN.md §5 « Lecteur »).
 * Décisions PO 2026-12-04 : lecture libre sans compte (progression gardée dans le navigateur, invitation à se connecter) ;
 * reprise directe ; le moteur tourne côté serveur (le navigateur ne reçoit JAMAIS le graphe) ; connexion en cours de
 * lecture : la progression du navigateur devient le marque-page du compte, sauf s'il en a déjà un ; erreur réseau =
 * toast, pas de lecture locale ; brouillon / inconnue / archivée = 404. Hors périmètre : compagnon, debug, « Fins découvertes ».
 *
 * Fixtures : un auteur et ses histoires par worker (jamais modifiées ensuite) ; chaque test a son propre visiteur
 * (contexte neuf) ou son propre compte. Le son n'est pas joué (navigateur headless) : seul le bouton son est testé.
 */

import { expect, test, type Locator, type Page, type Route } from "@playwright/test"
import { tinyPng } from "../helpers/media-files"
import { setStoryGraph } from "../helpers/db"
import { randomIp } from "../helpers/read"
import {
    READER,
    choiceEdge,
    endNode,
    graphOf,
    imageBlock,
    nextEdge,
    pageNode,
    readerGraph,
    routeEdge,
    routerNode,
    startNode,
    textBlock,
    type Json,
} from "../helpers/story-graph"
import { login, loginWith, runId } from "./helpers/auth"
import { seedMedia } from "./helpers/media"
import { createAuthor, createStory, type Author, type CreatedStory } from "./helpers/stories"
import { createDraft } from "./helpers/studio"

test.use({ viewport: { width: 1280, height: 900 } })

// --------------------------------------------------------------------------- Fixtures

const BLURB = "Un gardien monte vers la lanterne d'un vieux phare."
const IMAGE_ALT = "Un phare sous la pluie"
const END_LABELS = { victory: "Fin · Victoire", defeat: "Fin · Défaite", neutral: "Fin · Neutre", secret: "Fin · Secrète" } as const

/** Carrefour : quatre choix, quatre fins de nature différente. */
const endsGraph = (): Json =>
    graphOf(
        [
            startNode(),
            pageNode("p1", { title: "Carrefour", blocks: [textBlock("b1", "Quatre chemins s'ouvrent devant toi.")] }),
            endNode("e_victory", { title: "Le triomphe", kind: "victory", blocks: [textBlock("t1", "Tu as gagné.")] }),
            endNode("e_defeat", { title: "La chute", kind: "defeat", blocks: [textBlock("t2", "Tu as perdu.")] }),
            endNode("e_neutral", { title: "Le repos", kind: "neutral", blocks: [textBlock("t3", "Rien ne change.")] }),
            endNode("e_secret", { title: "Le mystère", kind: "secret", blocks: [textBlock("t4", "Tu as trouvé la porte cachée.")] }),
        ],
        [
            nextEdge("n1", "start", "p1"),
            choiceEdge("c_victory", "p1", "e_victory", { label: "Vers la gloire", order: 0 }),
            choiceEdge("c_defeat", "p1", "e_defeat", { label: "Vers l'abîme", order: 1 }),
            choiceEdge("c_neutral", "p1", "e_neutral", { label: "Vers la plaine", order: 2 }),
            choiceEdge("c_secret", "p1", "e_secret", { label: "Vers la porte", order: 3 }),
        ],
    )

/** Une première page très longue (il faut défiler pour atteindre son choix), puis une page courte. */
const longGraph = (): Json =>
    graphOf(
        [
            startNode(),
            pageNode("p1", {
                title: "Longue page",
                showTitle: true,
                blocks: Array.from({ length: 40 }, (_, i) => textBlock(`l${i}`, `Paragraphe ${i + 1}. ${"Le vent souffle sur la falaise. ".repeat(6)}`)),
            }),
            pageNode("p2", { title: "Page courte", showTitle: true, blocks: [textBlock("s1", "Seconde page, tout en haut.")] }),
            endNode("e1"),
        ],
        [nextEdge("n1", "start", "p1"), choiceEdge("c_suite", "p1", "p2", { label: "Tourner la page" }), choiceEdge("c_fin", "p2", "e1")],
    )

/**
 * Un choix mène à une boucle d'aiguillages sans page : l'API de publication refuserait ce graphe, il est donc injecté
 * en base après la publication (l'histoire est « bloquée » : le lecteur répond 409 « Story cannot be read here »).
 * L'autre choix mène à une fin : la lecture reste possible ailleurs.
 */
const blockedGraph = (): Json =>
    graphOf(
        [
            startNode(),
            pageNode("p1", { title: "Le labyrinthe", showTitle: true, blocks: [textBlock("b1", "Deux couloirs s'ouvrent devant toi.")] }),
            routerNode("r1"),
            routerNode("r2"),
            endNode("e1", { title: "La sortie", kind: "neutral", blocks: [textBlock("t1", "Tu es dehors.")] }),
        ],
        [
            nextEdge("n1", "start", "p1"),
            choiceEdge("c_boucle", "p1", "r1", { label: "Entrer dans le labyrinthe", order: 0 }),
            choiceEdge("c_sortie", "p1", "e1", { label: "Sortir", order: 1 }),
            routeEdge("a", "r1", "r2", { default: true }),
            routeEdge("b", "r2", "r1", { default: true }),
        ],
    )

interface Fixtures {
    author: Author
    phare: CreatedStory // readerGraph(), avec résumé
    fins: CreatedStory
    longue: CreatedStory
    images: CreatedStory
    bloquee: CreatedStory // blockedGraph(), injecté en base
}

let f: Fixtures

test.beforeAll(async ({ playwright }, testInfo) => {
    testInfo.setTimeout(120_000)
    const marker = runId().replace(/_/g, "")
    const author = await createAuthor(playwright, testInfo)
    const phare = await createStory(author, `Phare ${marker}`, { graph: readerGraph(), blurb: BLURB })
    const fins = await createStory(author, `Fins ${marker}`, { graph: endsGraph() })
    const longue = await createStory(author, `Longue ${marker}`, { graph: longGraph() })

    // Image : le média doit exister dans la médiathèque avant que le graphe le cite
    const images = await createStory(author, `Images ${marker}`)
    const png = await seedMedia(author.api, images.slug, { name: "phare.png", mime: "image/png", bytes: tinyPng() })
    const graph = graphOf(
        [
            startNode(),
            pageNode("p1", { blocks: [textBlock("b1", "Avant l'image."), imageBlock("b2", png.id, IMAGE_ALT)] }),
            endNode("e1"),
        ],
        [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1")],
    )
    const saved = await author.api.put(`/api/story/${images.slug}`, { data: { graph } })
    expect(saved.status(), `PUT /api/story/${images.slug}`).toBe(200)

    const bloquee = await createStory(author, `Bloquee ${marker}`)
    await setStoryGraph(bloquee.slug, blockedGraph())

    f = { author, phare, fins, longue, images, bloquee }
})

test.afterAll(async () => {
    await f?.author.api.dispose()
})

// Les lectures sans compte sont limitées par IP (120/min) : chaque visiteur de test présente la sienne.
test.beforeEach(async ({ page }) => {
    const ip = randomIp()
    await page.route("**/api/read/**", (route) => route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": ip } }))
})

// --------------------------------------------------------------------------- Locators et gestes

const bar = (page: Page) => page.getByRole("banner")
const choicesList = (page: Page) => page.getByRole("list", { name: "Choix" })
/** Bouton d'un choix (le nom accessible contient le numéro, le libellé et, si verrouillé, la condition). */
const choiceButton = (page: Page, label: string | RegExp) => choicesList(page).getByRole("button", { name: label })
const text = (page: Page, value: string) => page.getByText(value)
const startButton = (page: Page) => page.getByRole("button", { name: "Commencer" })
const h2 = (page: Page, name: string) => page.getByRole("heading", { level: 2, name, exact: true })

/**
 * Fait `action` jusqu'à ce que `marker` soit visible. Un clic ou une touche avant l'hydratation est perdu : on recommence
 * tant que le résultat n'est pas là (et JAMAIS une fois qu'il y est : pas de double choix).
 */
async function until(marker: Locator, action: () => Promise<void>) {
    await expect(async () => {
        if (!(await marker.isVisible())) await action()
        await expect(marker).toBeVisible({ timeout: 3_000 })
    }).toPass({ timeout: 30_000 })
}

/** Ouvre une histoire jamais lue et démarre la lecture (écran de titre → première page). */
async function startReading(page: Page, story: CreatedStory, firstPage: Locator) {
    await page.goto(`/read/${story.slug}`)
    await expect(startButton(page)).toBeVisible()
    await until(firstPage, () => startButton(page).click())
}

/** Choisit un choix à la souris et attend la page suivante (`next`). */
const choose = (page: Page, label: string | RegExp, next: Locator) => until(next, () => choiceButton(page, label).click())

/** Marque-page du compte connecté de `page`, tel que l'API le renvoie (`null` si absent). */
async function bookmarkOf(page: Page, story: CreatedStory) {
    const res = await page.request.get(`/api/bookmark/${story.slug}`)
    if (res.status() === 404) return null
    expect(res.status(), `GET /api/bookmark/${story.slug}`).toBe(200)
    return (await res.json()).data as { nodeId: string; taken: string[]; variables: Record<string, unknown> }
}

// --------------------------------------------------------------------------- Accès et mise en page

test.describe("Lecteur — accès et mise en page", () => {
    test("histoire publiée : statut 200, titre d'onglet « {titre} — Taleway », pleine fenêtre (ni header, ni footer du site)", async ({ page }) => {
        const response = await page.goto(`/read/${f.phare.slug}`)

        expect(response!.status()).toBe(200)
        await expect(page).toHaveTitle(`${f.phare.title} — Taleway`)
        await expect(startButton(page)).toBeVisible()
        // Pleine fenêtre, comme le studio : la seule barre est celle du lecteur
        await expect(page.getByRole("contentinfo")).toHaveCount(0)
        await expect(page.getByRole("banner")).toHaveCount(1)
        await expect(page.getByRole("link", { name: "Créer une histoire" })).toHaveCount(0)
    })

    test("histoire inconnue : statut 404 et page introuvable du site", async ({ page }) => {
        const response = await page.goto(`/read/inexistante-x4f9k2`)

        expect(response!.status()).toBe(404)
        await expect(page.getByRole("heading", { level: 1, name: "Page introuvable", exact: true })).toBeVisible()
    })

    test("brouillon : 404, même pour son auteur connecté", async ({ page }) => {
        await login(page)
        const slug = await createDraft(page.request, `Brouillon ${runId()}`)

        const response = await page.goto(`/read/${slug}`)

        expect(response!.status()).toBe(404)
        await expect(page.getByRole("heading", { level: 1, name: "Page introuvable", exact: true })).toBeVisible()
    })

    test("histoire archivée : 404", async ({ page }) => {
        const me = await login(page)
        const story = await createStory({ username: me.username!, api: page.request }, `Archivée ${runId()}`)
        expect((await page.goto(`/read/${story.slug}`))!.status()).toBe(200) // garde-fou : lisible avant l'archivage
        const archived = await page.request.delete(`/api/story/${story.slug}`)
        expect(archived.status()).toBe(204)

        const response = await page.goto(`/read/${story.slug}`)

        expect(response!.status()).toBe(404)
    })
})

// --------------------------------------------------------------------------- Écran de titre

test.describe("Lecteur — écran de titre (première lecture)", () => {
    test("visiteur sans compte : titre (H1), résumé, « Commencer » et l'invitation à se connecter dessous ; « Commencer » ouvre la première page", async ({ page }) => {
        await page.goto(`/read/${f.phare.slug}`)

        await expect(page.getByRole("heading", { level: 1, name: f.phare.title, exact: true })).toBeVisible()
        await expect(text(page, BLURB)).toBeVisible()
        await expect(startButton(page)).toBeVisible()
        // Invitation sous « Commencer » (la dernière du document ; la barre peut avoir la sienne)
        await expect(text(page, "Progression gardée sur cet appareil").last()).toBeVisible()
        await expect(page.getByRole("link", { name: "Se connecter" }).last()).toHaveAttribute("href", `/auth?next=${encodeURIComponent(`/read/${f.phare.slug}`)}`)

        await until(h2(page, "Le phare"), () => startButton(page).click())

        await expect(text(page, READER.texts.p1Dark)).toBeVisible()
        await expect(startButton(page)).toHaveCount(0)
    })

    test("connecté : « Commencer » sans invitation ; le marque-page n'existe qu'une fois la lecture commencée", async ({ page }) => {
        await login(page)

        await page.goto(`/read/${f.phare.slug}`)

        await expect(page.getByRole("heading", { level: 1, name: f.phare.title, exact: true })).toBeVisible()
        await expect(startButton(page)).toBeVisible()
        await expect(text(page, "Progression gardée sur cet appareil")).toHaveCount(0)
        await expect(page.getByRole("link", { name: "Se connecter" })).toHaveCount(0)
        expect(await bookmarkOf(page, f.phare), "ouvrir l'écran de titre ne pose pas de marque-page").toBeNull()

        await until(h2(page, "Le phare"), () => startButton(page).click())

        expect(await bookmarkOf(page, f.phare)).toMatchObject({ nodeId: "p1", taken: [] })
    })
})

// --------------------------------------------------------------------------- Barre

test.describe("Lecteur — barre", () => {
    test("retour vers l'accueil, titre de l'histoire, variables visibles en badges (la variable cachée n'y est pas), mises à jour à chaque page", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))

        await expect(bar(page).getByRole("link", { name: "Retour" })).toHaveAttribute("href", "/")
        await expect(bar(page).getByText(f.phare.title)).toBeVisible()
        await expect(bar(page).getByText("courage 0")).toBeVisible()
        await expect(bar(page).getByText("clé non")).toBeVisible()
        await expect(bar(page).getByText("nom Mara")).toBeVisible()
        await expect(bar(page).getByText("lanterne")).toHaveCount(0)

        await choose(page, /Prendre la lanterne/, text(page, READER.texts.lumiere))

        await expect(bar(page).getByText("courage 1")).toBeVisible()
        await expect(bar(page).getByText("courage 0")).toHaveCount(0)
    })

    test("sous-titre : titre de la page seulement si l'auteur l'affiche (toujours pour une fin)", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))
        await expect(bar(page).getByText("Le phare", { exact: true })).toBeVisible() // showTitle = oui

        await choose(page, /Prendre la lanterne/, text(page, READER.texts.lumiere))
        await expect(bar(page).getByText("Salle claire")).toHaveCount(0) // showTitle = non : repère de l'auteur seulement

        await choose(page, /Monter/, h2(page, "La lumière"))
        await expect(bar(page).getByText("La lumière", { exact: true })).toBeVisible()
    })

    test("ni barre de progression, ni « Debug », ni compagnon, ni numéro de page", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))

        await expect(page.getByRole("progressbar")).toHaveCount(0)
        await expect(page.getByText("Debug")).toHaveCount(0)
        await expect(page.getByRole("button", { name: /compagnon|sac/i })).toHaveCount(0)
        await expect(page.getByText(/\bpage\s+\d+\b/i)).toHaveCount(0)
    })

    test("« Taille du texte » : trois boutons, un seul actif, choix mémorisé sur l'appareil", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))
        const sizes = bar(page).getByRole("group", { name: "Taille du texte" }).getByRole("button")
        await expect(sizes).toHaveCount(3)
        await expect(sizes.nth(1)).toHaveAttribute("aria-pressed", "true") // taille moyenne par défaut

        // Un clic avant l'hydratation est perdu : on reclique jusqu'à ce que la grande taille soit active
        await expect(async () => {
            await sizes.nth(2).click()
            await expect(sizes.nth(2)).toHaveAttribute("aria-pressed", "true", { timeout: 2_000 })
        }).toPass({ timeout: 30_000 })
        await expect(sizes.nth(1)).toHaveAttribute("aria-pressed", "false")

        await page.reload()
        await expect(h2(page, "Le phare")).toBeVisible() // reprise directe
        await expect(bar(page).getByRole("group", { name: "Taille du texte" }).getByRole("button").nth(2)).toHaveAttribute("aria-pressed", "true")
    })

    test("bouton son : « Couper le son » ↔ « Activer le son » (aria-pressed), mémorisé sur l'appareil", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))
        const cut = bar(page).getByRole("button", { name: "Couper le son" })
        await expect(cut).toBeVisible()
        const pressedBefore = await cut.getAttribute("aria-pressed")
        expect(["true", "false"]).toContain(pressedBefore)

        const enable = bar(page).getByRole("button", { name: "Activer le son" })
        await until(enable, () => cut.click())
        const pressedAfter = await enable.getAttribute("aria-pressed")
        expect(["true", "false"]).toContain(pressedAfter)
        expect(pressedAfter).not.toBe(pressedBefore)

        await page.reload()
        await expect(h2(page, "Le phare")).toBeVisible()
        await expect(bar(page).getByRole("button", { name: "Activer le son" })).toHaveAttribute("aria-pressed", pressedAfter!)
        await expect(bar(page).getByRole("button", { name: "Couper le son" })).toHaveCount(0)
    })

    test("sans compte : « Progression gardée sur cet appareil » et « Se connecter » → /auth?next=/read/{slug}, pas de « Sauvegardé »", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))

        await expect(bar(page).getByText("Progression gardée sur cet appareil")).toBeVisible()
        await expect(bar(page).getByRole("link", { name: "Se connecter" })).toHaveAttribute("href", `/auth?next=${encodeURIComponent(`/read/${f.phare.slug}`)}`)
        await expect(bar(page).getByText("Sauvegardé")).toHaveCount(0)
    })

    test("connecté : « Sauvegardé » après chaque page, sans invitation à se connecter", async ({ page }) => {
        await login(page)
        await startReading(page, f.phare, h2(page, "Le phare"))

        await choose(page, /Prendre la lanterne/, text(page, READER.texts.lumiere))

        await expect(bar(page).getByText("Sauvegardé")).toBeVisible()
        await expect(bar(page).getByText("Progression gardée sur cet appareil")).toHaveCount(0)
        await expect(bar(page).getByRole("link", { name: "Se connecter" })).toHaveCount(0)
    })
})

// --------------------------------------------------------------------------- Page et choix

test.describe("Lecteur — page et choix", () => {
    test("titre de page (H2) seulement si l'auteur l'active ; texte rendu : variables et {{si}} déjà résolus, aucune accolade", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))

        await expect(text(page, READER.texts.p1Dark)).toBeVisible()
        await expect(page.getByText("{{")).toHaveCount(0)
        await expect(page.getByText("La lanterne brille")).toHaveCount(0) // branche non choisie

        await choose(page, /Prendre la lanterne/, text(page, READER.texts.lumiere))
        await expect(page.getByRole("heading", { level: 2 })).toHaveCount(0) // showTitle = non
    })

    test("liste « Choix » : un bouton par choix numéroté 1, 2, 3 ; verrouillé = désactivé avec sa condition ; masqué = absent", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))

        const items = choicesList(page).getByRole("listitem")
        await expect(items).toHaveCount(3) // « Passage secret » (masqué) n'est pas là
        await expect(items.nth(0)).toContainText("1")
        await expect(items.nth(0)).toContainText("Entrer")
        await expect(items.nth(1)).toContainText("2")
        await expect(items.nth(1)).toContainText("Prendre la lanterne")
        await expect(items.nth(2)).toContainText("3") // le verrouillé garde son numéro
        await expect(choiceButton(page, /Entrer/)).toBeEnabled()
        await expect(choiceButton(page, /Prendre la lanterne/)).toBeEnabled()
        const locked = choiceButton(page, /Forcer la porte/)
        await expect(locked).toBeDisabled()
        await expect(items.nth(2)).toContainText("Nécessite courage ≥ 5")
        await expect(text(page, "Passage secret")).toHaveCount(0)
    })

    test("choisir à la souris : page suivante (aiguillage résolu), choix unique pris disparu au retour", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))

        await choose(page, /Prendre la lanterne/, text(page, READER.texts.lumiere))
        await choose(page, /Redescendre/, h2(page, "Le phare"))

        await expect(text(page, READER.texts.p1Lit)).toBeVisible() // la variable a changé le texte
        await expect(choiceButton(page, /Entrer/)).toBeVisible()
        await expect(choiceButton(page, /Prendre la lanterne/)).toHaveCount(0) // unique, déjà pris
    })

    test("touches 1–9 : la touche choisit le choix de ce numéro ; la touche d'un choix verrouillé ne fait rien", async ({ page }) => {
        const posted: string[] = []
        page.on("request", (request) => {
            if (request.method() === "POST" && request.url().includes("/api/read/")) posted.push(request.postData() ?? "")
        })
        await startReading(page, f.phare, h2(page, "Le phare"))
        await expect(choiceButton(page, /Entrer/)).toBeVisible()

        await page.keyboard.press("3") // « Forcer la porte » : verrouillé
        await until(text(page, READER.texts.ombre), () => page.keyboard.press("1")) // « Entrer » → pas de lanterne → ombre

        expect(posted.some((body) => body.includes("c_force"))).toBe(false)
        expect(posted.some((body) => body.includes("c_entrer"))).toBe(true)
    })

    test("choisir remonte en haut de la page suivante", async ({ page }) => {
        await startReading(page, f.longue, h2(page, "Longue page"))
        await expect(text(page, "Paragraphe 1.")).toBeInViewport()
        const next = h2(page, "Page courte")

        await choose(page, /Tourner la page/, next)

        await expect(next).toBeInViewport()
        await expect(text(page, "Seconde page, tout en haut.")).toBeInViewport()
        await expect(text(page, "Paragraphe 1.")).toHaveCount(0)
    })

    test("image : affichée avec son texte alternatif", async ({ page }) => {
        await startReading(page, f.images, text(page, "Avant l'image."))

        const image = page.getByRole("img", { name: IMAGE_ALT })
        await expect(image).toBeVisible()
        await expect(image).toHaveAttribute("src", /.+/)
    })
})

// --------------------------------------------------------------------------- Fin

test.describe("Lecteur — fin", () => {
    test("fin : badge « Fin · Victoire », titre (H2), blocs, « Recommencer » et « Autres histoires » → / ; pas de « Fins découvertes »", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))
        await choose(page, /Entrer/, text(page, READER.texts.ombre))

        await choose(page, /Monter/, h2(page, "La lumière"))

        await expect(page.getByText(END_LABELS.victory)).toBeVisible()
        await expect(text(page, READER.texts.end)).toBeVisible()
        await expect(page.getByRole("button", { name: "Recommencer" })).toBeVisible()
        await expect(page.getByRole("link", { name: "Autres histoires" })).toHaveAttribute("href", "/")
        await expect(choicesList(page)).toHaveCount(0)
        await expect(page.getByText(/Fins découvertes/)).toHaveCount(0)
    })

    for (const [kind, choice, title] of [
        ["victory", /Vers la gloire/, "Le triomphe"],
        ["defeat", /Vers l'abîme/, "La chute"],
        ["neutral", /Vers la plaine/, "Le repos"],
        ["secret", /Vers la porte/, "Le mystère"],
    ] as const) {
        test(`nature de la fin « ${kind} » : badge « ${END_LABELS[kind]} »`, async ({ page }) => {
            await startReading(page, f.fins, text(page, "Quatre chemins s'ouvrent devant toi."))

            await choose(page, choice, h2(page, title))

            await expect(page.getByText(END_LABELS[kind])).toBeVisible()
        })
    }

    test("« Recommencer » : retour à la première page (variables et choix uniques remis à zéro) et marque-page remis au début", async ({ page }) => {
        await login(page)
        await startReading(page, f.phare, h2(page, "Le phare"))
        await choose(page, /Prendre la lanterne/, text(page, READER.texts.lumiere))
        await choose(page, /Monter/, h2(page, "La lumière"))
        expect(await bookmarkOf(page, f.phare)).toMatchObject({ nodeId: "e1" })

        await until(h2(page, "Le phare"), () => page.getByRole("button", { name: "Recommencer" }).click())

        await expect(text(page, READER.texts.p1Dark)).toBeVisible()
        await expect(choiceButton(page, /Prendre la lanterne/)).toBeVisible()
        await expect(bar(page).getByText("courage 0")).toBeVisible()
        expect(await bookmarkOf(page, f.phare)).toMatchObject({ nodeId: "p1", taken: [] })
    })
})

// --------------------------------------------------------------------------- Marque-page et reprise

test.describe("Lecteur — marque-page et reprise directe", () => {
    test("connecté : chaque page est sauvegardée ; recharger rouvre la même page, sans écran de titre", async ({ page }) => {
        await login(page)
        await startReading(page, f.phare, h2(page, "Le phare"))

        await choose(page, /Prendre la lanterne/, text(page, READER.texts.lumiere))
        expect(await bookmarkOf(page, f.phare)).toMatchObject({ nodeId: "lumiere", taken: ["c_lanterne"] })

        await page.reload()

        await expect(text(page, READER.texts.lumiere)).toBeVisible()
        await expect(startButton(page)).toHaveCount(0)
        await expect(bar(page).getByText("courage 1")).toBeVisible() // les variables sont reprises avec la page
    })

    test("connecté avec un marque-page créé ailleurs : la page du marque-page s'affiche directement à l'ouverture", async ({ page }) => {
        await login(page)
        await page.request.post(`/api/read/${f.phare.slug}`, { data: {} })
        const moved = await page.request.post(`/api/read/${f.phare.slug}`, { data: { choice: "c_entrer" } })
        expect(moved.status()).toBe(200)

        await page.goto(`/read/${f.phare.slug}`)

        await expect(text(page, READER.texts.ombre)).toBeVisible()
        await expect(startButton(page)).toHaveCount(0)
    })

    test("sans compte : la progression est gardée dans le navigateur ; recharger rouvre la même page, sans écran de titre", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))
        await choose(page, /Prendre la lanterne/, text(page, READER.texts.lumiere))

        await page.reload()

        await expect(text(page, READER.texts.lumiere)).toBeVisible()
        await expect(startButton(page)).toHaveCount(0)
        await expect(bar(page).getByText("Progression gardée sur cet appareil")).toBeVisible()
    })

    test("la progression sans compte reste dans CE navigateur : un autre visiteur repart de l'écran de titre", async ({ page, browser }, testInfo) => {
        await startReading(page, f.phare, h2(page, "Le phare"))
        await choose(page, /Entrer/, text(page, READER.texts.ombre))

        const other = await browser.newContext({ baseURL: testInfo.project.use.baseURL })
        const otherPage = await other.newPage()
        await otherPage.goto(`/read/${f.phare.slug}`)

        await expect(startButton(otherPage)).toBeVisible()
        await other.close()
    })
})

// --------------------------------------------------------------------------- Connexion en cours de lecture

test.describe("Lecteur — connexion en cours de lecture", () => {
    test("sans compte, jusqu'à la page 2 ; connexion (compte sans marque-page) : la progression devient son marque-page et l'histoire est dans /library", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))
        await choose(page, /Prendre la lanterne/, text(page, READER.texts.lumiere))

        await loginWith(page.request) // la session s'ouvre dans le contexte du navigateur ; le compte n'a aucun marque-page
        await page.goto(`/read/${f.phare.slug}`)

        await expect(text(page, READER.texts.lumiere)).toBeVisible()
        await expect(startButton(page)).toHaveCount(0)
        await expect.poll(async () => (await bookmarkOf(page, f.phare))?.nodeId, { timeout: 15_000 }).toBe("lumiere")

        await page.goto("/library")
        await expect(page.getByRole("main").getByRole("article").filter({ hasText: f.phare.title })).toBeVisible()
    })

    test("compte qui a déjà un marque-page sur l'histoire : c'est le sien qui s'affiche, pas la progression du navigateur", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))
        await choose(page, /Prendre la lanterne/, text(page, READER.texts.lumiere)) // navigateur à « lumiere »

        await loginWith(page.request)
        // Le marque-page du compte se pose par l'API, sans toucher à la progression du navigateur
        await page.request.post(`/api/read/${f.phare.slug}`, { data: {} })
        const moved = await page.request.post(`/api/read/${f.phare.slug}`, { data: { choice: "c_entrer" } }) // compte à « ombre »
        expect(moved.status()).toBe(200)

        await page.goto(`/read/${f.phare.slug}`)

        await expect(text(page, READER.texts.ombre)).toBeVisible()
        await expect(text(page, READER.texts.lumiere)).toHaveCount(0)
        expect(await bookmarkOf(page, f.phare)).toMatchObject({ nodeId: "ombre" })
    })
})

// --------------------------------------------------------------------------- Erreur réseau

test.describe("Lecteur — erreur réseau", () => {
    test("un choix qui ne passe pas : toast « Connexion perdue, réessaie. », la page reste affichée ; une fois la connexion revenue, le choix passe", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))
        await expect(choiceButton(page, /Prendre la lanterne/)).toBeVisible()
        const abort = (route: Route) => route.abort()
        await page.route("**/api/read/**", abort)

        // Plusieurs essais possibles avant hydratation : on clique jusqu'à voir le toast
        await until(text(page, "Connexion perdue, réessaie."), () => choiceButton(page, /Prendre la lanterne/).click())

        await expect(h2(page, "Le phare")).toBeVisible()
        await expect(text(page, READER.texts.p1Dark)).toBeVisible()
        await expect(choiceButton(page, /Prendre la lanterne/)).toBeEnabled()

        await page.unroute("**/api/read/**", abort)
        await choose(page, /Prendre la lanterne/, text(page, READER.texts.lumiere))
    })
})

// --------------------------------------------------------------------------- Erreurs 409 (demande du PO : « répare la 409 »)

const BLOCKED_TOAST = "Ce passage est bloqué : l'auteur doit corriger son histoire."
const STALE_TOAST = "Ce choix n'est plus disponible."
const LOST_TOAST = "Connexion perdue, réessaie."

/** Réponse d'erreur de l'API (problem+json) fabriquée, à brancher avec `page.route` sur les lectures. */
const readFails = (status: number, detail: string) => (route: Route) =>
    route.fulfill({
        status,
        contentType: "application/problem+json",
        body: JSON.stringify({ title: status === 409 ? "Conflict" : "Internal Server Error", status, detail }),
    })

test.describe("Lecteur — erreurs 409", () => {
    test("histoire bloquée sur un choix : toast explicite (pas « Connexion perdue »), la page reste affichée, les autres choix et « Recommencer » restent possibles", async ({ page }) => {
        await startReading(page, f.bloquee, h2(page, "Le labyrinthe"))

        await until(text(page, BLOCKED_TOAST), () => choiceButton(page, /Entrer dans le labyrinthe/).click())

        await expect(text(page, LOST_TOAST)).toHaveCount(0)
        await expect(h2(page, "Le labyrinthe")).toBeVisible()
        await expect(text(page, "Deux couloirs s'ouvrent devant toi.")).toBeVisible()
        await expect(choiceButton(page, /Entrer dans le labyrinthe/)).toBeEnabled()
        // La lecture continue ailleurs, jusqu'à « Recommencer »
        await choose(page, /Sortir/, h2(page, "La sortie"))
        await until(h2(page, "Le labyrinthe"), () => page.getByRole("button", { name: "Recommencer" }).click())
    })

    test("« Commencer » refusé (409 « Story cannot be read here ») : toast explicite, l'écran de titre reste affiché", async ({ page }) => {
        await page.goto(`/read/${f.phare.slug}`)
        await expect(startButton(page)).toBeVisible()
        await page.route("**/api/read/**", readFails(409, "Story cannot be read here"))

        await until(text(page, BLOCKED_TOAST), () => startButton(page).click())

        await expect(text(page, LOST_TOAST)).toHaveCount(0)
        await expect(startButton(page)).toBeVisible()
        await expect(h2(page, "Le phare")).toHaveCount(0)
    })

    test("« Recommencer » refusé (409 « Story cannot be read here ») : toast explicite, la fin reste affichée ; une fois l'histoire corrigée, « Recommencer » fonctionne", async ({ page }) => {
        await startReading(page, f.fins, text(page, "Quatre chemins s'ouvrent devant toi."))
        await choose(page, /Vers la gloire/, h2(page, "Le triomphe"))
        const blocked = readFails(409, "Story cannot be read here")
        await page.route("**/api/read/**", blocked)

        await until(text(page, BLOCKED_TOAST), () => page.getByRole("button", { name: "Recommencer" }).click())

        await expect(text(page, LOST_TOAST)).toHaveCount(0)
        await expect(h2(page, "Le triomphe")).toBeVisible()

        await page.unroute("**/api/read/**", blocked)
        await until(text(page, "Quatre chemins s'ouvrent devant toi."), () => page.getByRole("button", { name: "Recommencer" }).click())
    })

    test("choix périmé (le marque-page a avancé ailleurs) : la page courante est rechargée puis toast « Ce choix n'est plus disponible. »", async ({ page }) => {
        await login(page)
        await startReading(page, f.phare, h2(page, "Le phare"))
        // Un autre appareil du même compte avance : le marque-page passe à « ombre », cet onglet affiche encore « p1 »
        const moved = await page.request.post(`/api/read/${f.phare.slug}`, { data: { choice: "c_entrer" } })
        expect(moved.status()).toBe(200)

        await until(text(page, STALE_TOAST), () => choiceButton(page, /Prendre la lanterne/).click())

        await expect(text(page, LOST_TOAST)).toHaveCount(0)
        await expect(text(page, READER.texts.ombre)).toBeVisible() // la page courante du compte, rechargée
        await expect(choiceButton(page, /Prendre la lanterne/)).toHaveCount(0)
        expect(await bookmarkOf(page, f.phare)).toMatchObject({ nodeId: "ombre", taken: [] }) // rien d'écrit par le choix refusé
    })

    test("une erreur serveur (500) reste « Connexion perdue, réessaie. » : seuls les 409 ont leur message", async ({ page }) => {
        await startReading(page, f.phare, h2(page, "Le phare"))
        await expect(choiceButton(page, /Prendre la lanterne/)).toBeVisible()
        await page.route("**/api/read/**", readFails(500, "Internal Server Error"))

        await until(text(page, LOST_TOAST), () => choiceButton(page, /Prendre la lanterne/).click())

        await expect(text(page, BLOCKED_TOAST)).toHaveCount(0)
        await expect(text(page, STALE_TOAST)).toHaveCount(0)
        await expect(h2(page, "Le phare")).toBeVisible()
    })
})

// --------------------------------------------------------------------------- Le graphe ne sort jamais du serveur

test.describe("Lecteur — le navigateur ne reçoit que la page courante", () => {
    test("aucun texte d'une page non atteinte, ni de choix masqué, dans le HTML, les réponses réseau et le stockage de l'appareil", async ({ page }) => {
        const bodies: string[] = []
        page.on("response", async (response) => {
            if (!["document", "fetch", "xhr"].includes(response.request().resourceType())) return
            bodies.push(await response.text().catch(() => ""))
        })

        await startReading(page, f.phare, h2(page, "Le phare"))
        await expect(text(page, READER.texts.p1Dark)).toBeVisible()
        const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))

        const everything = [await page.content(), storage, ...bodies].join("\n")
        // Pages et fin non atteintes, branche non choisie, choix masqué
        for (const hidden of [READER.texts.lumiere, READER.texts.ombre, READER.texts.end, "Passage secret", "La lanterne brille"]) {
            expect(everything, `« ${hidden} » ne doit jamais être envoyé au navigateur`).not.toContain(hidden)
        }
        expect(bodies.length, "des réponses réseau ont bien été observées").toBeGreaterThan(0)
    })
})
