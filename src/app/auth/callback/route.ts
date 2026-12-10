import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import {
  getHomePathForRole,
  isSafeRelativeRedirect,
} from "@/features/authentication/role-routes";
import { syncSupabaseUserToDb } from "@/features/authentication/sync";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { supabaseServerFetch } from "@/lib/supabase/server-fetch";

interface PendingCookie {
  name: string;
  value: string;
  options: CookieOptions;
}

function redirectWithCookies(
  url: URL,
  pendingCookies: readonly PendingCookie[]
): NextResponse {
  const response = NextResponse.redirect(url);
  for (const { name, value, options } of pendingCookies) {
    response.cookies.set(name, value, options);
  }
  return response;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next");

  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=missing_auth_code", origin)
    );
  }

  const { url, anonKey } = getSupabaseConfig();
  const cookieStore = await cookies();
  const pendingCookies: PendingCookie[] = [];

  const supabase = createServerClient(url, anonKey, {
    global: {
      fetch: supabaseServerFetch,
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        for (const item of cookiesToSet) {
          pendingCookies.push(item);
          try {
            cookieStore.set(item.name, item.value, item.options);
          } catch {
            // Also applied directly onto the redirect NextResponse below
          }
        }
      },
    },
  });

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    console.error(
      "[auth/callback] exchangeCodeForSession failed:",
      error?.message ?? "No user returned"
    );
    return redirectWithCookies(
      new URL("/login?error=auth_callback_failed", origin),
      pendingCookies
    );
  }

  const ctx = await syncSupabaseUserToDb(data.user);

  if (ctx.roles.length === 0 || !ctx.activeRole) {
    return redirectWithCookies(new URL("/onboarding", origin), pendingCookies);
  }

  const target = isSafeRelativeRedirect(nextParam)
    ? nextParam
    : getHomePathForRole(ctx.activeRole);

  return redirectWithCookies(new URL(target, origin), pendingCookies);
}
