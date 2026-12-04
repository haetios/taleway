/** Accès SQL direct pour les fixtures de test (bypass API).
 * Utilisé quand l'endpoint de création n'existe pas encore (TDD) ou pour
 * préparer des états que l'API n'expose pas.
 */
import 'dotenv/config';
import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL!);

export async function insertBookmark(profileId: string, storyId: number, nodeId: string) {
  const [row] = await sql`
    insert into bookmarks (profile_id, story_id, node_id)
    values (${profileId}, ${storyId}, ${nodeId})
    on conflict (profile_id, story_id) do update set node_id = ${nodeId}
    returning *
  `;
  return row as { id: number; profile_id: string; story_id: number; node_id: string };
}

/** L'id GoTrue d'un user par son email (pour les tests sans fiche profil). */
export async function getUserIdByEmail(email: string): Promise<string> {
  const [row] = await sql`select id from auth.users where email = ${email}`;
  return row.id as string;
}

/** Ids, parmi `storyIds`, des histoires encore présentes en base (quel que soit leur statut). */
export async function existingStoryIds(storyIds: number[]): Promise<number[]> {
  const rows = await sql`select id from stories where id in ${sql(storyIds)}`;
  return rows.map((r) => r.id as number);
}

/** Nombre de marque-pages posés sur ces histoires (tous lecteurs confondus). */
export async function countBookmarksOnStories(storyIds: number[]): Promise<number> {
  const [row] = await sql`select count(*)::int as n from bookmarks where story_id in ${sql(storyIds)}`;
  return row.n as number;
}

/** Nombre de marque-pages d'un lecteur (toutes histoires confondues). */
export async function countBookmarksOfProfile(profileId: string): Promise<number> {
  const [row] = await sql`select count(*)::int as n from bookmarks where profile_id = ${profileId}`;
  return row.n as number;
}

/** Fixe la date de dernière lecture (`updated_at`) d'un marque-page : « Lu le … » et tri déterministes. */
export async function setBookmarkUpdatedAt(profileId: string, storyId: number, isoDate: string): Promise<void> {
  await sql`update bookmarks set updated_at = ${isoDate}::timestamptz where profile_id = ${profileId} and story_id = ${storyId}`;
}

/**
 * Détache une histoire de son auteur (profile_id → NULL) : simule une histoire « orpheline »
 * héritée d'avant le 2026-12-02 (l'API ne produit plus cet état : supprimer son compte
 * supprime ses histoires), pour tester l'affichage d'une histoire sans auteur.
 */
export async function detachStory(storyId: number): Promise<void> {
  await sql`update stories set profile_id = null where id = ${storyId}`;
}

/** Id du profil par pseudo (les fixtures E2E connaissent le pseudo, pas l'uuid GoTrue). */
export async function getProfileIdByUsername(username: string): Promise<string> {
  const [row] = await sql`select id from profiles where username = ${username}`;
  return row.id as string;
}

/** Fixe la date d'inscription d'un profil (affichage « Membre depuis {mois année} » déterministe). */
export async function setProfileCreatedAt(profileId: string, isoDate: string): Promise<void> {
  await sql`update profiles set created_at = ${isoDate}::timestamptz where id = ${profileId}`;
}

/**
 * Insère directement en base `count` histoires d'UN auteur (bypass API : le quota de création est de
 * 10/h/utilisateur, trop bas pour tester une pagination de plus de 24 histoires d'un même auteur).
 * Titres `${prefix} n°01…n°NN` ; dates croissantes → la n°NN est la plus récente (affichée en premier).
 * Retourne les slugs dans l'ordre de création (index 0 = n°01).
 */
export async function insertStories(
  profileId: string,
  prefix: string,
  count: number,
  status: 'draft' | 'published' = 'published',
): Promise<string[]> {
  const slugs: string[] = [];
  for (let i = 1; i <= count; i++) {
    const n = String(i).padStart(2, '0');
    const slug = `${prefix.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-n${n}-${Math.random().toString(36).slice(2, 8)}`;
    // created_at/updated_at décalés d'une seconde par histoire : ordre d'affichage indépendant de l'id
    const ageMs = (count - i + 1) * 1000;
    await sql`
      insert into stories (profile_id, title, slug, graph, status, created_at, updated_at)
      values (${profileId}, ${`${prefix} n°${n}`}, ${slug}, '{}'::json, ${status},
              now() - ${ageMs} * interval '1 millisecond',
              now() - ${ageMs} * interval '1 millisecond')
    `;
    slugs.push(slug);
  }
  return slugs;
}

/**
 * Insère un brouillon « hérité » dont le graphe est l'ancien `{}` (avant le moteur de graphe) et renvoie son slug.
 * Slug généré avec l'alphabet du contrat (`[2-9a-hjkmnp-z]{6}` en suffixe) : il passe la validation des routes.
 */
export async function insertLegacyDraft(profileId: string, title: string): Promise<string> {
  const alphabet = '23456789abcdefghjkmnpqrstuvwxyz';
  const suffix = Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
  const slug = `heritee-${suffix}`;
  await sql`
    insert into stories (profile_id, title, slug, graph, status)
    values (${profileId}, ${title}, ${slug}, '{}'::json, 'draft')
  `;
  return slug;
}

/**
 * Remplace le graphe stocké d'une histoire par SQL, SANS validation de l'API : prépare des états que
 * `PUT /api/story/{slug}` refuse (ex. un bloc image / son qui cite un média disparu).
 */
export async function setStoryGraph(slug: string, graph: unknown): Promise<void> {
  await sql`update stories set graph = ${sql.json(graph as never)} where slug = ${slug}`;
}

export async function closeSql() {
  await sql.end();
}