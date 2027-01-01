/**
 * Cron job: monitor ticket enumeration pattern setiap 1 jam.
 * Endpoint dilindungi Vercel Cron secret (Authorization header).
 * 
 * Setup:
 * 1. Add env var CRON_SECRET (random string min 32 char)
 * 2. Add cron config di vercel.json
 */

import { monitorTicketEnumerate } from "@/lib/admin/enumerate-monitor";
import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 30;

export async function GET(request: NextRequest) {
  // Verify cron secret
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    console.error("CRON_SECRET not configured");
    return NextResponse.json(
      { error: "Cron not configured" },
      { status: 500 }
    );
  }

  if (authHeader !== `Bearer ${cronSecret}`) {
    console.warn("Unauthorized cron request attempt");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const suspiciousCount = await monitorTicketEnumerate();

    return NextResponse.json({
      ok: true,
      suspicious_ips: suspiciousCount,
      checked_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Enumerate monitor failed:", error);
    return NextResponse.json(
      { error: "Monitor failed", details: String(error) },
      { status: 500 }
    );
  }
}
