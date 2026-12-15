import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { UserRoleType } from "@/lib/db/schema/users";
import {
  createSupabaseServerClient,
  hasSupabaseSessionCookie,
} from "@/lib/supabase/server";
import { getHomePathForRole } from "./role-routes";
import {
  switchRoleForUser,
  syncSupabaseUserToDb,
  type AuthContext,
} from "./sync";

export interface AuthenticatedContext extends AuthContext {
  activeRole: UserRoleType;
}

export type ApiRoleGuardResult =
  | { ok: true; ctx: AuthenticatedContext }
  | { ok: false; status: 401 | 403; error: string };

export async function getCurrentAuthContext(): Promise<AuthContext | null> {
  await io();

  const cookieStore = await cookies();
  if (!hasSupabaseSessionCookie(cookieStore.getAll())) {
    return null;
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      // If Supabase returned a network/fetch error (not an invalid token), fall back to local session cookie
      const isNetworkError =
        error?.message?.toLowerCase().includes("fetch") ||
        error?.message?.toLowerCase().includes("timeout") ||
        error?.status === 0;

      if (isNetworkError) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user) {
          return syncSupabaseUserToDb(session.user);
        }
      }
      return null;
    }

    return syncSupabaseUserToDb(user);
  } catch {
    try {
      const supabase = await createSupabaseServerClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.user) {
        return syncSupabaseUserToDb(session.user);
      }
    } catch {
      // Ignore fallback error
    }
    return null;
  }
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

export async function getApiRoleContext(
  allowedRoles: readonly UserRoleType[]
): Promise<ApiRoleGuardResult> {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    return {
      ok: false,
      status: 401,
      error: "Please sign in to continue.",
    };
  }

  if (ctx.roles.length === 0 || !ctx.activeRole) {
    return {
      ok: false,
      status: 403,
      error: "Complete account role setup before continuing.",
    };
  }

  if (allowedRoles.includes(ctx.activeRole)) {
    return {
      ok: true,
      ctx: {
        ...ctx,
        activeRole: ctx.activeRole,
      },
    };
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
      ok: true,
      ctx: {
        ...ctx,
        activeRole: matchingHeldRole.role,
        activeStation,
      },
    };
  }

  return {
    ok: false,
    status: 403,
    error: "Your account does not have permission for this action.",
  };
}
