"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { USER_ROLES, type UserRoleType } from "@/lib/db/schema/users";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getHomePathForRole,
  isSafeRelativeRedirect,
} from "./role-routes";
import { getCurrentAuthContext } from "./session";
import {
  provisionRoleForUser,
  switchRoleForUser,
  syncSupabaseUserToDb,
} from "./sync";

export interface AuthActionState {
  error?: string;
  successMessage?: string;
}

const ONBOARDABLE_ROLES = new Set(["passenger", "driver", "station_manager"]);

async function getOrigin(): Promise<string> {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") ?? "http";
  if (host) return `${proto}://${host}`;
  return "http://localhost:5000";
}

export async function signInWithEmailAction(
  _prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const nextPath = String(formData.get("next") ?? "").trim();

  if (!email || !password) {
    return { error: "Please enter both your email and password." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return {
      error: error?.message ?? "Invalid email or password. Please try again.",
    };
  }

  const ctx = await syncSupabaseUserToDb(data.user);

  if (ctx.roles.length === 0 || !ctx.activeRole) {
    redirect("/onboarding");
  }

  if (isSafeRelativeRedirect(nextPath)) {
    redirect(nextPath);
  }

  redirect(getHomePathForRole(ctx.activeRole));
}

export async function signUpWithEmailAction(
  _prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const roleRaw = String(formData.get("role") ?? "passenger").trim();
  const stationName = String(formData.get("stationName") ?? "").trim();
  const stationCity = String(formData.get("stationCity") ?? "").trim();
  const stationAddress = String(formData.get("stationAddress") ?? "").trim();
  const paymentPin = String(formData.get("paymentPin") ?? "").trim();

  if (!fullName) {
    return { error: "Please enter your full name." };
  }
  if (!email) {
    return { error: "Please enter a valid email address." };
  }
  if (password.length < 8) {
    return { error: "Password must be at least 8 characters long." };
  }
  if (!ONBOARDABLE_ROLES.has(roleRaw)) {
    return { error: "Please choose a valid account role." };
  }
  if (roleRaw === "station_manager" && !stationName) {
    return { error: "Please enter your filling station name." };
  }
  const { hashPaymentPin, isValidPaymentPin } = await import("./security");
  if (!isValidPaymentPin(paymentPin)) {
    return { error: "Please enter a 6-digit Payment PIN." };
  }
  const paymentPinHash = hashPaymentPin(paymentPin);

  const role = roleRaw as "passenger" | "driver" | "station_manager";
  const origin = await getOrigin();
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      data: {
        full_name: fullName,
        phone: phone || undefined,
        initial_role: role,
        station_name: stationName || undefined,
        station_city: stationCity || undefined,
        payment_pin_hash: paymentPinHash,
      },
    },
  });

  if (error) {
    return { error: error.message };
  }

  if (!data.user) {
    return { error: "Unable to create your account right now." };
  }

  if (data.session) {
    const ctx = await syncSupabaseUserToDb(data.user);
    const { db } = await import("@/lib/db");
    const { users } = await import("@/lib/db/schema");
    const { eq } = await import("drizzle-orm");
    await db
      .update(users)
      .set({ paymentPinHash, updatedAt: new Date() })
      .where(eq(users.id, ctx.user.id));
    await provisionRoleForUser({
      userId: ctx.user.id,
      role,
      stationName,
      stationCity,
      stationAddress,
    });
    redirect(
      `/onboarding/passkey?next=${encodeURIComponent(getHomePathForRole(role))}`
    );
  }

  return {
    successMessage:
      "Check your email inbox to confirm your FareFlow account, then sign in.",
  };
}

export async function completeOnboardingAction(
  _prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  const roleRaw = String(formData.get("role") ?? "passenger").trim();
  const alsoPassenger = formData.get("alsoPassenger") === "on";
  const stationName = String(formData.get("stationName") ?? "").trim();
  const stationCity = String(formData.get("stationCity") ?? "").trim();
  const stationAddress = String(formData.get("stationAddress") ?? "").trim();
  const paymentPin = String(formData.get("paymentPin") ?? "").trim();

  if (!ONBOARDABLE_ROLES.has(roleRaw)) {
    return { error: "Please select a valid role to continue." };
  }
  if (roleRaw === "station_manager" && !stationName) {
    return { error: "Please enter your filling station name." };
  }
  const { hashPaymentPin, isValidPaymentPin } = await import("./security");
  if (!isValidPaymentPin(paymentPin)) {
    return { error: "Please enter a 6-digit Payment PIN." };
  }
  const paymentPinHash = hashPaymentPin(paymentPin);

  const { db } = await import("@/lib/db");
  const { users } = await import("@/lib/db/schema");
  const { eq } = await import("drizzle-orm");
  await db
    .update(users)
    .set({ paymentPinHash, updatedAt: new Date() })
    .where(eq(users.id, ctx.user.id));

  const role = roleRaw as "passenger" | "driver" | "station_manager";

  if (alsoPassenger && role !== "passenger") {
    await provisionRoleForUser({
      userId: ctx.user.id,
      role: "passenger",
    });
  }

  await provisionRoleForUser({
    userId: ctx.user.id,
    role,
    stationName,
    stationCity,
    stationAddress,
  });

  redirect(
    `/onboarding/passkey?next=${encodeURIComponent(getHomePathForRole(role))}`
  );
}

export async function switchActiveRoleAction(formData: FormData): Promise<void> {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  const targetRoleRaw = String(formData.get("role") ?? "").trim();
  if (!(USER_ROLES as readonly string[]).includes(targetRoleRaw)) {
    redirect(getHomePathForRole(ctx.activeRole ?? "passenger"));
  }

  const targetRole = targetRoleRaw as UserRoleType;
  await switchRoleForUser(ctx.user.id, targetRole);
  redirect(getHomePathForRole(targetRole));
}

