import { NextResponse } from "next/server";
import {
  consumeOAuthStateInDb,
  recordAuditLogInDb,
  saveLinkedInConnectionInDb,
} from "@/lib/db";
import {
  exchangeLinkedInCode,
  fetchLinkedInProfile,
  resolveLinkedInConfig,
} from "@/lib/linkedin";
import {
  checkRateLimit,
  encryptSecret,
  hashOAuthState,
  parseCookieValue,
  sanitizePublicError,
  SESSION_COOKIE_NAME,
  verifySessionToken,
  verifySignedOAuthState,
} from "@/lib/security";
import { OAUTH_STATE_COOKIE } from "../auth/route";

function redirectWithNotice(
  origin: string,
  status: "connected" | "error",
  message?: string
) {
  const target = new URL("/", origin);
  target.searchParams.set("page", "linkedin");
  target.searchParams.set("linkedin_oauth", status);
  if (message) {
    target.searchParams.set("linkedin_msg", message.slice(0, 180));
  }
  const res = NextResponse.redirect(target.toString());
  res.headers.append(
    "Set-Cookie",
    `${OAUTH_STATE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
  return res;
}

export async function GET(req: Request) {
  const rate = checkRateLimit(req, "linkedin_oauth_callback", 25, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many OAuth callback requests." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const url = new URL(req.url);
  const origin = url.origin;
  const oauthError = url.searchParams.get("error");
  const oauthErrorDesc = url.searchParams.get("error_description");
  if (oauthError) {
    recordAuditLogInDb({
      category: "linkedin",
      action: "oauth_callback_denied",
      status: "blocked",
      detail: `LinkedIn authorization returned error=${oauthError}`,
    });
    return redirectWithNotice(
      origin,
      "error",
      sanitizePublicError(oauthErrorDesc || oauthError, "LinkedIn authorization cancelled or denied.")
    );
  }

  const code = url.searchParams.get("code")?.trim();
  const state = url.searchParams.get("state")?.trim();
  if (!code || !state) {
    return redirectWithNotice(origin, "error", "Missing OAuth authorization code or state.");
  }

  const sessionId = verifySessionToken(parseCookieValue(req, SESSION_COOKIE_NAME));
  const stateCookieHash = parseCookieValue(req, OAUTH_STATE_COOKIE);
  if (!sessionId || !stateCookieHash) {
    recordAuditLogInDb({
      category: "security",
      action: "oauth_callback_missing_session",
      status: "blocked",
      detail: "Blocked LinkedIn OAuth callback without valid HTTP-only session or state cookie.",
    });
    return redirectWithNotice(
      origin,
      "error",
      "Session expired before LinkedIn callback completed. Please retry connecting."
    );
  }

  const stateHash = hashOAuthState(state);
  if (
    stateHash !== stateCookieHash ||
    !verifySignedOAuthState(state, sessionId) ||
    !consumeOAuthStateInDb(stateHash, sessionId)
  ) {
    recordAuditLogInDb({
      category: "security",
      action: "oauth_state_validation_failed",
      status: "blocked",
      detail: "Rejected invalid, mismatched, or replayed OAuth state parameter.",
    });
    return redirectWithNotice(
      origin,
      "error",
      "OAuth state validation failed (possible CSRF or expired/replayed callback)."
    );
  }

  const envConfig = resolveLinkedInConfig(req);
  if (!envConfig.configured) {
    return redirectWithNotice(
      origin,
      "error",
      "Server LinkedIn OAuth credentials are not configured."
    );
  }

  try {
    const tokenRes = await exchangeLinkedInCode({
      code,
      clientId: envConfig.clientId,
      clientSecret: envConfig.clientSecret,
      redirectUri: envConfig.redirectUri,
    });

    const profile = await fetchLinkedInProfile(tokenRes.accessToken);
    const grantedScopes = (tokenRes.scope || envConfig.requestedScopes.join(" "))
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + tokenRes.expiresIn * 1000).toISOString();

    saveLinkedInConnectionInDb({
      sessionId,
      memberSub: profile.sub,
      profile,
      scopes: grantedScopes,
      accessTokenEnc: encryptSecret(tokenRes.accessToken),
      refreshTokenEnc: tokenRes.refreshToken
        ? encryptSecret(tokenRes.refreshToken)
        : null,
      expiresAt,
      connectedAt: now,
      updatedAt: now,
    });

    recordAuditLogInDb({
      category: "linkedin",
      action: "oauth_connected",
      status: "success",
      detail: `Connected personal LinkedIn profile "${profile.name}" (scopes: ${grantedScopes.join(", ")})`,
    });

    return redirectWithNotice(origin, "connected", `Connected as ${profile.name}`);
  } catch (err) {
    const clean = sanitizePublicError(err, "LinkedIn OAuth callback failed.");
    recordAuditLogInDb({
      category: "linkedin",
      action: "oauth_callback_error",
      status: "error",
      detail: clean,
    });
    return redirectWithNotice(origin, "error", clean);
  }
}
