import { NextResponse } from "next/server";
import {
  getBrandById,
  getLinkedInConnectionInDb,
  listAuditLogsInDb,
  listLinkedInDraftsInDb,
} from "@/lib/db";
import { buildPublicLinkedInStatus, resolveLinkedInConfig } from "@/lib/linkedin";
import { getOrCreateSessionId } from "@/lib/security";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const brand = getBrandById(url.searchParams.get("brandId") || undefined);
  const { sessionId, cookieHeader } = getOrCreateSessionId(req);

  const envConfig = resolveLinkedInConfig(req);
  const stored = getLinkedInConnectionInDb(sessionId);
  const status = buildPublicLinkedInStatus({ envConfig, stored });
  const drafts = listLinkedInDraftsInDb(brand.id);
  const auditLogs = listAuditLogsInDb("linkedin", 30);

  const res = NextResponse.json({
    ok: true,
    brandId: brand.id,
    status,
    drafts,
    auditLogs,
  });

  if (cookieHeader) {
    res.headers.append("Set-Cookie", cookieHeader);
  }
  return res;
}
