import { NextResponse } from "next/server";
import { getLinkedInConnectionInDb, recordAuditLogInDb } from "@/lib/db";
import {
  buildLinkedInPermissionChecks,
  fetchLinkedInProfile,
  resolveLinkedInConfig,
} from "@/lib/linkedin";
import {
  assertSameOrigin,
  checkRateLimit,
  decryptSecret,
  parseCookieValue,
  sanitizePublicError,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/security";

export interface DiagnosticCheckItem {
  id: string;
  name: string;
  status: "pass" | "fail" | "blocked";
  detail: string;
}

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) {
    return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  }
  const rate = checkRateLimit(req, "linkedin_test_suite", 20, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const checks: DiagnosticCheckItem[] = [];
  const envConfig = resolveLinkedInConfig(req);

  // 1. Backend OAuth Config Check
  checks.push({
    id: "oauth_config",
    name: "OAuth 2.0 Backend Env & Redirect URI",
    status: envConfig.configured ? "pass" : "blocked",
    detail: envConfig.configured
      ? `Configured with callback ${envConfig.redirectUri} (client secret stays strictly on backend).`
      : `Missing backend env vars: ${envConfig.missingEnvVars.join(", ")}. Add them to frontend/.env.local.`,
  });

  // 2. Session & Token Vault Check
  const sessionId = verifySessionToken(parseCookieValue(req, SESSION_COOKIE_NAME));
  const conn = sessionId ? getLinkedInConnectionInDb(sessionId) : null;

  checks.push({
    id: "session_vault",
    name: "HTTP-Only Session & Encrypted Token Vault",
    status: sessionId && conn ? "pass" : "fail",
    detail: conn
      ? `Signed HTTP-only session active; encrypted LinkedIn token stored for member "${conn.profile.name}".`
      : "No connected LinkedIn session yet. Click 'Connect LinkedIn Account' to complete official OAuth.",
  });

  // 3. Profile Retrieval Check (live /v2/userinfo probe)
  if (!conn) {
    checks.push({
      id: "profile_retrieval",
      name: "Live Profile Retrieval (/v2/userinfo)",
      status: "blocked",
      detail: "Skipped: Connect your LinkedIn account first.",
    });
    checks.push({
      id: "publishing_perm",
      name: "Publishing Permission (w_member_social)",
      status: "blocked",
      detail: "Requires authenticated OAuth session and Share on LinkedIn product approval.",
    });
  } else {
    let tokenExpired = Boolean(
      conn.expiresAt && Date.parse(conn.expiresAt) <= Date.now()
    );
    let decrypted = "";
    try {
      decrypted = decryptSecret(conn.accessTokenEnc);
    } catch {
      tokenExpired = true;
    }

    if (tokenExpired || !decrypted) {
      checks.push({
        id: "profile_retrieval",
        name: "Live Profile Retrieval (/v2/userinfo)",
        status: "fail",
        detail: "Stored token expired or unreadable. Disconnect and reconnect LinkedIn.",
      });
    } else {
      try {
        const liveProfile = await fetchLinkedInProfile(decrypted);
        checks.push({
          id: "profile_retrieval",
          name: "Live Profile Retrieval (/v2/userinfo)",
          status: "pass",
          detail: `Live /v2/userinfo succeeded for "${liveProfile.name}" (sub=${liveProfile.sub}).`,
        });
      } catch (err) {
        checks.push({
          id: "profile_retrieval",
          name: "Live Profile Retrieval (/v2/userinfo)",
          status: "fail",
          detail: sanitizePublicError(err, "Live profile retrieval failed."),
        });
      }
    }

    const perms = buildLinkedInPermissionChecks(conn.scopes);
    const publishPerm = perms.find((p) => p.scope === "w_member_social");
    checks.push({
      id: "publishing_perm",
      name: "Publishing Permission (w_member_social)",
      status: publishPerm?.granted ? "pass" : "blocked",
      detail: publishPerm?.granted
        ? "w_member_social granted. Real publishing enabled ONLY after explicit manual draft approval."
        : "w_member_social NOT granted in token — draft-only mode enforced. Enable 'Share on LinkedIn' in Developer Portal.",
    });
  }

  // 4. Restricted Personal Analytics Notice
  checks.push({
    id: "analytics_perm",
    name: "Personal Post Analytics API (r_member_social)",
    status: "blocked",
    detail:
      "LinkedIn restricts personal feed metrics (impressions/clicks/likes) to approved partner apps. This dashboard never fakes LinkedIn analytics.",
  });

  recordAuditLogInDb({
    category: "linkedin",
    action: "run_integration_diagnostics",
    status: "info",
    detail: `Ran LinkedIn diagnostic suite: ${checks.filter((c) => c.status === "pass").length} pass, ${checks.filter((c) => c.status === "fail").length} fail, ${checks.filter((c) => c.status === "blocked").length} blocked`,
  });

  return NextResponse.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    checks,
  });
}
