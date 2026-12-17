import { sanitizePublicError } from "@/lib/security";
import type {
  LinkedInConnectionStatus,
  LinkedInDraftItem,
  LinkedInPermissionCheck,
  LinkedInProfileSummary,
} from "@/types/marketing";

function getLinkedInOAuthBase(): string {
  return (
    process.env.LINKEDIN_OAUTH_BASE_URL?.trim().replace(/\/+$/, "") ||
    "https://www.linkedin.com/oauth/v2"
  );
}

function getLinkedInApiBase(): string {
  return (
    process.env.LINKEDIN_API_BASE_URL?.trim().replace(/\/+$/, "") ||
    "https://api.linkedin.com"
  );
}

function getLinkedInApiVersion(): string {
  return process.env.LINKEDIN_API_VERSION?.trim() || "202505";
}

export interface LinkedInEnvConfig {
  configured: boolean;
  missingEnvVars: string[];
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  requestedScopes: string[];
}

export function resolveLinkedInConfig(req?: Request): LinkedInEnvConfig {
  const clientId = process.env.LINKEDIN_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET?.trim() || "";
  let fallbackOrigin = process.env.VERCEL_URL?.trim()
    ? `https://${process.env.VERCEL_URL.trim()}`
    : "http://localhost:3000";
  if (req) {
    const fwdHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const fwdProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
    if (fwdHost) {
      fallbackOrigin = `${fwdProto}://${fwdHost}`;
    } else {
      try {
        fallbackOrigin = new URL(req.url).origin;
      } catch {
        // retain fallbackOrigin
      }
    }
  }
  const redirectUri =
    process.env.LINKEDIN_REDIRECT_URI?.trim() ||
    `${fallbackOrigin}/api/linkedin/callback`;

  const rawScopes =
    process.env.LINKEDIN_SCOPES?.trim() || "openid profile email w_member_social";
  const requestedScopes = rawScopes
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const missingEnvVars: string[] = [];
  if (!clientId) missingEnvVars.push("LINKEDIN_CLIENT_ID");
  if (!clientSecret) missingEnvVars.push("LINKEDIN_CLIENT_SECRET");

  return {
    configured: missingEnvVars.length === 0,
    missingEnvVars,
    clientId,
    clientSecret,
    redirectUri,
    requestedScopes,
  };
}

export function buildLinkedInPermissionChecks(
  grantedScopes: string[]
): LinkedInPermissionCheck[] {
  const granted = new Set(grantedScopes);
  return [
    {
      scope: "openid",
      granted: granted.has("openid"),
      requiresLinkedInApproval: false,
      purpose:
        "Authenticate member identity via Sign In with LinkedIn using OpenID Connect.",
    },
    {
      scope: "profile",
      granted: granted.has("profile"),
      requiresLinkedInApproval: false,
      purpose: "Read member name, person ID (sub), locale, and profile photo.",
    },
    {
      scope: "email",
      granted: granted.has("email"),
      requiresLinkedInApproval: false,
      purpose: "Read member primary verified email address via /v2/userinfo.",
    },
    {
      scope: "w_member_social",
      granted: granted.has("w_member_social"),
      requiresLinkedInApproval: true,
      purpose:
        "Publish posts to your personal LinkedIn feed via Share on LinkedIn (/rest/posts). Enable 'Share on LinkedIn' product in LinkedIn Developer Portal.",
    },
    {
      scope: "r_member_social",
      granted: granted.has("r_member_social"),
      requiresLinkedInApproval: true,
      purpose:
        "Read personal member post analytics/impressions. Restricted permission requiring special LinkedIn partner approval (unavailable to standard self-serve apps).",
    },
  ];
}

export function buildLinkedInAuthorizationUrl(params: {
  clientId: string;
  redirectUri: string;
  scopes: string[];
  state: string;
}): string {
  const url = new URL(`${getLinkedInOAuthBase()}/authorization`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("state", params.state);
  url.searchParams.set("scope", params.scopes.join(" "));
  return url.toString();
}

export async function exchangeLinkedInCode(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<{
  accessToken: string;
  expiresIn: number;
  refreshToken?: string;
  scope: string;
}> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: params.clientId,
    client_secret: params.clientSecret,
  });

  const res = await fetch(`${getLinkedInOAuthBase()}/accessToken`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    refresh_token?: string;
    scope?: string;
    error_description?: string;
    error?: string;
  };

  if (!res.ok || !json.access_token) {
    const reason =
      json.error_description || json.error || `HTTP ${res.status} exchanging OAuth code`;
    throw new Error(sanitizePublicError(reason, "LinkedIn OAuth token exchange failed."));
  }

  return {
    accessToken: json.access_token,
    expiresIn: Number(json.expires_in) || 5184000,
    refreshToken: json.refresh_token,
    scope: json.scope || "",
  };
}

export async function fetchLinkedInProfile(
  accessToken: string
): Promise<LinkedInProfileSummary> {
  const res = await fetch(`${getLinkedInApiBase()}/v2/userinfo`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `LinkedIn /v2/userinfo failed (${res.status}): ${sanitizePublicError(text)}`
    );
  }

  const data = (await res.json()) as {
    sub?: string;
    name?: string;
    given_name?: string;
    family_name?: string;
    email?: string;
    email_verified?: boolean;
    picture?: string;
    locale?: string | { country?: string; language?: string };
  };

  if (!data.sub) {
    throw new Error("LinkedIn userinfo response did not include member identifier (sub).");
  }

  const localeStr =
    typeof data.locale === "string"
      ? data.locale
      : data.locale
      ? `${data.locale.language ?? ""}-${data.locale.country ?? ""}`.replace(/^-|-$/g, "")
      : undefined;

  return {
    sub: data.sub,
    name: data.name || [data.given_name, data.family_name].filter(Boolean).join(" ") || "LinkedIn Member",
    givenName: data.given_name,
    familyName: data.family_name,
    email: data.email,
    emailVerified: data.email_verified,
    picture: data.picture,
    locale: localeStr,
  };
}

