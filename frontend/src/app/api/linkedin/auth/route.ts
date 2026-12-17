import { NextResponse } from "next/server";
import { recordAuditLogInDb, storeOAuthStateInDb } from "@/lib/db";
import { buildLinkedInAuthorizationUrl, resolveLinkedInConfig } from "@/lib/linkedin";
import {
  checkRateLimit,
  createSignedOAuthState,
  getOrCreateSessionId,
  isHttpsRequest,
} from "@/lib/security";

export const OAUTH_STATE_COOKIE = "pulseops_li_oauth_state";

export async function GET(req: Request) {
  const rate = checkRateLimit(req, "linkedin_oauth_start", 20, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded starting LinkedIn OAuth." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const envConfig = resolveLinkedInConfig(req);
  if (!envConfig.configured) {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        missingEnvVars: envConfig.missingEnvVars,
        error: `LinkedIn OAuth is not configured on the backend. Missing: ${envConfig.missingEnvVars.join(", ")}.`,
      },
      { status: 503 }
    );
  }

  const { sessionId, cookieHeader } = getOrCreateSessionId(req);
  const { state, stateHash, expiresAt } = createSignedOAuthState(sessionId);
  storeOAuthStateInDb(stateHash, sessionId, expiresAt);

  const authUrl = buildLinkedInAuthorizationUrl({
    clientId: envConfig.clientId,
    redirectUri: envConfig.redirectUri,
    scopes: envConfig.requestedScopes,
    state,
  });

  recordAuditLogInDb({
    category: "linkedin",
    action: "oauth_authorize_start",
    status: "info",
    detail: `Generated signed single-use OAuth state for scopes [${envConfig.requestedScopes.join(" ")}]`,
  });

  const url = new URL(req.url);
  const shouldRedirect = url.searchParams.get("redirect") === "1";

  const response = shouldRedirect
    ? NextResponse.redirect(authUrl)
    : NextResponse.json({
        ok: true,
        configured: true,
        authUrl,
        redirectUri: envConfig.redirectUri,
        scopes: envConfig.requestedScopes,
      });

  if (cookieHeader) {
    response.headers.append("Set-Cookie", cookieHeader);
  }

  const isHttps = isHttpsRequest(req);
  response.headers.append(
    "Set-Cookie",
    `${OAUTH_STATE_COOKIE}=${encodeURIComponent(stateHash)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${
      isHttps ? "; Secure" : ""
    }`
  );

  return response;
}
