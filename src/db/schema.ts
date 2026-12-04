import { index, integer, json, pgEnum, pgTable, serial, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

export const ProfileRoles = { user: 'user', mod: 'mod', admin: 'admin' } as const;
export const profileRolesEnum = pgEnum("profile_roles", ProfileRoles)

export const StoryStatus = { draft: 'draft', published: 'published', archived: 'archived' } as const;
export const storyStatusEnum = pgEnum("story_status", StoryStatus);

export const StoryCategories = {
  romance: 'romance',
  horror: 'horror',
  adventure: 'adventure',
  sci_fi: 'sci_fi',
  historical: 'historical',
  detective: 'detective',
  fantasy: 'fantasy'
} as const;
export const categoriesEnum = pgEnum("categories", StoryCategories);

/** Adresse dont le code est déjà accepté pour un changement d'email en cours (garde anti double validation). */
export const EmailChangeSides = { current: 'current', new: 'new' } as const;
export const emailChangeSideEnum = pgEnum("email_change_side", EmailChangeSides);

export const profiles = pgTable("profiles", {
  id: uuid().primaryKey(),
  username: varchar({ length: 255 }).notNull().unique(),
  bio: varchar({ length: 255 }),
  role: profileRolesEnum().notNull().default(ProfileRoles.user),
  emailChangeConfirmed: emailChangeSideEnum('email_change_confirmed'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date())
});

export type Profile = typeof profiles.$inferSelect;
export type NewProfile = typeof profiles.$inferInsert;

export const stories = pgTable("stories", {
  id: serial().primaryKey(),
  profileId: uuid('profile_id').references(() => profiles.id, { onDelete: 'set null' } ),
  title: varchar({ length: 255 }).notNull(),
  slug: varchar({ length: 255 }).notNull().unique(),
  blurb: text(), // Résumé (quatrière de couverture)
  category: categoriesEnum(),
  graph: json().notNull(),
  status: storyStatusEnum().notNull().default(StoryStatus.draft),
  coverUrl: text('cover_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date())
});

export type Story = typeof stories.$inferSelect;
export type NewStory = typeof stories.$inferInsert;

export const bookmarks = pgTable("bookmarks", {
    id: serial().primaryKey(),
    profileId: uuid('profile_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
    storyId: integer('story_id').notNull().references(() => stories.id, { onDelete: 'cascade' }),
    /** Page ou fin affichée (jamais un Début ni un aiguillage) */
    nodeId: text('node_id').notNull(),
    /** Valeurs des variables par id */
    variables: json(),
    /** Choix uniques (`once`) déjà pris : ids d'arêtes */
    taken: text().array().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date())
  },
  (t) => [uniqueIndex().on(t.profileId, t.storyId)]
);

export type Bookmark = typeof bookmarks.$inferSelect;
export type NewBookmark = typeof bookmarks.$inferInsert;

/** Médiathèque d'une histoire (ADR 0039) : images et sons envoyés dans Supabase Storage (espace `story-media`). */
export const MediaKinds = { image: 'image', sound: 'sound' } as const;
export const mediaKindEnum = pgEnum("media_kind", MediaKinds);

export const storyMedia = pgTable("story_media", {
    id: uuid().primaryKey().defaultRandom(),
    storyId: integer('story_id').notNull().references(() => stories.id, { onDelete: 'cascade' }),
    kind: mediaKindEnum().notNull(),
    /** Nom du fichier chez l'auteur (affiché dans le studio) */
    name: varchar({ length: 255 }).notNull(),
    mime: varchar({ length: 50 }).notNull(),
    /** Octets : taille annoncée tant que l'envoi n'est pas validé, puis taille réelle */
    size: integer().notNull(),
    /** Chemin dans l'espace `story-media` : `{storyId}/{uuid aléatoire}` (lien secret, ADR 0039) */
    path: text().notNull().unique(),
    /** null = envoi en cours (réservation comptée dans le quota, effacée au bout d'une heure) */
    readyAt: timestamp('ready_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index().on(t.storyId)]
);

export type StoryMedia = typeof storyMedia.$inferSelect;
