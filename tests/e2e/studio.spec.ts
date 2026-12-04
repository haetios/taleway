/**
 * Studio, étape « canevas » (demande PO : « Aussi, tu peux passer au canevas une fois qu'on a terminé de
 * discuter de cela » ; décisions PO 2026-12-04, docs/DESIGN.md §5 « Étape canevas », docs/STORY-GRAPH.md).
 *  - `/studio` : liste minimale « Mes histoires » + « Nouvelle histoire » (modale titre) ;
 *  - `/studio/{slug}` : canevas (placement, liens, suppression, annuler/rétablir, sauvegarde auto) ;
 *  - écran < 1024 px : message « écran plus large ».
 * Le contenu des nœuds (panneau latéral) est l'étape suivante : rien n'est testé de ce côté ici.
 * Chaque test crée son utilisateur (connexion API) : quota de création 10 histoires/h/utilisateur.
 */

import { expect, test, type Page, type Route } from "@playwright/test"
import { getProfileIdByUsername, insertLegacyDraft } from "../helpers/db"
import { publishableGraph } from "../helpers/story-graph"
import { login, runId } from "./helpers/auth"
import { createAuthor } from "./helpers/stories"
import {
    SLOTS,
    alertBadge,
    canvasOf,
    choiceLabel,
    createDraft,
    dragLinkToEmpty,
    dragToPoint,
    linkNodes,
    nodeOf,
    openCanvas,
    placeNode,
    saveStatus,
    selectNode,
    spreadPublishableGraph,
    storedGraph,
    toolbarOf,
} from "./helpers/studio"

const main = (page: Page) => page.getByRole("main")
const h1 = (page: Page) => main(page).getByRole("heading", { level: 1, name: "Mes histoires", exact: true })

// ---------------------------------------------------------------------------
// /studio — Mes histoires
// ---------------------------------------------------------------------------

