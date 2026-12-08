import { connection } from "next/server";
import { checkFiberReadiness } from "@/lib/fiber";

export async function GET() {
  await connection();
  const readiness = await checkFiberReadiness();

  return Response.json(readiness, {
    status: readiness.connected ? 200 : 503,
  });
}
