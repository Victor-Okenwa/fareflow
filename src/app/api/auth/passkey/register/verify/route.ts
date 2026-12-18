import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verifyRegistrationResponse } from "@simplewebauthn/server";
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
  const { rpID, origin } = getWebAuthnConfig(request);

  const verification = await verifyRegistrationResponse({
    response: body.response,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  });

  if (!verification.verified || !verification.registrationInfo) {
    return NextResponse.json(
      { error: "Passkey verification failed." },
      { status: 400 }
    );
  }

  const { credential } = verification.registrationInfo;

  await db.insert(userPasskeys).values({
    userId: ctx.user.id,
    credentialId: credential.id,
    publicKey: Buffer.from(credential.publicKey).toString("base64url"),
    counter: credential.counter,
    transports: body.response?.response?.transports
      ? JSON.stringify(body.response.response.transports)
      : null,
    deviceName:
      typeof body.deviceName === "string" && body.deviceName.trim()
        ? body.deviceName.trim()
        : "Device Passkey",
  });

  cookieStore.delete("ff_webauthn_challenge");
  return NextResponse.json({ verified: true });
}
