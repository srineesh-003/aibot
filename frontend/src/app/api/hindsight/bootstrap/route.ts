import { NextResponse } from "next/server";
import {
  deletePendingHindsightSyncInDb,
  getBrandById,
  listContentsInDb,
  listPendingHindsightSyncInDb,
  markContentIngestedInDb,
  recordAuditLogInDb,
} from "@/lib/db";
import {
  createHindsightClient,
  ensureMarketingBank,
  formatHindsightError,
  resolveHindsightConfig,
  retainBrandProfileToHindsight,
  retainPublishedContentToHindsight,
} from "@/lib/hindsightServer";
import { assertSameOrigin, checkRateLimit } from "@/lib/security";

export async function POST(req: Request) {
  const csrf = assertSameOrigin(req);
  if (!csrf.ok) return NextResponse.json({ ok: false, error: csrf.error }, { status: 403 });
  const rate = checkRateLimit(req, "hindsight_bootstrap", 10, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const body = (await req.json()) as {
      brandId?: string;
      bankId?: string;
    };

    const brand = getBrandById(body.brandId);
    const contents = listContentsInDb(brand.id);
    const pendingQueue = listPendingHindsightSyncInDb(brand.id);
    const config = resolveHindsightConfig(req, brand.hindsightBankId);
    if (config.configError) {
      return NextResponse.json({ ok: false, error: config.configError }, { status: 503 });
    }
    const client = createHindsightClient(config);

    await ensureMarketingBank(client, config.bankId, brand.name);
    await retainBrandProfileToHindsight(client, config.bankId, brand);

    for (const post of contents) {
      if (!post.ingestedToMemory) {
        await retainPublishedContentToHindsight(client, config.bankId, post);
        markContentIngestedInDb(post.id);
      }
    }

    let syncedPendingCount = 0;
    for (const item of pendingQueue) {
      if (item.kind === "retain" && item.payload.content) {
        await client.retain(config.bankId, item.payload.content, {
          documentId: item.payload.documentId,
          context: item.payload.context ?? "Recovered offline fallback memory",
          tags: item.payload.tags ?? ["offline_recovered"],
          timestamp: item.createdAt,
        });
      } else if (item.kind === "directive" && item.payload.name && item.payload.content) {
        await client.createDirective(
          config.bankId,
          item.payload.name,
          item.payload.content,
          {
            priority: item.payload.priority ?? 85,
            isActive: true,
            tags: item.payload.tags ?? ["offline_recovered"],
          }
        );
      }
      deletePendingHindsightSyncInDb(item.id);
      syncedPendingCount += 1;
    }

    const listRes = await client.listMemories(config.bankId, { limit: 100 });
    recordAuditLogInDb({
      category: "hindsight",
      action: "bootstrap_and_sync_recovery",
      status: "success",
      detail: `Synced brand + ${contents.length} contents + ${syncedPendingCount} offline queued items to bank "${config.bankId}"`,
    });

    return NextResponse.json({
      ok: true,
      bankId: config.bankId,
      syncedPendingCount,
      totalMemories: listRes.total ?? listRes.items.length,
    });
  } catch (err) {
    const formatted = formatHindsightError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message },
      { status: formatted.statusCode }
    );
  }
}
