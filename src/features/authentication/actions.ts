"use server";

import { headers } from "next/headers";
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
    await provisionRoleForUser({
      userId: ctx.user.id,
      role,
      stationName,
      stationCity,
      stationAddress,
    });
    redirect(getHomePathForRole(role));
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

  if (!ONBOARDABLE_ROLES.has(roleRaw)) {
    return { error: "Please select a valid role to continue." };
  }
  if (roleRaw === "station_manager" && !stationName) {
    return { error: "Please enter your filling station name." };
  }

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
  });

  redirect(getHomePathForRole(role));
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

  if (!ONBOARDABLE_ROLES.has(roleRaw)) {
    return { error: "Please choose a valid role to add." };
  }
  if (roleRaw === "station_manager" && !stationName) {
    return { error: "Please enter your filling station name." };
  }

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
