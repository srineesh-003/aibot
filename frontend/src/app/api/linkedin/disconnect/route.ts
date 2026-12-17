import { NextResponse } from "next/server";
import {
  deleteLinkedInConnectionInDb,
  getLinkedInConnectionInDb,
  recordAuditLogInDb,
} from "@/lib/db";
import { resolveLinkedInConfig, revokeLinkedInToken } from "@/lib/linkedin";
import {
  assertSameOrigin,
  checkRateLimit,
  decryptSecret,
  parseCookieValue,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/security";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "linkedin_disconnect", 20, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const sessionId = verifySessionToken(parseCookieValue(req, SESSION_COOKIE_NAME));
  if (!sessionId) {
    return NextResponse.json({
      ok: true,
      disconnected: true,
      revokedRemote: false,
      detail: "No active LinkedIn session present.",
    });
  }

  const conn = getLinkedInConnectionInDb(sessionId);
  let revokedRemote = false;

  if (conn) {
    const envConfig = resolveLinkedInConfig(req);
    if (envConfig.configured) {
      try {
        const accessToken = decryptSecret(conn.accessTokenEnc);
        const rev = await revokeLinkedInToken({
          token: accessToken,
          clientId: envConfig.clientId,
          clientSecret: envConfig.clientSecret,
        });
        revokedRemote = rev.ok;
      } catch {
        revokedRemote = false;
      }
    }
    deleteLinkedInConnectionInDb(sessionId);
  }

  recordAuditLogInDb({
    category: "linkedin",
    action: "oauth_disconnect",
    status: "success",
    detail: `Disconnected LinkedIn session and wiped local encrypted token (remote revoke HTTP ok: ${revokedRemote}).`,
  });

  return NextResponse.json({
    ok: true,
    disconnected: true,
    revokedRemote,
  });
}
