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

/**
 * Détache une histoire de son auteur (profile_id → NULL) : simule une histoire « orpheline »
 * héritée d'avant le 2026-12-02 (l'API ne produit plus cet état : supprimer son compte
 * supprime ses histoires), pour tester l'affichage d'une histoire sans auteur.
 */
export async function detachStory(storyId: number): Promise<void> {
  await sql`update stories set profile_id = null where id = ${storyId}`;
}

export async function closeSql() {
  await sql.end();
}