import { describe, expect, it, beforeAll } from "vitest";
import { createTestUser, post, type TestUser } from "../helpers/auth";
import { request } from "../helpers/http";
import { detachStory } from "../helpers/db";
import { publishableGraph } from "../helpers/story-graph";

let user: TestUser;

describe("POST /api/story", () => {
  beforeAll(async () => {
    // Utilisateur isolé pour cette suite : rejouable seul(e) ou avec les autres
    user = await createTestUser("stories");
  });

  it("400 — titre manquant", async () => {
    const { res } = await post("/api/story", { title: "" }, user.cookie);
    expect(res.status).toBe(400);
  });

  it("401 — sans session", async () => {
    const { res } = await post("/api/story", { title: "Sans session" });
    expect(res.status).toBe(401);
  });

  it("201 — crée l'histoire", async () => {
    const { res } = await post(
      "/api/story",
      { title: `Le pouvoir de demain ${user.username}` },
      user.cookie
    );
    expect(res.status).toBe(201);
  });

  it("409 — même titre pour le même auteur", async () => {
    const title = `Conflit ${user.username}`;
    await post("/api/story", { title }, user.cookie);
    const { res } = await post("/api/story", { title }, user.cookie);
    expect(res.status).toBe(409);
  });

  it("429 — rate limit dépassé (11e création dans l'heure, limite à 10)", async () => {
    // User dédié, frais → compteur Redis à zéro pour lui
    const rl = await createTestUser("ratelimit");

    for (let i = 0; i < 11; i++) {
      const { res } = await post(
        "/api/story",
        { title: `RL ${rl.username} ${i}` },
        rl.cookie
      );
      if (i < 10) {
        expect(res.status).toBe(201);
      } else {
        expect(res.status).toBe(429);
        // Header standard pour que le client attende avant de retenter
        expect(res.headers.get("retry-after")).not.toBeNull();
      }
    }
  });
});


// ---------------------------------------------------------------------------
// GET /api/story — catalogue (page d'accueil, scroll infini)
// Contrat : docs/API.yml — réponse { data: StoryListItem[], meta: { nextCursor, total } },
// tri id décroissant, pagination keyset (cursor = id de la dernière histoire reçue).
// Base partagée (des centaines d'histoires publiées) : chaque cas est isolé par un
// marqueur unique par run dans le titre ou par un pseudo unique.
// ---------------------------------------------------------------------------

interface ListItem {
  id: number;
  title: string;
  slug: string;
  authorUsername: string | null;
  graph?: unknown;
}

interface ListResponse {
  data: ListItem[];
  meta: { nextCursor: number | null; total: number };
}

/** GET /api/story avec query params (encodés). */
async function list(params: Record<string, string | number> = {}) {
  const qs = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)])
  ).toString();
  const { res, json } = await request(`/api/story${qs ? `?${qs}` : ""}`, "GET");
  return { res, json: json as ListResponse };
}

/** Crée puis publie une histoire ; renvoie la row (id, slug, profileId…). */
async function publish(
  author: TestUser,
  title: string,
  fields: Record<string, unknown> = {}
) {
  const { res, json } = await post("/api/story", { title }, author.cookie);
  expect(res.status, `POST /api/story « ${title} »`).toBe(201);
  const slug = json.data.slug as string;
  const { res: putRes, json: putJson } = await request(
    `/api/story/${slug}`,
    "PUT",
    { graph: publishableGraph(), status: "published", ...fields },
    author.cookie
  );
  expect(putRes.status, `PUT /api/story/${slug}`).toBe(200);
  return putJson.data as { id: number; slug: string; profileId: string };
}

