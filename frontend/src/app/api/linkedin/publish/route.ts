import { NextResponse } from "next/server";
import {
  getLinkedInConnectionInDb,
  getLinkedInDraftInDb,
  recordAuditLogInDb,
  saveLinkedInDraftInDb,
} from "@/lib/db";
import {
  formatLinkedInDraftForPublishing,
  publishLinkedInMemberPost,
} from "@/lib/linkedin";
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
  const rate = checkRateLimit(req, "linkedin_publish", 10, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "LinkedIn publishing rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json()) as {
      draftId?: string;
      confirmApproveAndPublish?: boolean;
    };

    if (!body.draftId) {
      return NextResponse.json({ ok: false, error: "draftId is required." }, { status: 400 });
    }
    if (body.confirmApproveAndPublish !== true) {
      recordAuditLogInDb({
        category: "security",
        action: "publish_blocked_unapproved",
        status: "blocked",
        detail: `Blocked publish attempt on draft ${body.draftId}: explicit manual approval confirmation not supplied.`,
      });
      return NextResponse.json(
        {
          ok: false,
          error:
            "Manual approval is strictly required before publishing to LinkedIn (confirmApproveAndPublish must be true).",
        },
        { status: 400 }
      );
    }

    const sessionId = verifySessionToken(parseCookieValue(req, SESSION_COOKIE_NAME));
    if (!sessionId) {
      return NextResponse.json(
        { ok: false, error: "No authenticated session. Connect LinkedIn first." },
        { status: 401 }
      );
    }

    const conn = getLinkedInConnectionInDb(sessionId);
    if (!conn) {
      return NextResponse.json(
        { ok: false, error: "LinkedIn account is not connected for this session." },
        { status: 401 }
      );
    }

    if (conn.expiresAt && Date.parse(conn.expiresAt) <= Date.now()) {
      return NextResponse.json(
        {
          ok: false,
          error: "LinkedIn access token has expired. Disconnect and reconnect your account.",
        },
        { status: 401 }
      );
    }

    if (!conn.scopes.includes("w_member_social")) {
      recordAuditLogInDb({
        category: "linkedin",
        action: "publish_blocked_missing_scope",
        status: "blocked",
        detail: "Blocked real publish: granted token does not include w_member_social scope (draft-only mode active).",
      });
      return NextResponse.json(
        {
          ok: false,
          draftOnlyMode: true,
          error:
            "Your connected LinkedIn token lacks the w_member_social scope. Enable 'Share on LinkedIn' in your LinkedIn Developer App and reconnect. Draft-only mode remains active.",
        },
        { status: 403 }
      );
    }

    const draft = getLinkedInDraftInDb(body.draftId);
    if (!draft) {
      return NextResponse.json({ ok: false, error: "LinkedIn draft not found." }, { status: 404 });
    }
    if (draft.status !== "approved") {
      return NextResponse.json(
        {
          ok: false,
          error: "Draft must be reviewed and manually approved before publishing.",
        },
        { status: 400 }
      );
    }

    const accessToken = decryptSecret(conn.accessTokenEnc);
    const commentary = formatLinkedInDraftForPublishing(draft);

    const publishRes = await publishLinkedInMemberPost({
      accessToken,
      memberSub: conn.memberSub,
      commentary,
      visibility: draft.visibility,
    });

    const now = new Date().toISOString();
    if (!publishRes.ok) {
      const failedDraft = saveLinkedInDraftInDb({
        ...draft,
        status: "failed",
        lastError: publishRes.error,
        updatedAt: now,
      });

      recordAuditLogInDb({
        category: "linkedin",
        action: "publish_post_failed",
        status: "error",
        detail: `Publish failed (${publishRes.statusCode}): ${publishRes.error}`,
      });

      return NextResponse.json(
        {
          ok: false,
          error: publishRes.error,
          statusCode: publishRes.statusCode,
          draft: failedDraft,
        },
        { status: publishRes.statusCode >= 400 ? publishRes.statusCode : 502 }
      );
    }

    const publishedDraft = saveLinkedInDraftInDb({
      ...draft,
      status: "published",
      publishedPostId: publishRes.postUrn,
      publishedPostUrl: publishRes.postUrl,
      lastError: null,
      updatedAt: now,
    });

    recordAuditLogInDb({
      category: "linkedin",
      action: "publish_post_success",
      status: "success",
      detail: `Published "${draft.title}" to LinkedIn (${publishRes.postUrn})`,
    });

    return NextResponse.json({
      ok: true,
      draft: publishedDraft,
      postUrn: publishRes.postUrn,
      postUrl: publishRes.postUrl,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to publish to LinkedIn.",
      },
      { status: 500 }
    );
  }
}
