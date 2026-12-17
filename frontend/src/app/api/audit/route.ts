import { NextResponse } from "next/server";
import { listAuditLogsInDb } from "@/lib/db";
import { checkRateLimit } from "@/lib/security";
import type { AuditLogItem } from "@/types/marketing";

const VALID_CATEGORIES = new Set(["linkedin", "hindsight", "security", "brand", "content"]);

export async function GET(req: Request) {
  const rate = checkRateLimit(req, "audit_read", 60, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }
  const url = new URL(req.url);
  const rawCategory = url.searchParams.get("category")?.trim();
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || "50") || 50));
  const category =
    rawCategory && VALID_CATEGORIES.has(rawCategory)
      ? (rawCategory as AuditLogItem["category"])
      : undefined;

  const logs = listAuditLogsInDb(category, limit);
  return NextResponse.json({ ok: true, logs });
}
