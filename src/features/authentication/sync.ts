import type { User as SupabaseUser } from "@supabase/supabase-js";
import { and, eq } from "drizzle-orm";
import { db as defaultDb, type Database } from "@/lib/db";
import {
  driverProfiles,
  stations,
  userRoles,
  users,
  type UserRoleType,
} from "@/lib/db/schema";

export type UserRow = typeof users.$inferSelect;
export type StationRow = typeof stations.$inferSelect;
export type VehicleRow = typeof import("@/lib/db/schema").vehicles.$inferSelect;
export type DriverProfileRow = typeof driverProfiles.$inferSelect;

export type RoleWithStation = typeof userRoles.$inferSelect & {
  station: StationRow | null;
};

export interface AuthContext {
  user: UserRow;
  roles: RoleWithStation[];
  activeRole: UserRoleType | null;
  activeStation: StationRow | null;
  driverProfile: DriverProfileRow | null;
  vehicles: VehicleRow[];
}

export interface ProvisionRoleInput {
  userId: string;
  role: "passenger" | "driver" | "station_manager";
  stationName?: string;
  stationCity?: string;
  stationAddress?: string;
  licenseNumber?: string;
}

const VALID_INITIAL_ROLES = new Set([
  "passenger",
  "driver",
  "station_manager",
]);

function deriveFullName(supabaseUser: SupabaseUser): string {
  const meta = supabaseUser.user_metadata ?? {};
  const candidate =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    (supabaseUser.email ? supabaseUser.email.split("@")[0] : "");
  return candidate || "FareFlow User";
}

function deriveAvatarUrl(supabaseUser: SupabaseUser): string | null {
  const meta = supabaseUser.user_metadata ?? {};
  if (typeof meta.avatar_url === "string" && meta.avatar_url.trim()) {
    return meta.avatar_url.trim();
  }
  if (typeof meta.picture === "string" && meta.picture.trim()) {
    return meta.picture.trim();
  }
  return null;
}