test.describe("Studio — Mes histoires (/studio)", () => {
    test.use({ viewport: { width: 1280, height: 900 } })

    const expectInvitation = async (page: Page) => {
        await expect(main(page).getByText("Connecte-toi pour écrire tes histoires.")).toBeVisible()
        await expect(main(page).getByRole("link", { name: "Se connecter" })).toHaveAttribute("href", "/auth?next=%2Fstudio")
        await expect(main(page).getByRole("button", { name: "Nouvelle histoire" })).toHaveCount(0)
    }

    /** Ouvre la modale : un clic avant l'hydratation peut être perdu, on reclique jusqu'à son ouverture. */
    async function openNewStoryDialog(page: Page) {
        const dialog = page.getByRole("dialog")
        const button = main(page).getByRole("button", { name: "Nouvelle histoire" }).first()
        await expect(async () => {
            if (!(await dialog.isVisible())) await button.click()
            await expect(dialog).toBeVisible({ timeout: 3_000 })
        }).toPass({ timeout: 30_000 })
        return dialog
    }

    test("visiteur déconnecté : invitation « Se connecter » vers /auth?next=/studio (pas de création possible)", async ({ page }) => {
        await page.goto("/studio")

        await expect(h1(page)).toBeVisible()
        await expectInvitation(page)
    })

    test("connecté sans pseudo : même invitation", async ({ page }) => {
        await login(page, { withProfile: false })
        await page.goto("/studio")

        await expect(h1(page)).toBeVisible()
        await expectInvitation(page)
    })

    test("connecté sans histoire : « Tu n'as pas encore d'histoire. » et bouton « Nouvelle histoire »", async ({ page }) => {
        await login(page)
        await page.goto("/studio")

        await expect(h1(page)).toBeVisible()
        await expect(main(page).getByText("Tu n'as pas encore d'histoire.")).toBeVisible()
        await expect(main(page).getByRole("button", { name: "Nouvelle histoire" }).first()).toBeVisible()
    })

    test("liste : brouillon et publiée avec leur statut, plus récente d'abord ; archivée et histoires d'autrui absentes", async ({ page, playwright }, testInfo) => {
        await login(page)
        const id = runId()
        const draft = `Brouillon ${id}`
        const published = `Publiee ${id}`
        const archived = `Archivee ${id}`
        const foreign = `Etrangere ${id}`

        const slugDraft = await createDraft(page.request, draft)
        const slugPublished = await createDraft(page.request, published, { graph: publishableGraph(), status: "published" })
        const slugArchived = await createDraft(page.request, archived)
        expect((await page.request.delete(`/api/story/${slugArchived}`)).status()).toBe(204)
        const other = await createAuthor(playwright, testInfo)
        try {
            await createDraft(other.api, foreign)
        } finally {
            await other.api.dispose()
        }

        await page.goto("/studio")

        await expect(main(page).getByRole("link", { name: draft })).toHaveAttribute("href", `/studio/${slugDraft}`)
        await expect(main(page).getByRole("link", { name: published })).toHaveAttribute("href", `/studio/${slugPublished}`)
        await expect(main(page).getByText("Brouillon", { exact: true })).toHaveCount(1)
        await expect(main(page).getByText("Publiée", { exact: true })).toHaveCount(1)
        await expect(main(page).getByText(/Modifiée le \d{1,2} \S+ \d{4}/)).toHaveCount(2)
        await expect(main(page).getByText(archived)).toHaveCount(0)
        await expect(main(page).getByText(foreign)).toHaveCount(0)
        await expect(main(page).getByText("Tu n'as pas encore d'histoire.")).toHaveCount(0)

        // Plus récemment modifiée d'abord : la publiée (modifiée après la création du brouillon) est en tête.
        const titles = await main(page).getByRole("link").filter({ hasText: id }).allTextContents()
        expect(titles).toHaveLength(2)
        expect(titles[0]).toContain(published)
        expect(titles[1]).toContain(draft)
    })

    // Test issu de l'ancien coming-soon.spec.ts (pages « Bientôt » : plus aucune) : le lien d'en-tête du site mène ici.
    test("« Créer une histoire » du header mène à « Mes histoires » (/studio)", async ({ page }) => {
        await page.goto("/")
        const create = page.getByRole("banner").getByRole("link", { name: "Créer une histoire" }).filter({ visible: true })

        await create.click()

        await expect(page).toHaveURL((url) => url.pathname === "/studio")
        await expect(h1(page)).toBeVisible()
    })

    test("« Nouvelle histoire » : titre → « Créer » crée l'histoire et ouvre son canevas avec le seul Début", async ({ page }) => {
        await login(page)
        const title = `Nouvelle ${runId()}`
        await page.goto("/studio")

        const dialog = await openNewStoryDialog(page)
        await dialog.getByLabel("Titre").fill(title)
        await dialog.getByRole("button", { name: "Créer" }).click()

        await expect(page).toHaveURL((url) => /^\/studio\/[^/]+$/.test(url.pathname))
        await expect(nodeOf(page, "Début")).toBeVisible()
        await expect(alertBadge(page, 1)).toBeVisible()
        await expect(page.getByText(title).first()).toBeVisible()
        const slug = new URL(page.url()).pathname.split("/").pop()!
        const graph = await storedGraph(page.request, slug)
        expect(graph.nodes.map((n) => n.type)).toEqual(["start"])
        expect(graph.edges).toEqual([])
    })

    // Next 16 conserve l'état des pages déjà visitées : sans remise à zéro, la modale et son « Créer » en chargement reviennent.
    test("« Précédent » depuis le canevas : liste à jour, modale fermée, « Nouvelle histoire » rouvre une modale vierge", async ({ page }) => {
        await login(page)
        const title = `Retour ${runId()}`
        await page.goto("/studio")
        const dialog = await openNewStoryDialog(page)
        await dialog.getByLabel("Titre").fill(title)
        await dialog.getByRole("button", { name: "Créer" }).click()
        await expect(page).toHaveURL((url) => /^\/studio\/[^/]+$/.test(url.pathname))
        await expect(nodeOf(page, "Début")).toBeVisible()

        await page.goBack()

        await expect(page).toHaveURL((url) => url.pathname === "/studio")
        await expect(h1(page)).toBeVisible()
        await expect(page.getByRole("dialog")).toHaveCount(0)
        await expect(main(page).getByRole("link", { name: title })).toBeVisible()
        const reopened = await openNewStoryDialog(page)
        await expect(reopened.getByLabel("Titre")).toHaveValue("")
        await expect(reopened.getByRole("button", { name: "Créer" })).toBeEnabled()
    })

    test("titre déjà pris : message d'erreur sous le champ, la modale reste ouverte, pas de navigation", async ({ page }) => {
        await login(page)
        const title = `Doublon ${runId()}`
        await createDraft(page.request, title)
        await page.goto("/studio")

        const dialog = await openNewStoryDialog(page)
        const field = dialog.getByLabel("Titre")
        await field.fill(title)
        await dialog.getByRole("button", { name: "Créer" }).click()

        await expect(field).toHaveAttribute("aria-invalid", "true")
        await expect(dialog).toBeVisible()
        expect(new URL(page.url()).pathname).toBe("/studio")
    })
})