describe("GET /api/story", () => {
  // Rate limit création : 10/h/utilisateur → l'auteur crée 9 histoires au maximum ici
  let author: TestUser;
  let runId: string;
  /** Marqueur des 2 histoires de base (1 publiée + 1 brouillon) */
  let unique: string;
  let publishedSlug: string;

  beforeAll(async () => {
    runId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    unique = `listtest_${runId}`;
    author = await createTestUser("listauthor");

    // Brouillon : ne doit jamais être listé
    const { res: draftRes } = await post(
      "/api/story",
      { title: `Draft caché ${unique}` },
      author.cookie
    );
    expect(draftRes.status).toBe(201);

    const published = await publish(author, `Publiée ${unique}`, { category: "romance" });
    publishedSlug = published.slug;
  });

  describe("forme de la réponse", () => {
    it("200 — { data, meta } : la publiée sans le brouillon, total et fin de liste", async () => {
      const { res, json } = await list({ title: unique });
      expect(res.status).toBe(200);
      expect(json.data.map((s) => s.title)).toEqual([`Publiée ${unique}`]);
      expect(json.meta).toEqual({ nextCursor: null, total: 1 });
    });

    it("200 — chaque item porte le pseudo de l'auteur (authorUsername)", async () => {
      const { json } = await list({ title: unique });
      expect(json.data[0].authorUsername).toBe(author.username);
    });

    it("200 — les items n'exposent pas le graphe", async () => {
      const { json } = await list({ title: unique });
      const item = json.data.find((s) => s.slug === publishedSlug);
      expect(item).toBeDefined();
      expect(item!.graph).toBeUndefined();
    });

    it("200 — recherche sans résultat → data vide, total 0, nextCursor null", async () => {
      const { res, json } = await list({ title: `zzz-inconnu-${unique}` });
      expect(res.status).toBe(200);
      expect(json).toEqual({ data: [], meta: { nextCursor: null, total: 0 } });
    });
  });

  describe("filtres", () => {
    it("200 — titre : sous-chaîne insensible à la casse", async () => {
      const { json } = await list({ title: `PUBLIÉE ${unique.toUpperCase()}` });
      expect(json.data.map((s) => s.title)).toEqual([`Publiée ${unique}`]);
    });

    // Sans échappement, `%` et `_` seraient des jokers LIKE et ces recherches trouveraient « Publiée … »
    it("200 — titre : `%` et `_` sont pris littéralement", async () => {
      const percent = await list({ title: `Pub%${unique}` });
      expect(percent.json.meta.total).toBe(0);

      const underscore = await list({ title: `Publi_e ${unique}` });
      expect(underscore.json.meta.total).toBe(0);
    });

    it("200 — catégories, combinées au titre (ET logique)", async () => {
      const match = await list({ title: unique, categories: "horror,romance" });
      expect(match.json.data.map((s) => s.title)).toEqual([`Publiée ${unique}`]);

      const noMatch = await list({ title: unique, categories: "horror" });
      expect(noMatch.json.meta.total).toBe(0);
    });

    it("400 — catégorie invalide", async () => {
      const { res } = await list({ categories: "pouet" });
      expect(res.status).toBe(400);
    });

    it("200 — author : sous-chaîne du pseudo, insensible à la casse", async () => {
      // Partie du pseudo unique (sans le préfixe commun aux autres runs), en majuscules
      const { res, json } = await list({ author: author.username.slice(4).toUpperCase() });
      expect(res.status).toBe(200);
      expect(json.meta.total).toBeGreaterThanOrEqual(1);
      expect(json.data.map((s) => s.title)).toContain(`Publiée ${unique}`);
      expect(json.data.every((s) => s.authorUsername === author.username)).toBe(true);
    });

    it("200 — author : `_` pris littéralement", async () => {
      // « _istauthor_… » ne correspond à aucun pseudo, sauf si `_` est un joker LIKE
      const { json } = await list({ author: `_${author.username.slice(1)}` });
      expect(json.meta.total).toBe(0);
    });

    it("200 — author combiné au titre (ET logique) : exclut le même titre d'un autre auteur", async () => {
      // Même titre chez deux auteurs : seul le filtre author peut les départager
      const title = `Commune ${runId}`;
      const other = await createTestUser("listother");
      await publish(author, title);
      await publish(other, title);

      const both = await list({ title });
      expect(both.json.meta.total).toBe(2);

      const { json } = await list({ author: author.username, title });
      expect(json.meta.total).toBe(1);
      expect(json.data).toHaveLength(1);
      expect(json.data[0].authorUsername).toBe(author.username);
    });

    it("200 — histoire sans auteur (profile_id null) : toujours listée, authorUsername null", async () => {
      // Données antérieures au 2026-12-02 (l'API ne produit plus cet état) : préparé en SQL.
      // Garde-fou contre une jointure interne sur profiles qui ferait disparaître ces histoires.
      // Auteur dédié : le quota de création (10/h) de `author` est déjà presque épuisé par ce describe
      const orphanAuthor = await createTestUser("listorphan");
      const title = `Sans auteur ${runId}`;
      const story = await publish(orphanAuthor, title);
      await detachStory(story.id);

      const { json } = await list({ title });
      expect(json.meta.total).toBe(1);
      expect(json.data).toHaveLength(1);
      expect(json.data[0].authorUsername).toBeNull();
    });

    it("200 — auteur supprimé : ses histoires disparaissent du catalogue", async () => {
      // Décision PO 2026-12-02 : supprimer son compte supprime toutes ses histoires
      const goneAuthor = await createTestUser("listgone");
      const title = `Partie avec son auteur ${runId}`;
      const story = await publish(goneAuthor, title);
      expect((await list({ title })).json.meta.total).toBe(1);

      const { res: delRes } = await request(
        `/api/profile/${story.profileId}`,
        "DELETE",
        undefined,
        goneAuthor.cookie
      );
      expect(delRes.status).toBe(204);

      const { json } = await list({ title });
      expect(json).toEqual({ data: [], meta: { nextCursor: null, total: 0 } });
    });
  });

  describe("pagination (curseur) et tri", () => {
    it("200 — sans limit : 24 histoires par page", async () => {
      const { json } = await list();
      expect(json.data.length).toBe(Math.min(24, json.meta.total));
    });

    it("200 — limit=50 (maximum) accepté", async () => {
      const { res, json } = await list({ limit: 50 });
      expect(res.status).toBe(200);
      expect(json.data.length).toBe(Math.min(50, json.meta.total));
    });

    it.each(["limit=0", "limit=51", "limit=abc", "cursor=abc", "cursor=0"])(
      "400 — %s invalide",
      async (qs) => {
        const { res, json } = await request(`/api/story?${qs}`, "GET");
        expect(res.status).toBe(400);
        expect(json.status).toBe(400);
      }
    );

    it("200 — plus récentes d'abord, pages enchaînées par nextCursor sans doublon", async () => {
      const marker = `pg_${runId}`;
      const first = await publish(author, `Page ${marker} n°1`);
      const second = await publish(author, `Page ${marker} n°2`);
      const third = await publish(author, `Page ${marker} n°3`);

      const page1 = await list({ title: marker, limit: 2 });
      expect(page1.json.data.map((s) => s.id)).toEqual([third.id, second.id]);
      expect(page1.json.meta.total).toBe(3);
      // Contrat : le curseur est l'id de la dernière histoire de la page
      expect(page1.json.meta.nextCursor).toBe(second.id);

      const page2 = await list({ title: marker, limit: 2, cursor: page1.json.meta.nextCursor! });
      expect(page2.json.data.map((s) => s.id)).toEqual([first.id]);
      // total indépendant du curseur
      expect(page2.json.meta.total).toBe(3);
      expect(page2.json.meta.nextCursor).toBeNull();

      // Page pile pleine : pas de curseur vers une page vide
      const exact = await list({ title: marker, limit: 3 });
      expect(exact.json.data).toHaveLength(3);
      expect(exact.json.meta.nextCursor).toBeNull();
    });

    it("200 — pagination stable : une histoire publiée entre deux pages n'entraîne ni doublon ni saut", async () => {
      const marker = `stab_${runId}`;
      const older = await publish(author, `Stable ${marker} n°1`);
      const newer = await publish(author, `Stable ${marker} n°2`);

      const page1 = await list({ title: marker, limit: 1 });
      expect(page1.json.data.map((s) => s.id)).toEqual([newer.id]);

      // Publiée après le chargement de la page 1 : n'apparaît pas dans la suite
      await publish(author, `Stable ${marker} n°3`);

      const page2 = await list({ title: marker, limit: 1, cursor: page1.json.meta.nextCursor! });
      expect(page2.json.data.map((s) => s.id)).toEqual([older.id]);
      expect(page2.json.meta.nextCursor).toBeNull();
    });
  });
});
