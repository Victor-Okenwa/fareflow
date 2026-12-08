import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  libsqlClient: Client | undefined;
};

function createLibsqlClient(): Client {
  const url = process.env.DATABASE_URL ?? "file:./local.db";
  const authToken = process.env.DATABASE_AUTH_TOKEN || undefined;

  return createClient({
    url,
    authToken,
  });
}

export const client = globalForDb.libsqlClient ?? createLibsqlClient();

if (process.env.NODE_ENV !== "production") {
  globalForDb.libsqlClient = client;
}

export const db = drizzle(client, { schema });
export type Database = typeof db;

export * from "./schema";
