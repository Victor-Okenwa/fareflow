import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { generateAuthenticationOptions } from "@simplewebauthn/server";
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

  const passkeys = await db.query.userPasskeys.findMany({
    where: eq(userPasskeys.userId, ctx.user.id),
  });

  if (passkeys.length === 0) {
    return NextResponse.json(
      { error: "No passkeys registered for this account." },
      { status: 400 }
    );
  }

  const { rpID } = getWebAuthnConfig(request);

  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "required",
    allowCredentials: passkeys.map((pk) => ({
      id: pk.credentialId,
      transports: pk.transports
        ? (JSON.parse(pk.transports) as AuthenticatorTransport[])
        : undefined,
    })),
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
