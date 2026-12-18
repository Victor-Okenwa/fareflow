import { NextResponse } from "next/server";
import { getUserPaymentSecurityStatus } from "@/features/authentication/security";
import { getCurrentAuthContext } from "@/features/authentication/session";

export async function GET() {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const status = await getUserPaymentSecurityStatus(ctx.user.id);
  return NextResponse.json({
    hasPin: status.hasPin,
    hasPasskey: status.passkeys.length > 0,
  });
}
