import { createClient } from "@libsql/client";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "bun:test";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import {
  provisionRoleForUser,
  switchRoleForUser,
  syncSupabaseUserToDb,
} from "@/features/authentication/sync";
import * as schema from "@/lib/db/schema";
import { users } from "@/lib/db/schema";

async function createTestDb() {
  const client = createClient({ url: ":memory:" });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return { db, client };
}

function makeSupabaseUser(
  overrides: Partial<SupabaseUser> & { id: string }
): SupabaseUser {
  return {
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: new Date().toISOString(),
    email: undefined,
    ...overrides,
  } as SupabaseUser;
}

describe("Supabase multi-role authentication sync", () => {
  let testDb: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    testDb = await createTestDb();
  });

  it("syncs a Google OAuth user without phone or passwordHash for onboarding", async () => {
    const googleUser = makeSupabaseUser({
      id: "supa-google-001",
      email: "ada.obi@gmail.com",
      user_metadata: {
        full_name: "Ada Obi",
        avatar_url: "https://example.com/ada.png",
      },
    });

    const ctx = await syncSupabaseUserToDb(googleUser, testDb.db);

    expect(ctx.user.supabaseId).toBe("supa-google-001");
    expect(ctx.user.fullName).toBe("Ada Obi");
    expect(ctx.user.phone).toBeNull();
    expect(ctx.user.passwordHash).toBeNull();
    expect(ctx.user.avatarUrl).toBe("https://example.com/ada.png");
    expect(ctx.roles.length).toBe(0);
    expect(ctx.activeRole).toBeNull();
  });

  it("provisions multiple roles (driver + passenger) and enforces role switching", async () => {
    const supaUser = makeSupabaseUser({
      id: "supa-driver-001",
      email: "emeka@fareflow.ng",
      user_metadata: {
        full_name: "Emeka Okafor",
      },
    });

    await syncSupabaseUserToDb(supaUser, testDb.db);
    await provisionRoleForUser(
      { userId: "supa-driver-001", role: "driver" },
      testDb.db
    );
    await provisionRoleForUser(
      { userId: "supa-driver-001", role: "passenger" },
      testDb.db
    );

    const ctx1 = await syncSupabaseUserToDb(supaUser, testDb.db);
    expect(ctx1.roles.length).toBe(2);
    expect(ctx1.activeRole).toBe("passenger");
    expect(ctx1.driverProfile).not.toBeNull();

    await switchRoleForUser("supa-driver-001", "driver", testDb.db);
    const ctx2 = await syncSupabaseUserToDb(supaUser, testDb.db);
    expect(ctx2.activeRole).toBe("driver");

    let threw = false;
    try {
      await switchRoleForUser("supa-driver-001", "station_manager", testDb.db);
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });

  it("links an existing local user record by email without creating duplicates", async () => {
    const now = new Date();
    await testDb.db.insert(users).values({
      id: "existing-user-1",
      fullName: "Chidi Nwosu",
      phone: "+2348011112222",
      email: "chidi@fareflow.ng",
      passwordHash: null,
      createdAt: now,
      updatedAt: now,
    });

    const supaUser = makeSupabaseUser({
      id: "supa-chidi-999",
      email: "CHIDI@fareflow.ng",
      user_metadata: {
        full_name: "Chidi Nwosu",
      },
    });

    const ctx = await syncSupabaseUserToDb(supaUser, testDb.db);
    const allUsers = await testDb.db.query.users.findMany();

    expect(allUsers.length).toBe(1);
    expect(ctx.user.id).toBe("existing-user-1");
    expect(ctx.user.supabaseId).toBe("supa-chidi-999");
  });

  it("provisions station_manager with a scoped station record", async () => {
    const supaUser = makeSupabaseUser({
      id: "supa-manager-001",
      email: "amina@station.ng",
      user_metadata: {
        full_name: "Amina Bello",
        initial_role: "station_manager",
        station_name: "New Haven Energy Hub",
        station_city: "Enugu",
      },
    });

    const ctx = await syncSupabaseUserToDb(supaUser, testDb.db);

    expect(ctx.activeRole).toBe("station_manager");
    expect(ctx.roles.length).toBe(1);
    expect(ctx.activeStation).not.toBeNull();
    expect(ctx.activeStation?.name).toBe("New Haven Energy Hub");
    expect(ctx.activeStation?.city).toBe("Enugu");
    expect(ctx.activeStation?.ownerUserId).toBe("supa-manager-001");
  });
});
