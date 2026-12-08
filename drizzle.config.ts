import { defineConfig } from "drizzle-kit";

const url = process.env.DATABASE_URL ?? "file:./local.db";
const isTurso = url.startsWith("libsql://") || url.startsWith("https://");

export default isTurso
  ? defineConfig({
      schema: "./src/lib/db/schema/index.ts",
      out: "./drizzle",
      dialect: "turso",
      dbCredentials: {
        url,
        authToken: process.env.DATABASE_AUTH_TOKEN,
      },
    })
  : defineConfig({
      schema: "./src/lib/db/schema/index.ts",
      out: "./drizzle",
      dialect: "sqlite",
      dbCredentials: { url },
    });
