import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verifyAuthenticationResponse } from "@simplewebauthn/server";
import { and, eq } from "drizzle-orm";
import { getWebAuthnConfig } from "@/features/authentication/security";
import { getCurrentAuthContext } from "@/features/authentication/session";
import { db } from "@/lib/db";
import { userPasskeys } from "@/lib/db/schema";

export async function POST(request: Request) {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cookieStore = await cookies();
  const expectedChallenge = cookieStore.get("ff_webauthn_challenge")?.value;
  if (!expectedChallenge) {
    return NextResponse.json(
      { error: "Passkey challenge expired. Please try again." },
      { status: 400 }
    );
  }

  const body = await request.json();
  const credentialId = body.response?.id as string | undefined;
  if (!credentialId) {
    return NextResponse.json(
      { error: "Missing passkey credential ID." },
      { status: 400 }
    );
  }

  const passkey = await db.query.userPasskeys.findFirst({
    where: and(
      eq(userPasskeys.userId, ctx.user.id),
      eq(userPasskeys.credentialId, credentialId)
    ),
  });

  if (!passkey) {
    return NextResponse.json(
      { error: "Passkey not recognized for this account." },
      { status: 403 }
    );
  }

  const { rpID, origin } = getWebAuthnConfig(request);
  const verification = await verifyAuthenticationResponse({
    response: body.response,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    credential: {
      id: passkey.credentialId,
      publicKey: Buffer.from(passkey.publicKey, "base64url"),
      counter: passkey.counter,
      transports: passkey.transports
        ? (JSON.parse(passkey.transports) as AuthenticatorTransport[])
        : undefined,
    },
    requireUserVerification: true,
  });

  if (!verification.verified) {
    return NextResponse.json(
      { error: "Passkey verification failed." },
      { status: 403 }
    );
  }

  await db
    .update(userPasskeys)
    .set({ counter: verification.authenticationInfo.newCounter })
    .where(eq(userPasskeys.id, passkey.id));

  cookieStore.delete("ff_webauthn_challenge");
  cookieStore.set("ff_payment_passkey_ok", ctx.user.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60,
  });

  return NextResponse.json({ verified: true });
}
