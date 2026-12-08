import { migrate } from "drizzle-orm/libsql/migrator";
import { client, db } from "./index";

async function runMigrations() {
  console.log("Applying Drizzle migrations from ./drizzle...");
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("Migrations applied successfully.");
}

runMigrations()
  .catch((error) => {
    console.error("Failed to apply migrations:", error);
    process.exitCode = 1;
  })
  .finally(() => {
    client.close();
  });