export async function revokeLinkedInToken(params: {
  token: string;
  clientId: string;
  clientSecret: string;
}): Promise<{ ok: boolean; status: number }> {
  try {
    const body = new URLSearchParams({
      client_id: params.clientId,
      client_secret: params.clientSecret,
      token: params.token,
    });
    const res = await fetch(`${getLinkedInOAuthBase()}/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 503 };
  }
}

export function formatLinkedInDraftForPublishing(draft: LinkedInDraftItem): string {
  const tagsLine =
    draft.hashtags.length > 0
      ? `\n\n${draft.hashtags
          .map((t) => (t.startsWith("#") ? t : `#${t.replace(/[^a-zA-Z0-9_]/g, "")}`))
          .filter((t) => t.length > 1)
          .join(" ")}`
      : "";

  if (draft.postType === "carousel" && draft.carouselSlides.length > 0) {
    const slidesBlock = draft.carouselSlides
      .map((s, idx) => `Slide ${idx + 1}: ${s}`)
      .join("\n");
    return `${draft.title}\n\n${draft.content}\n\n--- Carousel Outline ---\n${slidesBlock}${tagsLine}`.slice(
      0,
      2950
    );
  }

  if (draft.postType === "article") {
    return `${draft.title}\n\n${draft.content}${tagsLine}`.slice(0, 2950);
  }

  return `${draft.content}${tagsLine}`.slice(0, 2950);
}

export async function publishLinkedInMemberPost(params: {
  accessToken: string;
  memberSub: string;
  commentary: string;
  visibility: "PUBLIC" | "CONNECTIONS";
}): Promise<
  | { ok: true; postUrn: string; postUrl: string }
  | { ok: false; statusCode: number; error: string }
> {
  try {
    const res = await fetch(`${getLinkedInApiBase()}/rest/posts`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "LinkedIn-Version": getLinkedInApiVersion(),
        "X-Restli-Protocol-Version": "2.0.0",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        author: `urn:li:person:${params.memberSub}`,
        commentary: params.commentary.slice(0, 3000),
        visibility: params.visibility,
        distribution: {
          feedDistribution: "MAIN_FEED",
          targetEntities: [],
          thirdPartyDistributionChannels: [],
        },
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
      }),
    });

    if (res.status === 429) {
      const retryAfter = res.headers.get("retry-after") || "60";
      return {
        ok: false,
        statusCode: 429,
        error: `LinkedIn API rate limit reached (429). Retry after ${retryAfter}s.`,
      };
    }

    if (res.status === 401) {
      return {
        ok: false,
        statusCode: 401,
        error: "LinkedIn access token is expired or revoked (401). Please reconnect your account.",
      };
    }

    if (res.status === 403) {
      return {
        ok: false,
        statusCode: 403,
        error:
          "LinkedIn publishing permission denied (403). Ensure the 'Share on LinkedIn' product (w_member_social) is approved and granted.",
      };
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        statusCode: res.status,
        error: `LinkedIn API rejected post (${res.status}): ${sanitizePublicError(errText)}`,
      };
    }

    const restliId =
      res.headers.get("x-restli-id") ||
      res.headers.get("x-linkedin-id") ||
      "";
    const json = (await res.json().catch(() => ({}))) as { id?: string };
    const postUrn = restliId || json.id || "";
    if (!postUrn) {
      return {
        ok: false,
        statusCode: 502,
        error: "LinkedIn API succeeded without returning a post identifier (x-restli-id).",
      };
    }

    return {
      ok: true,
      postUrn,
      postUrl: `https://www.linkedin.com/feed/update/${encodeURIComponent(postUrn)}/`,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 503,
      error: `Network error calling LinkedIn Posts API: ${sanitizePublicError(err)}`,
    };
  }
}

export function buildPublicLinkedInStatus(params: {
  envConfig: LinkedInEnvConfig;
  stored?: {
    profile: LinkedInProfileSummary;
    scopes: string[];
    expiresAt: string | null;
    connectedAt: string;
  } | null;
}): LinkedInConnectionStatus {
  const { envConfig, stored } = params;
  const tokenExpired =
    Boolean(stored?.expiresAt) && Date.parse(stored!.expiresAt!) <= Date.now();
  const connected = Boolean(stored) && !tokenExpired;
  const grantedScopes = stored?.scopes ?? [];
  const canPublish = connected && grantedScopes.includes("w_member_social");

  return {
    configured: envConfig.configured,
    missingEnvVars: envConfig.missingEnvVars,
    connected,
    draftOnlyMode: !canPublish,
    canPublish,
    redirectUri: envConfig.redirectUri,
    requestedScopes: envConfig.requestedScopes,
    grantedScopes,
    expiresAt: stored?.expiresAt ?? null,
    tokenExpired,
    connectedAt: stored?.connectedAt ?? null,
    profile: connected ? stored?.profile ?? null : null,
    permissionChecks: buildLinkedInPermissionChecks(connected ? grantedScopes : []),
  };
}