// ---------------------------------------------------------------------------
// /studio/{slug} — canevas
// ---------------------------------------------------------------------------

test.describe("Studio — canevas (/studio/{slug})", () => {
    test.use({ viewport: { width: 1600, height: 900 } })

    /** Utilisateur connecté + histoire neuve (Début seul), canevas ouvert et hydraté. */
    async function openNewStory(page: Page) {
        const user = await login(page)
        const slug = await createDraft(page.request, `Canevas ${runId()}`)
        await openCanvas(page, slug)
        return { user, slug }
    }

    const storedTypes = async (page: Page, slug: string) => (await storedGraph(page.request, slug)).nodes.map((n) => n.type).sort()

    test.describe("ouverture", () => {
        test("histoire neuve : seul le Début et « 1 alerte » ; pas de pied de page du site", async ({ page }) => {
            await openNewStory(page)

            await expect(canvasOf(page)).toBeVisible()
            await expect(toolbarOf(page)).toBeVisible()
            await expect(alertBadge(page, 1)).toBeVisible()
            await expect(canvasOf(page).getByLabel(/^(Page|Fin|Aiguillage|Note) \S/)).toHaveCount(0)
            await expect(page.getByRole("contentinfo")).toHaveCount(0) // pleine fenêtre : ni header ni footer du site
            // Pas d'attribution « React Flow » sur le canevas (demande PO).
            await expect(canvasOf(page).getByRole("link", { name: /React Flow/i })).toHaveCount(0)
            await expect(canvasOf(page).getByText(/React Flow/i)).toHaveCount(0)
            await expect(page.getByRole("link", { name: "Mes histoires" })).toHaveAttribute("href", "/studio")
        })

        test("graphe stocké illisible (ancien `{}`) : ouvert comme une histoire neuve", async ({ page }) => {
            const user = await login(page)
            const slug = await insertLegacyDraft(await getProfileIdByUsername(user.username!), `Heritee ${runId()}`)

            await openCanvas(page, slug)

            await expect(alertBadge(page, 1)).toBeVisible()
        })

        test("histoire d'un autre auteur : « Histoire introuvable » et lien « Mes histoires »", async ({ page, playwright }, testInfo) => {
            await login(page)
            const other = await createAuthor(playwright, testInfo)
            let slug: string
            try {
                slug = await createDraft(other.api, `Privee ${runId()}`)
            } finally {
                await other.api.dispose()
            }

            await page.goto(`/studio/${slug}`)

            await expect(page.getByText("Histoire introuvable")).toBeVisible()
            await expect(page.getByRole("link", { name: "Mes histoires" })).toHaveAttribute("href", "/studio")
            await expect(canvasOf(page)).toHaveCount(0)
        })

        test("slug inconnu : « Histoire introuvable »", async ({ page }) => {
            await login(page)

            await page.goto("/studio/inconnue-2k3m4n")

            await expect(page.getByText("Histoire introuvable")).toBeVisible()
            await expect(canvasOf(page)).toHaveCount(0)
        })

        test("histoire archivée : « Histoire introuvable »", async ({ page }) => {
            await login(page)
            const slug = await createDraft(page.request, `Archivee ${runId()}`)
            expect((await page.request.delete(`/api/story/${slug}`)).status()).toBe(204)

            await page.goto(`/studio/${slug}`)

            await expect(page.getByText("Histoire introuvable")).toBeVisible()
        })

        test("visiteur déconnecté : invitation à se connecter, pas de canevas", async ({ page }) => {
            await page.goto("/studio/inconnue-2k3m4n")

            await expect(page.getByRole("link", { name: "Se connecter" })).toHaveAttribute("href", "/auth?next=%2Fstudio%2Finconnue-2k3m4n")
            await expect(canvasOf(page)).toHaveCount(0)
        })
    })

    test.describe("placement des nœuds", () => {
        test("outil « Page » puis clic sur le canevas : « Page Nouvelle page » apparaît (outil `aria-pressed` pendant le placement)", async ({ page }) => {
            await openNewStory(page)
            const tool = toolbarOf(page).getByRole("button", { name: "Page" })
            await expect(tool).toHaveAttribute("aria-pressed", "false")

            await placeNode(page, "Page", SLOTS.topRight)

            await expect(nodeOf(page, "Page Nouvelle page")).toBeVisible()
            await expect(nodeOf(page, "Début")).toBeVisible()
            // Outil à usage unique (décision PO) : désactivé une fois le nœud posé.
            await expect(tool).toHaveAttribute("aria-pressed", "false")
        })

        test("touche P : active l'outil Page, un clic pose la page", async ({ page }) => {
            await openNewStory(page)
            const tool = toolbarOf(page).getByRole("button", { name: "Page" })

            // Réessaie jusqu'à ce que le raccourci soit installé (hydratation) sans jamais le basculer deux fois.
            await expect(async () => {
                if ((await tool.getAttribute("aria-pressed")) !== "true") await page.keyboard.press("p")
                await expect(tool).toHaveAttribute("aria-pressed", "true", { timeout: 1_500 })
            }).toPass({ timeout: 15_000 })
            const box = (await canvasOf(page).boundingBox())!
            await page.mouse.click(box.x + box.width * SLOTS.topRight.fx, box.y + box.height * SLOTS.topRight.fy)

            await expect(nodeOf(page, "Page Nouvelle page")).toBeVisible()
        })

        test("Échap annule le placement : l'outil se désactive et un clic sur le canevas ne crée rien", async ({ page }) => {
            await openNewStory(page)
            const tool = toolbarOf(page).getByRole("button", { name: "Page" })
            await tool.click()
            await expect(tool).toHaveAttribute("aria-pressed", "true")

            await page.keyboard.press("Escape")

            await expect(tool).toHaveAttribute("aria-pressed", "false")
            const box = (await canvasOf(page).boundingBox())!
            await page.mouse.click(box.x + box.width * SLOTS.topRight.fx, box.y + box.height * SLOTS.topRight.fy)
            await expect(nodeOf(page, "Page Nouvelle page")).toHaveCount(0)
            await expect(alertBadge(page, 1)).toBeVisible()
        })

        test("Fin, Aiguillage et Note se posent avec leurs valeurs par défaut (note vide enregistrée)", async ({ page }) => {
            const { slug } = await openNewStory(page)

            await placeNode(page, "Fin", SLOTS.topRight)
            await placeNode(page, "Aiguillage", SLOTS.bottomRight)
            await placeNode(page, "Note", SLOTS.topLeft)

            await expect(nodeOf(page, "Fin Nouvelle fin")).toBeVisible()
            await expect(nodeOf(page, "Aiguillage Aiguillage")).toBeVisible()
            await expect.poll(() => storedTypes(page, slug), { timeout: 15_000 }).toEqual(["end", "note", "router", "start"])
            const nodes = (await storedGraph(page.request, slug)).nodes
            expect(nodes.find((n) => n.type === "note")!.data).toEqual({ text: "" })
            expect(nodes.find((n) => n.type === "end")!.data).toEqual({ title: "Nouvelle fin", kind: "neutral", blocks: [] })
            expect(nodes.find((n) => n.type === "router")!.data).toEqual({ title: "Aiguillage" })
        })
    })

    test.describe("liens", () => {
        test("Début → fin : poignées « Sortie » → « Entrée », l'alerte du Début disparaît (« Aucune alerte »)", async ({ page }) => {
            await openNewStory(page)
            await placeNode(page, "Fin", SLOTS.topRight)
            await expect(alertBadge(page, 2)).toBeVisible() // Début non relié + fin inatteignable

            await linkNodes(page, "Début", "Fin Nouvelle fin")

            await expect(alertBadge(page, 0)).toBeVisible()
        })

        test("Début → page → fin : bouton « Nouveau choix » sur l'arête, « Aucune alerte », liens enregistrés", async ({ page }) => {
            const { slug } = await openNewStory(page)
            await placeNode(page, "Page", SLOTS.topRight)
            await placeNode(page, "Fin", SLOTS.bottomRight)

            await linkNodes(page, "Début", "Page Nouvelle page")
            await linkNodes(page, "Page Nouvelle page", "Fin Nouvelle fin")

            await expect(choiceLabel(page, "Nouveau choix")).toBeVisible()
            await expect(alertBadge(page, 0)).toBeVisible()
            await expect
                .poll(async () => (await storedGraph(page.request, slug)).edges.map((e) => e.type).sort(), { timeout: 15_000 })
                .toEqual(["choice", "next"])
            const choice = (await storedGraph(page.request, slug)).edges.find((e) => e.type === "choice")!
            expect(choice.data).toMatchObject({ label: "Nouveau choix", order: 0, conditions: [], effects: [], whenUnmet: "hidden", once: false })
        })

        test("lien lâché dans le vide depuis la sortie d'une page : nouvelle « Page Nouvelle page » reliée", async ({ page }) => {
            await openNewStory(page)
            await placeNode(page, "Page", SLOTS.topRight)
            await linkNodes(page, "Début", "Page Nouvelle page")
            await expect(nodeOf(page, "Page Nouvelle page")).toHaveCount(1)

            await dragLinkToEmpty(page, "Page Nouvelle page", SLOTS.bottomCenter)

            await expect(nodeOf(page, "Page Nouvelle page")).toHaveCount(2)
            await expect(choiceLabel(page, "Nouveau choix")).toHaveCount(1)
        })
    })

    test.describe("suppression", () => {
        test("Suppr sur un nœud sélectionné : il disparaît avec ses liens ; les autres nœuds restent", async ({ page }) => {
            await login(page)
            const slug = await createDraft(page.request, `Suppression ${runId()}`, { graph: spreadPublishableGraph() })
            await openCanvas(page, slug)
            await expect(nodeOf(page, "Page Page p1")).toBeVisible()
            await expect(choiceLabel(page, "Continuer")).toBeVisible()
            await expect(alertBadge(page, 0)).toBeVisible()

            await selectNode(page, "Page Page p1")
            await page.keyboard.press("Delete")

            await expect(nodeOf(page, "Page Page p1")).toHaveCount(0)
            await expect(choiceLabel(page, "Continuer")).toHaveCount(0)
            await expect(nodeOf(page, "Début")).toBeVisible()
            await expect(nodeOf(page, "Fin Fin e1")).toBeVisible()
            await expect(alertBadge(page, 2)).toBeVisible() // Début non relié + fin inatteignable
        })

        test("Retour arrière sur un lien sélectionné : le lien disparaît, les deux nœuds restent", async ({ page }) => {
            await login(page)
            const slug = await createDraft(page.request, `Lien ${runId()}`, { graph: spreadPublishableGraph() })
            await openCanvas(page, slug)
            await expect(choiceLabel(page, "Continuer")).toBeVisible()

            await choiceLabel(page, "Continuer").click() // sélectionne l'arête
            await page.keyboard.press("Backspace")

            await expect(choiceLabel(page, "Continuer")).toHaveCount(0)
            await expect(nodeOf(page, "Page Page p1")).toBeVisible()
            await expect(nodeOf(page, "Fin Fin e1")).toBeVisible()
        })

        // Le Début sélectionné n'est pas vérifiable par un attribut accessible (spec muette) : on s'assure
        // seulement que le clic puis les deux touches de suppression le laissent en place.
        test("le Début ne se supprime pas", async ({ page }) => {
            await openNewStory(page)

            await selectNode(page, "Début")
            await page.keyboard.press("Delete")
            await page.keyboard.press("Backspace")

            await expect(nodeOf(page, "Début")).toBeVisible()
        })
    })

    test.describe("annuler / rétablir", () => {
        test("boutons « Annuler » puis « Rétablir » : la page posée disparaît puis revient", async ({ page }) => {
            await openNewStory(page)
            await placeNode(page, "Page", SLOTS.topRight)
            await expect(nodeOf(page, "Page Nouvelle page")).toBeVisible()

            await page.getByRole("button", { name: "Annuler" }).click()
            await expect(nodeOf(page, "Page Nouvelle page")).toHaveCount(0)

            await page.getByRole("button", { name: "Rétablir" }).click()
            await expect(nodeOf(page, "Page Nouvelle page")).toBeVisible()
        })

        test("clavier : Ctrl+Z annule, Ctrl+Maj+Z rétablit", async ({ page }) => {
            await openNewStory(page)
            await placeNode(page, "Page", SLOTS.topRight)
            await expect(nodeOf(page, "Page Nouvelle page")).toBeVisible()

            await page.keyboard.press("Control+z")
            await expect(nodeOf(page, "Page Nouvelle page")).toHaveCount(0)

            await page.keyboard.press("Control+Shift+Z")
            await expect(nodeOf(page, "Page Nouvelle page")).toBeVisible()
        })
    })

    test("Ctrl+Y rétablit aussi", async ({ page }) => {
        await openNewStory(page)
        await placeNode(page, "Page", SLOTS.topRight)
        await expect(nodeOf(page, "Page Nouvelle page")).toBeVisible()
        await page.keyboard.press("Control+z")
        await expect(nodeOf(page, "Page Nouvelle page")).toHaveCount(0)

        await page.keyboard.press("Control+y")

        await expect(nodeOf(page, "Page Nouvelle page")).toBeVisible()
    })

    test.describe("sauvegarde automatique", () => {
        test("après une modification : « Enregistré », graphe relu par l'API contenant la page, identique après rechargement", async ({ page }) => {
            const { slug } = await openNewStory(page)

            await placeNode(page, "Page", SLOTS.topRight)

            // L'état initial est déjà « Enregistré » : seule la relecture de l'API prouve que la sauvegarde a eu lieu.
            await expect.poll(() => storedTypes(page, slug), { timeout: 15_000 }).toEqual(["page", "start"])
            await expect(saveStatus(page)).toHaveText(/^\s*Enregistré/)
            const pageNode = (await storedGraph(page.request, slug)).nodes.find((n) => n.type === "page")!
            expect(pageNode.data).toMatchObject({ title: "Nouvelle page", showTitle: false })
            expect((pageNode.data as { blocks: unknown[] }).blocks).toHaveLength(1)

            await page.reload()

            await expect(nodeOf(page, "Début")).toBeVisible()
            await expect(nodeOf(page, "Page Nouvelle page")).toBeVisible()
            await expect(nodeOf(page, "Page Nouvelle page")).toHaveCount(1)
        })

        test("déplacer un nœud est enregistré (nouvelle position relue par l'API)", async ({ page }) => {
            const { slug } = await openNewStory(page)
            await placeNode(page, "Page", SLOTS.topRight)
            await expect.poll(() => storedTypes(page, slug), { timeout: 15_000 }).toEqual(["page", "start"])
            const before = (await storedGraph(page.request, slug)).nodes.find((n) => n.type === "page")!.position

            const node = nodeOf(page, "Page Nouvelle page")
            const box = (await node.boundingBox())!
            await dragToPoint(page, node, { x: box.x + box.width / 2, y: box.y + box.height / 2 + 120 })

            await expect
                .poll(async () => (await storedGraph(page.request, slug)).nodes.find((n) => n.type === "page")!.position, { timeout: 15_000 })
                .not.toEqual(before)
        })

        /** Fait échouer les sauvegardes (PUT) seulement ; les lectures passent. Renvoie la fonction qui rétablit le réseau. */
        async function failSaves(page: Page, mode: "abort" | "error") {
            const handler = (route: Route) => {
                if (route.request().method() !== "PUT") return route.fallback()
                return mode === "abort" ? route.abort() : route.fulfill({ status: 500, contentType: "application/problem+json", body: "{}" })
            }
            await page.route(/\/api\/story\/[^/?]+$/, handler)
            return () => page.unroute(/\/api\/story\/[^/?]+$/, handler)
        }

        test("échec de sauvegarde : « Non enregistré » + « Réessayer » ; réessayer enregistre", async ({ page }) => {
            const { slug } = await openNewStory(page)
            const restoreNetwork = await failSaves(page, "error")

            await placeNode(page, "Page", SLOTS.topRight)

            await expect(saveStatus(page)).toHaveText(/Non enregistré/)
            const retry = page.getByRole("button", { name: "Réessayer" })
            await expect(retry).toBeVisible()
            expect(await storedTypes(page, slug)).toEqual(["start"])

            await restoreNetwork()
            await retry.click()

            await expect(saveStatus(page)).toHaveText(/^\s*Enregistré/)
            expect(await storedTypes(page, slug)).toEqual(["page", "start"])
        })

        test("quitter avec une modification non enregistrée : confirmation du navigateur (beforeunload)", async ({ page }) => {
            await openNewStory(page)
            await failSaves(page, "abort")
            await placeNode(page, "Page", SLOTS.topRight)
            await expect(saveStatus(page)).toHaveText(/Non enregistré/)
            const dialogs: string[] = []
            page.once("dialog", (dialog) => {
                dialogs.push(dialog.type())
                void dialog.dismiss() // on reste sur la page
            })

            await page.close({ runBeforeUnload: true })

            await expect.poll(() => dialogs).toEqual(["beforeunload"])
        })

        test("histoire publiée rendue non publiable (fin supprimée) : « Non enregistré », graphe stocké inchangé", async ({ page }) => {
            await login(page)
            const slug = await createDraft(page.request, `Publiee ${runId()}`, { graph: spreadPublishableGraph(), status: "published" })
            await openCanvas(page, slug)
            await expect(nodeOf(page, "Fin Fin e1")).toBeVisible()

            await selectNode(page, "Fin Fin e1")
            await page.keyboard.press("Delete")

            await expect(saveStatus(page)).toHaveText(/Non enregistré/)
            const graph = await storedGraph(page.request, slug)
            expect(graph.nodes.map((n) => n.id).sort()).toEqual(["e1", "p1", "start"])
            expect(graph.edges.map((e) => e.id).sort()).toEqual(["c1", "n1"])
        })
    })
})

// ---------------------------------------------------------------------------
// Petit écran
// ---------------------------------------------------------------------------

test.describe("Studio — petit écran", () => {
    test.use({ viewport: { width: 800, height: 900 } })

    test("moins de 1024 px : « Le studio s'utilise sur un écran plus large. » et lien « Mes histoires »", async ({ page }) => {
        await login(page)
        const slug = await createDraft(page.request, `Mobile ${runId()}`)

        await page.goto(`/studio/${slug}`)

        await expect(page.getByText("Le studio s'utilise sur un écran plus large.")).toBeVisible()
        await expect(page.getByRole("link", { name: "Mes histoires" })).toHaveAttribute("href", "/studio")
        await expect(canvasOf(page)).toBeHidden()
    })
})