export async function provisionRoleForUser(
  input: ProvisionRoleInput,
  db: Database = defaultDb
): Promise<void> {
  const existingRole = await db.query.userRoles.findFirst({
    where: and(
      eq(userRoles.userId, input.userId),
      eq(userRoles.role, input.role)
    ),
  });

  const now = new Date();

  if (!existingRole) {
    if (input.role === "passenger") {
      await db.insert(userRoles).values({
        userId: input.userId,
        role: "passenger",
        createdAt: now,
      });
    } else if (input.role === "driver") {
      await db.insert(userRoles).values({
        userId: input.userId,
        role: "driver",
        createdAt: now,
      });
      await db
        .insert(driverProfiles)
        .values({
          userId: input.userId,
          licenseNumber: input.licenseNumber?.trim() || null,
          isVerified: false,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing();
    } else if (input.role === "station_manager") {
      const stationName =
        input.stationName?.trim() || "FareFlow Partner Station";
      const stationCity = input.stationCity?.trim() || "Enugu";
      const stationAddress = input.stationAddress?.trim() || stationCity;

      const [station] = await db
        .insert(stations)
        .values({
          name: stationName,
          address: stationAddress,
          city: stationCity,
          ownerUserId: input.userId,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      await db.insert(userRoles).values({
        userId: input.userId,
        role: "station_manager",
        stationId: station.id,
        createdAt: now,
      });
    }
  }

  await db
    .update(users)
    .set({
      activeRole: input.role,
      updatedAt: now,
    })
    .where(eq(users.id, input.userId));
}

export async function switchRoleForUser(
  userId: string,
  targetRole: UserRoleType,
  db: Database = defaultDb
): Promise<void> {
  const heldRole = await db.query.userRoles.findFirst({
    where: and(eq(userRoles.userId, userId), eq(userRoles.role, targetRole)),
  });

  if (!heldRole) {
    throw new Error(`User does not hold role "${targetRole}".`);
  }

  await db
    .update(users)
    .set({
      activeRole: targetRole,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

export async function syncSupabaseUserToDb(
  supabaseUser: SupabaseUser,
  db: Database = defaultDb
): Promise<AuthContext> {
  const normalizedEmail = supabaseUser.email?.trim().toLowerCase() || null;
  const fullName = deriveFullName(supabaseUser);
  const avatarUrl = deriveAvatarUrl(supabaseUser);
  const metaPhone =
    typeof supabaseUser.user_metadata?.phone === "string" &&
    supabaseUser.user_metadata.phone.trim()
      ? supabaseUser.user_metadata.phone.trim()
      : null;
  const metaPaymentPinHash =
    typeof supabaseUser.user_metadata?.payment_pin_hash === "string" &&
    supabaseUser.user_metadata.payment_pin_hash.includes(":")
      ? supabaseUser.user_metadata.payment_pin_hash
      : null;
  const now = new Date();

  let dbUser = await db.query.users.findFirst({
    where: eq(users.supabaseId, supabaseUser.id),
  });

  if (!dbUser && normalizedEmail) {
    const matchedByEmail = await db.query.users.findFirst({
      where: eq(users.email, normalizedEmail),
    });

    if (matchedByEmail) {
      const [updated] = await db
        .update(users)
        .set({
          supabaseId: supabaseUser.id,
          avatarUrl: avatarUrl ?? matchedByEmail.avatarUrl,
          updatedAt: now,
        })
        .where(eq(users.id, matchedByEmail.id))
        .returning();
      dbUser = updated;
    }
  }

  if (!dbUser) {
    const matchedById = await db.query.users.findFirst({
      where: eq(users.id, supabaseUser.id),
    });

    if (matchedById) {
      const [updated] = await db
        .update(users)
        .set({
          supabaseId: supabaseUser.id,
          fullName,
          email: normalizedEmail,
          avatarUrl: avatarUrl ?? matchedById.avatarUrl,
          paymentPinHash: metaPaymentPinHash ?? matchedById.paymentPinHash,
          updatedAt: now,
        })
        .where(eq(users.id, matchedById.id))
        .returning();
      dbUser = updated;
    }
  }

  if (!dbUser) {
    let safePhone = metaPhone;
    if (safePhone) {
      const phoneTaken = await db.query.users.findFirst({
        where: eq(users.phone, safePhone),
      });
      if (phoneTaken) safePhone = null;
    }

    const [inserted] = await db
      .insert(users)
      .values({
        id: supabaseUser.id,
        supabaseId: supabaseUser.id,
        fullName,
        phone: safePhone,
        email: normalizedEmail,
        passwordHash: null,
        paymentPinHash: metaPaymentPinHash,
        avatarUrl,
        activeRole: null,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    dbUser = inserted;
  }

  let hydrated = await db.query.users.findFirst({
    where: eq(users.id, dbUser.id),
    with: {
      roles: {
        with: {
          station: true,
        },
      },
      driverProfile: true,
      vehicles: true,
    },
  });

  if (!hydrated) {
    throw new Error("Failed to load synchronized user record.");
  }

  // Auto-provision role saved in metadata during email confirmation sign-up
  if (hydrated.roles.length === 0) {
    const metaRole = supabaseUser.user_metadata?.initial_role;
    if (typeof metaRole === "string" && VALID_INITIAL_ROLES.has(metaRole)) {
      const stationName =
        typeof supabaseUser.user_metadata?.station_name === "string"
          ? supabaseUser.user_metadata.station_name
          : undefined;
      const stationCity =
        typeof supabaseUser.user_metadata?.station_city === "string"
          ? supabaseUser.user_metadata.station_city
          : undefined;

      await provisionRoleForUser(
        {
          userId: hydrated.id,
          role: metaRole as "passenger" | "driver" | "station_manager",
          stationName,
          stationCity,
        },
        db
      );

      hydrated = await db.query.users.findFirst({
        where: eq(users.id, dbUser.id),
        with: {
          roles: {
            with: {
              station: true,
            },
          },
          driverProfile: true,
          vehicles: true,
        },
      });
    }
  }

  if (!hydrated) {
    throw new Error("Failed to reload synchronized user record.");
  }

  const heldRoleTypes = hydrated.roles.map((r) => r.role);
  let activeRole: UserRoleType | null = null;

  if (hydrated.activeRole && heldRoleTypes.includes(hydrated.activeRole)) {
    activeRole = hydrated.activeRole;
  } else if (heldRoleTypes.length > 0) {
    activeRole = heldRoleTypes[0];
    await db
      .update(users)
      .set({ activeRole, updatedAt: new Date() })
      .where(eq(users.id, hydrated.id));
  }

  const activeStation =
    hydrated.roles.find((r) => r.role === activeRole && r.station)?.station ??
    hydrated.roles.find((r) => r.station)?.station ??
    null;

  return {
    user: hydrated,
    roles: hydrated.roles,
    activeRole,
    activeStation,
    driverProfile: hydrated.driverProfile ?? null,
    vehicles: hydrated.vehicles ?? [],
  };
}
