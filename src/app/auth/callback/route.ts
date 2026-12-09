import { NextResponse, type NextRequest } from "next/server";
import {
  getHomePathForRole,
  isSafeRelativeRedirect,
} from "@/features/authentication/role-routes";
import { getCurrentAuthContext } from "@/features/authentication/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next");

  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=missing_auth_code", origin)
    );
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      new URL("/login?error=auth_callback_failed", origin)
    );
  }

  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    return NextResponse.redirect(
      new URL("/login?error=session_unavailable", origin)
    );
  }

  if (ctx.roles.length === 0 || !ctx.activeRole) {
    return NextResponse.redirect(new URL("/onboarding", origin));
  }

  const target = isSafeRelativeRedirect(nextParam)
    ? nextParam
    : getHomePathForRole(ctx.activeRole);

  return NextResponse.redirect(new URL(target, origin));
}
