import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

/**
 * Client Postgres unique. En dev, chaque rechargement à chaud réévalue ce module : sans cache global, chaque
 * passage ouvrait un nouveau pool et gardait ses connexions, jusqu'à épuiser Postgres (erreur n°42). Le pool est
 * donc gardé sur `globalThis`, et les connexions inactives se ferment d'elles-mêmes (`idle_timeout`, secondes).
 */
const globalForDb = globalThis as typeof globalThis & { talewayPg?: ReturnType<typeof postgres> }

const client = globalForDb.talewayPg ?? postgres(process.env.DATABASE_URL!, { idle_timeout: 20 })
if (process.env.NODE_ENV !== "production") globalForDb.talewayPg = client

export const db = drizzle({ client });
