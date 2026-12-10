import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { supabaseServerFetch } from "@/lib/supabase/server-fetch";

const PROTECTED_PREFIXES = [
  "/passenger",
  "/driver",
  "/business",
  "/onboarding",
];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function hasSessionCookie(
  cookieList: ReadonlyArray<{ name: string }>
): boolean {
  return cookieList.some(
    (cookie) =>
      cookie.name.startsWith("sb-") && !cookie.name.includes("code-verifier")
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Never intercept the OAuth / email confirmation code exchange callback
  if (pathname.startsWith("/auth/callback")) {
    return NextResponse.next({ request });
  }

  // Fast-path when visitor has no Supabase session cookie (avoids external network calls on /login, /register, /)
  if (!hasSessionCookie(request.cookies.getAll())) {
    if (isProtectedPath(pathname)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });
  const { url, anonKey } = getSupabaseConfig();

  const supabase = createServerClient(url, anonKey, {
    global: {
      fetch: supabaseServerFetch,
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  let isAuthenticated = false;
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isAuthenticated = Boolean(user);
  } catch {
    // Allow downstream route/action to handle transient network hiccups without hanging proxy
    return supabaseResponse;
  }

  if (!isAuthenticated && isProtectedPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|auth/callback|assets/|api/fiber/status|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
