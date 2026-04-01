import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { runChargePass } from "@/lib/charger";

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;

  if (header.length !== expected.length) return false;

  return timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runChargePass();
    return NextResponse.json(result);
  } catch (error) {
    console.error("Charge pass failed:", error);
    return NextResponse.json(
      { error: "Charge operation failed" },
      { status: 500 },
    );
  }
}