export async function addUserRoleAction(
  _prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  const roleRaw = String(formData.get("role") ?? "").trim();
  const stationName = String(formData.get("stationName") ?? "").trim();
  const stationCity = String(formData.get("stationCity") ?? "").trim();
  const stationAddress = String(formData.get("stationAddress") ?? "").trim();
  const paymentPin = String(formData.get("paymentPin") ?? "").trim();

  if (!ONBOARDABLE_ROLES.has(roleRaw)) {
    return { error: "Please choose a valid role to add." };
  }
  if (roleRaw === "station_manager" && !stationName) {
    return { error: "Please enter your filling station name." };
  }
  const { hashPaymentPin, isValidPaymentPin } = await import("./security");
  if (!isValidPaymentPin(paymentPin)) {
    return { error: "Please enter a 6-digit Payment PIN." };
  }
  const paymentPinHash = hashPaymentPin(paymentPin);

  const role = roleRaw as "passenger" | "driver" | "station_manager";
  await provisionRoleForUser({
    userId: ctx.user.id,
    role,
    stationName,
    stationCity,
  });

  redirect(getHomePathForRole(role));
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function updateProfileNameAction(
  _prevState: AuthActionState | undefined,
  formData: FormData
): Promise<AuthActionState> {
  const ctx = await getCurrentAuthContext();
  if (!ctx) return { error: "You must be signed in." };

  const fullName = String(formData.get("fullName") ?? "").trim();
  if (fullName.length < 2) {
    return { error: "Full name must be at least 2 characters." };
  }

  const { db } = await import("@/lib/db");
  const { users } = await import("@/lib/db/schema");
  const { eq } = await import("drizzle-orm");

  await db
    .update(users)
    .set({ fullName, updatedAt: new Date() })
    .where(eq(users.id, ctx.user.id));

  revalidatePath("/passenger/account");
  return { successMessage: "Name updated." };
}

export async function updatePasswordAction(
  _prevState: AuthActionState | undefined,
  formData: FormData
): Promise<AuthActionState> {
  const ctx = await getCurrentAuthContext();
  if (!ctx) return { error: "You must be signed in." };

  const password = String(formData.get("password") ?? "");
  if (password.length < 6) {
    return { error: "Password must be at least 6 characters." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: error.message };
  }

  return { successMessage: "Password updated." };
}

export async function setPaymentPinAction(
  _prevState: AuthActionState | undefined,
  formData: FormData
): Promise<AuthActionState> {
  const ctx = await getCurrentAuthContext();
  if (!ctx) return { error: "You must be signed in." };

  const pin = String(formData.get("pin") ?? "").trim();
  const { hashPaymentPin, isValidPaymentPin } = await import("./security");
  if (!isValidPaymentPin(pin)) {
    return { error: "Payment PIN must be exactly 6 digits." };
  }

  const { db } = await import("@/lib/db");
  const { users } = await import("@/lib/db/schema");
  const { eq } = await import("drizzle-orm");

  await db
    .update(users)
    .set({ paymentPinHash: hashPaymentPin(pin), updatedAt: new Date() })
    .where(eq(users.id, ctx.user.id));

  revalidatePath("/passenger/account");
  return { successMessage: "6-digit Payment PIN saved." };
}

export async function deletePasskeyAction(passkeyId: string) {
  const ctx = await getCurrentAuthContext();
  if (!ctx) return;

  const { db } = await import("@/lib/db");
  const { userPasskeys } = await import("@/lib/db/schema");
  const { and, eq } = await import("drizzle-orm");

  await db
    .delete(userPasskeys)
    .where(
      and(
        eq(userPasskeys.id, passkeyId),
        eq(userPasskeys.userId, ctx.user.id)
      )
    );

  revalidatePath("/passenger/account");
}

export async function deleteAccountAction() {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  const { db } = await import("@/lib/db");
  const {
    driverProfiles,
    fuelTransactions,
    refunds,
    sessions,
    stations,
    transactions,
    userPasskeys,
    userRoles,
    users,
    vehicles,
  } = await import("@/lib/db/schema");
  const { eq, or } = await import("drizzle-orm");
  const { cookies } = await import("next/headers");
  const userId = ctx.user.id;

  await db
    .delete(refunds)
    .where(
      or(
        eq(refunds.initiatedByUserId, userId),
        eq(refunds.approvedByUserId, userId)
      )
    );
  await db
    .delete(fuelTransactions)
    .where(
      or(
        eq(fuelTransactions.driverUserId, userId),
        eq(fuelTransactions.attendantUserId, userId)
      )
    );
  await db
    .delete(transactions)
    .where(
      or(
        eq(transactions.payerUserId, userId),
        eq(transactions.recipientUserId, userId)
      )
    );
  await db.delete(vehicles).where(eq(vehicles.driverUserId, userId));
  await db.delete(stations).where(eq(stations.ownerUserId, userId));
  await db.delete(driverProfiles).where(eq(driverProfiles.userId, userId));
  await db.delete(sessions).where(eq(sessions.userId, userId));
  await db.delete(userPasskeys).where(eq(userPasskeys.userId, userId));
  await db.delete(userRoles).where(eq(userRoles.userId, userId));
  await db.delete(users).where(eq(users.id, userId));

  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();

  const cookieStore = await cookies();
  cookieStore.delete("ff_session_id");
  cookieStore.delete("ff_active_role");
  cookieStore.delete("ff_payment_passkey_ok");

  redirect("/");
}
