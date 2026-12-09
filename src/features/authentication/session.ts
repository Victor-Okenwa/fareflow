import { redirect } from "next/navigation";
import type { UserRoleType } from "@/lib/db/schema/users";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getHomePathForRole } from "./role-routes";
import {
  switchRoleForUser,
  syncSupabaseUserToDb,
  type AuthContext,
} from "./sync";

export interface AuthenticatedContext extends AuthContext {
  activeRole: UserRoleType;
}

export async function getCurrentAuthContext(): Promise<AuthContext | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  return syncSupabaseUserToDb(user);
}

export async function requireAuthContext(): Promise<AuthenticatedContext> {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  if (ctx.roles.length === 0 || !ctx.activeRole) {
    redirect("/onboarding");
  }

  return {
    ...ctx,
    activeRole: ctx.activeRole,
  };
}

export async function requireRoleContext(
  allowedRoles: readonly UserRoleType[]
): Promise<AuthenticatedContext> {
  const ctx = await requireAuthContext();

  if (allowedRoles.includes(ctx.activeRole)) {
    return ctx;
  }

  const matchingHeldRole = ctx.roles.find((r) =>
    allowedRoles.includes(r.role)
  );
  if (matchingHeldRole) {
    await switchRoleForUser(ctx.user.id, matchingHeldRole.role);
    const activeStation =
      matchingHeldRole.station ??
      ctx.roles.find((r) => r.station)?.station ??
      null;
    return {
      ...ctx,
      activeRole: matchingHeldRole.role,
      activeStation,
    };
  }

  redirect(getHomePathForRole(ctx.activeRole));
}
