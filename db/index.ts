import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

export function getD1() {
  const database = env.DB;

  if (!database) {
    throw new Error(
      "Cloudflare D1 binding `DB` is unavailable. Add a D1 database with the binding name `DB` in wrangler.jsonc."
    );
  }

  return database;
}

export function getDb() {
  return drizzle(getD1(), { schema });
}
