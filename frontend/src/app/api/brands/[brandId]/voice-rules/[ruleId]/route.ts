import { NextResponse } from "next/server";
import { recordAuditLogInDb, removeLearnedVoiceRuleInDb } from "@/lib/db";
import { assertSameOrigin, checkRateLimit, sanitizePublicError } from "@/lib/security";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ brandId: string; ruleId: string }> }
) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "brand_mutate", 40, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const { brandId, ruleId } = await context.params;
    const updated = removeLearnedVoiceRuleInDb(brandId, ruleId);
    recordAuditLogInDb({
      category: "brand",
      action: "remove_voice_rule",
      status: "success",
      detail: `Removed outdated voice rule ${ruleId} from brand ${updated.name}`,
    });
    return NextResponse.json({ ok: true, brand: updated });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: sanitizePublicError(err, "Failed to remove learned voice rule.") },
      { status: 500 }
    );
  }
}
