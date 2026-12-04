import { describe, expect, it, beforeAll } from "vitest";
import { createTestUser, post, type TestUser } from "../helpers/auth";
import { request } from "../helpers/http";
import { insertBookmark } from "../helpers/db";
import { readStory } from "../helpers/read";
import { publishableGraph } from "../helpers/story-graph";

/** Récupère le profileId d'un user via une story qu'il possède (PUT renvoie la row). */
async function getProfileId(user: TestUser): Promise<string> {
  const { json } = await post("/api/story", { title: `Id ${user.username} ${Date.now()}` }, user.cookie);
  const slug = json.data.slug as string;
  const { json: storyJson } = await request(`/api/story/${slug}`, "PUT", { blurb: "x" }, user.cookie);
  return storyJson.data.profileId as string;
}

/** Crée une story publiée et retourne { slug, storyId, profileId } (du créateur). */
async function createPublishedStory(cookie: string, title: string) {
  const { json } = await post("/api/story", { title }, cookie);
  const slug = json.data.slug as string;
  const { res, json: storyJson } = await request(`/api/story/${slug}`, "PUT", { graph: publishableGraph(), status: "published" }, cookie);
  expect(res.status).toBe(200);
  return {
    slug,
    storyId: storyJson.data.id as number,
    profileId: storyJson.data.profileId as string,
  };
}

// closeSql inutile : vitest termine le process (la connexion SQL meurt avec).
// (Un afterAll ici fermerait le singleton pendant que l'autre describe l'utilise.)

describe("POST /api/bookmark — supprimé (le serveur écrit le marque-page à la lecture : POST /api/read/{slug})", () => {
  // Décision PO 2026-12-04 : un client ne peut plus poser un marque-page arbitraire (sauter à une page, falsifier ses variables).
  it("405 — avec session et un corps qui était valide : aucun marque-page n'est créé", async () => {
    const reader = await createTestUser("bmpost");
    const author = await createTestUser("bmpostauthor");
    const { slug } = await createPublishedStory(author.cookie, `Plus de POST ${author.username}`);

    const { res } = await post("/api/bookmark", { slug, nodeId: "p1", variables: {} }, reader.cookie);
    expect(res.status).toBe(405);

    const { res: get } = await request(`/api/bookmark/${slug}`, "GET", undefined, reader.cookie);
    expect(get.status).toBe(404);
  });

  it("405 — sans session aussi (la méthode n'existe plus, pas d'abord un 401)", async () => {
    const { res } = await post("/api/bookmark", { slug: "quelconque-234567", nodeId: "p1", variables: {} });
    expect(res.status).toBe(405);
  });
});

describe("Marque-page écrit par la lecture (POST /api/read/{slug}) — isolation entre lecteurs", () => {
  it("le marque-page d'un lecteur n'apparaît pas chez un autre, et sa mise à jour non plus", async () => {
    const author = await createTestUser("bmisoauthor");
    const reader = await createTestUser("bmiso");
    const otherReader = await createTestUser("bmisoother");
    const { slug } = await createPublishedStory(author.cookie, `Iso bookmark ${author.username}`);

    await readStory(slug, {}, { cookie: reader.cookie });

    // reader a un bookmark, otherReader non
    const { res: getOwn } = await request(`/api/bookmark/${slug}`, "GET", undefined, reader.cookie);
    expect(getOwn.status).toBe(200);
    const { res: getOther } = await request(`/api/bookmark/${slug}`, "GET", undefined, otherReader.cookie);
    expect(getOther.status).toBe(404);

    // La mise à jour par reader (choix → fin) ne touche pas otherReader (le sien reste absent)
    const { res: choose } = await readStory(slug, { choice: "c1" }, { cookie: reader.cookie });
    expect(choose.status).toBe(200);
    const { res: getOtherAfter } = await request(`/api/bookmark/${slug}`, "GET", undefined, otherReader.cookie);
    expect(getOtherAfter.status).toBe(404);
  });
});

describe("GET /api/bookmark/[slug]", () => {
  let user: TestUser;
  let author: TestUser;
  let slug: string;
  let storyId: number;
  const NODE_ID = "node-42";

  beforeAll(async () => {
    user = await createTestUser("bmreader");
    author = await createTestUser("bmauthor");
    const s = await createPublishedStory(author.cookie, `Lecture bookmark ${author.username}`);
    slug = s.slug;
    storyId = s.storyId;
    // Fixture directe (SQL) : plus de POST /bookmark.
    // Le bookmark appartient au LECTEUR (user) sur la story de l'AUTEUR.
    await insertBookmark(await getProfileId(user), storyId, NODE_ID);
  });

  it("200 — bookmark existant : node_id et storyId corrects", async () => {
    const { res, json } = await request(`/api/bookmark/${slug}`, "GET", undefined, user.cookie);
    expect(res.status).toBe(200);
    expect(json.data.nodeId).toBe(NODE_ID);
    expect(json.data.storyId).toBe(storyId);
  });

  it("404 — pas de bookmark pour cette story", async () => {
    const other = await createTestUser("bmnobookmark");
    const { res } = await request(`/api/bookmark/${slug}`, "GET", undefined, other.cookie);
    expect(res.status).toBe(404);
  });

  it("404 — story inconnue (fusionnel)", async () => {
    const { res } = await request("/api/bookmark/inexistant-x4f9k2", "GET", undefined, user.cookie);
    expect(res.status).toBe(404);
  });

  it("401 — sans session", async () => {
    const { res } = await request(`/api/bookmark/${slug}`, "GET");
    expect(res.status).toBe(401);
  });

  it("400 — slug malformé", async () => {
    const { res } = await request("/api/bookmark/INVALIDE", "GET", undefined, user.cookie);
    expect(res.status).toBe(400);
  });
});

describe("DELETE /api/bookmark/[slug]", () => {
  let user: TestUser;
  let author: TestUser;

  beforeAll(async () => {
    user = await createTestUser("bmdel");
    author = await createTestUser("bmdelauthor");
  });

  it("cycle — suppression puis re-GET 404, re-DELETE 404", async () => {
    const s = await createPublishedStory(author.cookie, `À effacer ${author.username}`);
    await insertBookmark(await getProfileId(user), s.storyId, "node-1");

    // Existe
    const { res: get1 } = await request(`/api/bookmark/${s.slug}`, "GET", undefined, user.cookie);
    expect(get1.status).toBe(200);

    // Suppression → 204
    const { res: del1 } = await request(`/api/bookmark/${s.slug}`, "DELETE", undefined, user.cookie);
    expect(del1.status).toBe(204);

    // Re-GET → 404
    const { res: get2 } = await request(`/api/bookmark/${s.slug}`, "GET", undefined, user.cookie);
    expect(get2.status).toBe(404);

    // Re-DELETE → 404 (le bookmark n'existe plus)
    const { res: del2 } = await request(`/api/bookmark/${s.slug}`, "DELETE", undefined, user.cookie);
    expect(del2.status).toBe(404);
  });

  it("401 — sans session", async () => {
    const { res } = await request("/api/bookmark/quelconque-x4f9k2", "DELETE");
    expect(res.status).toBe(401);
  });

  it("400 — slug malformé", async () => {
    const { res } = await request("/api/bookmark/INVALIDE", "DELETE", undefined, user.cookie);
    expect(res.status).toBe(400);
  });

  it("404 — story inconnue (fusionnel)", async () => {
    const { res } = await request("/api/bookmark/inexistant-x4f9k2", "DELETE", undefined, user.cookie);
    expect(res.status).toBe(404);
  });
});