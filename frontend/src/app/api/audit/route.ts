import { NextResponse } from "next/server";
import { listAuditLogsInDb } from "@/lib/db";
import type { AuditLogItem } from "@/types/marketing";

const VALID_CATEGORIES = new Set(["linkedin", "hindsight", "security", "brand", "content"]);

export async function GET(req: Request) {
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
