import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { generateRegistrationOptions } from "@simplewebauthn/server";
import { eq } from "drizzle-orm";
import { getWebAuthnConfig } from "@/features/authentication/security";
import { getCurrentAuthContext } from "@/features/authentication/session";
import { db } from "@/lib/db";
import { userPasskeys } from "@/lib/db/schema";

export async function POST(request: Request) {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { rpID, rpName } = getWebAuthnConfig(request);
  const existing = await db.query.userPasskeys.findMany({
    where: eq(userPasskeys.userId, ctx.user.id),
  });

  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userName: ctx.user.email ?? ctx.user.phone ?? ctx.user.id,
    userDisplayName: ctx.user.fullName,
    attestationType: "none",
    excludeCredentials: existing.map((pk) => ({
      id: pk.credentialId,
      transports: pk.transports
        ? (JSON.parse(pk.transports) as AuthenticatorTransport[])
        : undefined,
    })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "required",
    },
  });

  const cookieStore = await cookies();
  cookieStore.set("ff_webauthn_challenge", options.challenge, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 300,
  });

  return NextResponse.json(options);
}
