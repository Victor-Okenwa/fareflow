import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { userPasskeys, users } from "@/lib/db/schema";

const PIN_REGEX = /^\d{6}$/;

export function isValidPaymentPin(pin: string): boolean {
  return PIN_REGEX.test(pin);
}

export function hashPaymentPin(pin: string): string {
  if (!isValidPaymentPin(pin)) {
    throw new Error("Payment PIN must be exactly 6 digits.");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPaymentPin(pin: string, storedHash: string): boolean {
  if (!isValidPaymentPin(pin) || !storedHash.includes(":")) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = crypto.scryptSync(pin, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export async function getUserPaymentSecurityStatus(userId: string) {
  const [user, passkeys] = await Promise.all([
    db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { paymentPinHash: true },
    }),
    db.query.userPasskeys.findMany({
      where: eq(userPasskeys.userId, userId),
      columns: {
        id: true,
        credentialId: true,
        deviceName: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    hasPin: Boolean(user?.paymentPinHash),
    passkeys,
  };
}

export function getWebAuthnConfig(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") || url.host;
  const proto = request.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
  const rpID = host.split(":")[0];
  const origin = `${proto}://${host}`;
  return { rpID, origin, rpName: "FareFlow" };
}

export async function verifyPaymentAuthorization(input: {
  userId: string;
  pin?: string;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const { cookies } = await import("next/headers");
  const cookieStore = await cookies();
  const passkeyUserId = cookieStore.get("ff_payment_passkey_ok")?.value;

  if (passkeyUserId === input.userId) {
    cookieStore.delete("ff_payment_passkey_ok");
    return { ok: true };
  }

  const user = await db.query.users.findFirst({
    where: eq(users.id, input.userId),
    columns: { paymentPinHash: true },
  });

  if (!user?.paymentPinHash) {
    return {
      ok: false,
      error:
        "Please set your 6-digit Payment PIN in Account settings before making payments.",
      status: 403,
    };
  }

  const pin = input.pin?.trim() ?? "";
  if (!pin) {
    return {
      ok: false,
      error: "Payment authorization required (Passkey or 6-digit PIN).",
      status: 403,
    };
  }

  if (!verifyPaymentPin(pin, user.paymentPinHash)) {
    return {
      ok: false,
      error: "Invalid 6-digit Payment PIN.",
      status: 403,
    };
  }

  return { ok: true };
}
