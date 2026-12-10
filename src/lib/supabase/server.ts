import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./config";
import { supabaseServerFetch } from "./server-fetch";

/**
 * Returns true only when the request carries a Supabase auth session cookie
 * (ignoring temporary PKCE `*-code-verifier` cookies).
 */
export function hasSupabaseSessionCookie(
  cookieList: ReadonlyArray<{ name: string }>
): boolean {
  return cookieList.some(
    (cookie) =>
      cookie.name.startsWith("sb-") && !cookie.name.includes("code-verifier")
  );
}

export async function createSupabaseServerClient() {
  // Exclude downstream auth/Date.now() reads from Next.js 16.5 partial-prefetch prerendering
  await io();

  const { url, anonKey } = getSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    global: {
      fetch: supabaseServerFetch,
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot set cookies; Proxy/Route Handlers/Actions persist refreshed cookies.
        }
      },
    },
  });
}
