import { NextResponse } from "next/server";
import { recordAuditLogInDb, resetDemoDatabase } from "@/lib/db";
import { assertSameOrigin, checkRateLimit } from "@/lib/security";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "demo_reset", 10, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded for demo reset." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const brand = resetDemoDatabase();
  recordAuditLogInDb({
    category: "security",
    action: "demo_database_reset",
    status: "info",
    detail: `Reset workspace SQLite demo dataset to default brand ${brand.name}`,
  });
  return NextResponse.json({ ok: true, brand });
}
