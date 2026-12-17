import fs from "node:fs";
import path from "node:path";
import {
  INITIAL_BRAND_PROFILE,
  INITIAL_CALENDAR_ITEMS,
  INITIAL_PUBLISHED_CONTENT,
  INITIAL_RECOMMENDATIONS,
  INITIAL_STRATEGIES,
} from "@/data/mockData";
import type {
  AuditLogItem,
  BrandProfile,
  CalendarItem,
  ChatFeedbackState,
  ChatMessage,
  ContentGap,
  ContentStrategy,
  LearningMetricPoint,
  LinkedInDraftItem,
  LinkedInProfileSummary,
  MarketingRecommendation,
  PerformanceIntelligenceReport,
  Platform,
  PublishedContent,
  RecentRetrievalEvent,
  SocialGenerationResult,
} from "@/types/marketing";

interface SqliteStatement {
  run: (...args: unknown[]) => { changes?: number };
  get: (...args: unknown[]) => Record<string, unknown> | undefined;
  all: (...args: unknown[]) => Array<Record<string, unknown>>;
}

interface SqliteDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
}

export interface StoredBrandRecord extends BrandProfile {
  id: string;
}

let dbInstance: SqliteDatabase | null = null;

function getDbPath(): string {
  const configured = process.env.MARKETING_MEMORY_DB_PATH?.trim();
  if (configured) return configured;
  if (process.env.VERCEL === "1") {
    return path.join("/tmp", "pulseops-data", "marketing_memory.db");
  }
  return path.join(process.cwd(), "data", "marketing_memory.db");
}

function getDb(): SqliteDatabase {
  if (dbInstance) return dbInstance;

  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const getBuiltin = (process as unknown as {
    getBuiltinModule?: (id: string) => { DatabaseSync: new (filename: string) => SqliteDatabase };
  }).getBuiltinModule;
  const sqliteMod = getBuiltin?.("node:sqlite");
  if (!sqliteMod) {
    throw new Error("Node.js built-in node:sqlite module is unavailable (requires Node 22.5+).");
  }
  const db = new sqliteMod.DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS brands (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      industry TEXT NOT NULL,
      website TEXT NOT NULL,
      mission TEXT NOT NULL,
      hindsight_bank_id TEXT NOT NULL UNIQUE,
      content_pillars_json TEXT NOT NULL,
      audience_segments_json TEXT NOT NULL,
      tone_json TEXT NOT NULL,
      preferred_terms_json TEXT NOT NULL,
      banned_words_json TEXT NOT NULL,
      learned_voice_rules_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS published_contents (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      platform TEXT NOT NULL,
      format TEXT NOT NULL,
      pillar TEXT NOT NULL,
      published_at TEXT NOT NULL,
      impressions INTEGER NOT NULL,
      likes INTEGER NOT NULL,
      comments INTEGER NOT NULL,
      shares INTEGER NOT NULL,
      clicks INTEGER NOT NULL,
      engagement_rate REAL NOT NULL,
      performance_tier TEXT NOT NULL,
      ingested_to_memory INTEGER NOT NULL DEFAULT 0,
      key_takeaway TEXT NOT NULL,
      data_source TEXT NOT NULL DEFAULT 'uploaded'
    );

    CREATE TABLE IF NOT EXISTS calendar_items (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL,
      date TEXT NOT NULL,
      platform TEXT NOT NULL,
      pillar TEXT NOT NULL,
      topic TEXT NOT NULL,
      content_idea TEXT NOT NULL,
      target_audience TEXT NOT NULL,
      marketing_objective TEXT NOT NULL,
      format TEXT NOT NULL,
      status TEXT NOT NULL,
      rationale TEXT,
      draft_content TEXT,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS strategies (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recommendations (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL,
      payload_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      seq INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS social_generations (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      seq INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feedback_events (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL,
      source TEXT NOT NULL,
      action TEXT NOT NULL,
      edit_distance_pct REAL NOT NULL DEFAULT 0,
      note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS analytics_reports (
      brand_id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS retrieval_logs (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      seq INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS linkedin_connections (
      session_id TEXT PRIMARY KEY,
      member_sub TEXT NOT NULL,
      profile_json TEXT NOT NULL,
      scopes_json TEXT NOT NULL,
      access_token_enc TEXT NOT NULL,
      refresh_token_enc TEXT,
      expires_at TEXT,
      connected_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS linkedin_drafts (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS oauth_states (
      state_hash TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      consumed INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      action TEXT NOT NULL,
      status TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pending_hindsight_sync (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations (version, applied_at)
    VALUES (1, datetime('now')), (2, datetime('now')), (3, datetime('now'));
  `);

  dbInstance = db;
  seedDemoIfEmpty(db);
  return db;
}

export function runInTransaction<T>(fn: (db: SqliteDatabase) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn(db);
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore rollback failure
    }
    throw err;
  }
}

function seedDemoIfEmpty(db: SqliteDatabase) {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM brands").get();
  if ((row?.cnt as number) > 0) return;

  const defaultBrandId = "brand-pulseops";
  const bankId =
    process.env.HINDSIGHT_DEFAULT_BANK_ID?.trim() || "marketing-memory-pulseops";

  db.prepare(
    `INSERT INTO brands (
      id, name, tagline, industry, website, mission, hindsight_bank_id,
      content_pillars_json, audience_segments_json, tone_json,
      preferred_terms_json, banned_words_json, learned_voice_rules_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    defaultBrandId,
    INITIAL_BRAND_PROFILE.name,
    INITIAL_BRAND_PROFILE.tagline,
    INITIAL_BRAND_PROFILE.industry,
    INITIAL_BRAND_PROFILE.website,
    INITIAL_BRAND_PROFILE.mission,
    bankId,
    JSON.stringify(INITIAL_BRAND_PROFILE.contentPillars),
    JSON.stringify(INITIAL_BRAND_PROFILE.audienceSegments),
    JSON.stringify(INITIAL_BRAND_PROFILE.tone),
    JSON.stringify(INITIAL_BRAND_PROFILE.preferredTerms),
    JSON.stringify(INITIAL_BRAND_PROFILE.bannedWords),
    JSON.stringify(INITIAL_BRAND_PROFILE.learnedVoiceRules),
    INITIAL_BRAND_PROFILE.updatedAt
  );

  const insertContentStmt = db.prepare(
    `INSERT INTO published_contents (
      id, brand_id, title, body, platform, format, pillar, published_at,
      impressions, likes, comments, shares, clicks, engagement_rate,
      performance_tier, ingested_to_memory, key_takeaway, data_source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const c of INITIAL_PUBLISHED_CONTENT) {
    insertContentStmt.run(
      c.id,
      defaultBrandId,
      c.title,
      c.body,
      c.platform,
      c.format,
      c.pillar,
      c.publishedAt,
      c.impressions,
      c.likes,
      c.comments,
      c.shares,
      c.clicks,
      c.engagementRate,
      c.performanceTier,
      0,
      c.keyTakeaway,
      "demo"
    );
  }

  const insertCalStmt = db.prepare(
    `INSERT INTO calendar_items (
      id, brand_id, date, platform, pillar, topic, content_idea,
      target_audience, marketing_objective, format, status, rationale, draft_content, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const cal of INITIAL_CALENDAR_ITEMS) {
    insertCalStmt.run(
      cal.id,
      defaultBrandId,
      cal.date,
      cal.platform,
      cal.pillar,
      cal.topic,
      cal.contentIdea,
      cal.targetAudience,
      cal.marketingObjective,
      cal.format,
      cal.status,
      cal.rationale ?? null,
      cal.draftContent ?? null,
      cal.notes ?? null
    );
  }

  const insertStratStmt = db.prepare(
    `INSERT INTO strategies (id, brand_id, payload_json, created_at) VALUES (?, ?, ?, ?)`
  );
  for (const st of INITIAL_STRATEGIES) {
    insertStratStmt.run(st.id, defaultBrandId, JSON.stringify(st), st.createdAt);
  }

  const insertRecStmt = db.prepare(
    `INSERT INTO recommendations (id, brand_id, payload_json) VALUES (?, ?, ?)`
  );
  for (const rec of INITIAL_RECOMMENDATIONS) {
    insertRecStmt.run(rec.id, defaultBrandId, JSON.stringify(rec));
  }
}

export function resetDemoDatabase(): StoredBrandRecord {
  const db = getDb();
  db.exec(`
    DELETE FROM brands;
    DELETE FROM published_contents;
    DELETE FROM calendar_items;
    DELETE FROM strategies;
    DELETE FROM recommendations;
    DELETE FROM chat_messages;
    DELETE FROM social_generations;
    DELETE FROM feedback_events;
    DELETE FROM analytics_reports;
    DELETE FROM retrieval_logs;
  `);
  seedDemoIfEmpty(db);
  return listBrands()[0];
}

function rowToBrand(row: Record<string, unknown>): StoredBrandRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    tagline: String(row.tagline),
    industry: String(row.industry),
    website: String(row.website),
    mission: String(row.mission),
    hindsightBankId: String(row.hindsight_bank_id),
    contentPillars: JSON.parse(String(row.content_pillars_json)),
    audienceSegments: JSON.parse(String(row.audience_segments_json)),
    tone: JSON.parse(String(row.tone_json)),
    preferredTerms: JSON.parse(String(row.preferred_terms_json)),
    bannedWords: JSON.parse(String(row.banned_words_json)),
    learnedVoiceRules: JSON.parse(String(row.learned_voice_rules_json)),
    updatedAt: String(row.updated_at),
  };
}

export function listBrands(): StoredBrandRecord[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM brands ORDER BY rowid ASC").all();
  return rows.map(rowToBrand);
}

export function getBrandById(brandId?: string): StoredBrandRecord {
  const db = getDb();
  if (brandId) {
    const row = db
      .prepare("SELECT * FROM brands WHERE id = ? OR hindsight_bank_id = ?")
      .get(brandId, brandId);
    if (row) return rowToBrand(row);
  }
  const first = db.prepare("SELECT * FROM brands ORDER BY rowid ASC LIMIT 1").get();
  if (!first) {
    return resetDemoDatabase();
  }
  return rowToBrand(first);
}

export function createBrandInDb(
  input: Omit<BrandProfile, "hindsightBankId" | "updatedAt"> & { hindsightBankId?: string }
): StoredBrandRecord {
  const db = getDb();
  const id = `brand-${Date.now()}`;
  const slug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  const bankId =
    input.hindsightBankId?.trim() ||
    `marketing-${slug || "brand"}-${Date.now().toString().slice(-4)}`;
  const updatedAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO brands (
      id, name, tagline, industry, website, mission, hindsight_bank_id,
      content_pillars_json, audience_segments_json, tone_json,
      preferred_terms_json, banned_words_json, learned_voice_rules_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.name.trim(),
    input.tagline.trim(),
    input.industry.trim(),
    input.website?.trim() || "https://example.com",
    input.mission.trim(),
    bankId,
    JSON.stringify(input.contentPillars),
    JSON.stringify(input.audienceSegments),
    JSON.stringify(input.tone),
    JSON.stringify(input.preferredTerms),
    JSON.stringify(input.bannedWords),
    JSON.stringify(input.learnedVoiceRules ?? []),
    updatedAt
  );

  return getBrandById(id);
}

export function updateBrandInDb(
  brandId: string,
  next: BrandProfile
): StoredBrandRecord {
  const db = getDb();
  const existing = getBrandById(brandId);
  const updatedAt = new Date().toISOString();

  db.prepare(
    `UPDATE brands SET
      name = ?, tagline = ?, industry = ?, website = ?, mission = ?,
      content_pillars_json = ?, audience_segments_json = ?, tone_json = ?,
      preferred_terms_json = ?, banned_words_json = ?, learned_voice_rules_json = ?,
      updated_at = ?
    WHERE id = ?`
  ).run(
    next.name.trim(),
    next.tagline.trim(),
    next.industry.trim(),
    next.website?.trim() || existing.website,
    next.mission.trim(),
    JSON.stringify(next.contentPillars),
    JSON.stringify(next.audienceSegments),
    JSON.stringify(next.tone),
    JSON.stringify(next.preferredTerms),
    JSON.stringify(next.bannedWords),
    JSON.stringify(next.learnedVoiceRules),
    updatedAt,
    existing.id
  );

  return getBrandById(existing.id);
}

export function appendLearnedVoiceRuleInDb(
  brandId: string,
  rule: string,
  source: string,
  confidence = 0.95
): StoredBrandRecord {
  const existing = getBrandById(brandId);
  const normalized = rule.trim().toLowerCase().replace(/\s+/g, " ");
  const duplicate = existing.learnedVoiceRules.find(
    (r) => r.rule.trim().toLowerCase().replace(/\s+/g, " ") === normalized
  );
  if (duplicate) {
    // Refresh confidence/date instead of inserting redundant duplicates
    const refreshed = existing.learnedVoiceRules.map((r) =>
      r.id === duplicate.id
        ? {
            ...r,
            confidence: Math.max(r.confidence, confidence),
            learnedAt: new Date().toISOString().slice(0, 10),
          }
        : r
    );
    return updateBrandInDb(existing.id, { ...existing, learnedVoiceRules: refreshed });
  }
  const updated: BrandProfile = {
    ...existing,
    learnedVoiceRules: [
      ...existing.learnedVoiceRules,
      {
        id: `vr-${Date.now()}`,
        rule: rule.trim(),
        source,
        confidence,
        learnedAt: new Date().toISOString().slice(0, 10),
      },
    ],
  };
  return updateBrandInDb(existing.id, updated);
}

export function removeLearnedVoiceRuleInDb(
  brandId: string,
  ruleId: string
): StoredBrandRecord {
  const existing = getBrandById(brandId);
  return updateBrandInDb(existing.id, {
    ...existing,
    learnedVoiceRules: existing.learnedVoiceRules.filter((r) => r.id !== ruleId),
  });
}

// Published Content CRUD
function rowToContent(row: Record<string, unknown>): PublishedContent {
  return {
    id: String(row.id),
    title: String(row.title),
    body: String(row.body),
    platform: String(row.platform) as Platform,
    format: String(row.format) as PublishedContent["format"],
    pillar: String(row.pillar),
    publishedAt: String(row.published_at),
    impressions: Number(row.impressions),
    likes: Number(row.likes),
    comments: Number(row.comments),
    shares: Number(row.shares),
    clicks: Number(row.clicks),
    engagementRate: Number(row.engagement_rate),
    performanceTier: String(row.performance_tier) as PublishedContent["performanceTier"],
    ingestedToMemory: Boolean(row.ingested_to_memory),
    keyTakeaway: String(row.key_takeaway),
    dataSource: (String(row.data_source) as "demo" | "uploaded") || "uploaded",
  };
}

export function listContentsInDb(brandId: string): PublishedContent[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT * FROM published_contents WHERE brand_id = ? ORDER BY published_at DESC, rowid DESC"
    )
    .all(brandId);
  return rows.map(rowToContent);
}

export function insertContentsInDb(
  brandId: string,
  items: Array<
    Omit<PublishedContent, "id" | "engagementRate" | "performanceTier" | "ingestedToMemory">
  >,
  ingestedToMemory = false
): PublishedContent[] {
  return runInTransaction((db) => {
    const stmt = db.prepare(
      `INSERT INTO published_contents (
        id, brand_id, title, body, platform, format, pillar, published_at,
        impressions, likes, comments, shares, clicks, engagement_rate,
        performance_tier, ingested_to_memory, key_takeaway, data_source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const created: PublishedContent[] = [];
    items.forEach((item, idx) => {
      const totalInteractions =
        item.likes + item.comments * 2 + item.shares * 2.5 + item.clicks * 0.5;
      const engagementRate =
        item.impressions > 0
          ? Number(((totalInteractions / item.impressions) * 100).toFixed(2))
          : 0;
      const performanceTier =
        engagementRate >= 4.5 ? "High" : engagementRate >= 2.5 ? "Medium" : "Low";
      const id = `cnt-${Date.now()}-${idx}`;
      const dataSource = item.dataSource ?? "uploaded";

      stmt.run(
        id,
        brandId,
        item.title,
        item.body,
        item.platform,
        item.format,
        item.pillar,
        item.publishedAt,
        item.impressions,
        item.likes,
        item.comments,
        item.shares,
        item.clicks,
        engagementRate,
        performanceTier,
        ingestedToMemory ? 1 : 0,
        item.keyTakeaway,
        dataSource
      );

      created.push({
        ...item,
        id,
        engagementRate,
        performanceTier,
        ingestedToMemory,
        dataSource,
      });
    });

    return created;
  });
}

export function markContentIngestedInDb(id: string) {
  const db = getDb();
  db.prepare("UPDATE published_contents SET ingested_to_memory = 1 WHERE id = ?").run(id);
}

export function updateContentInDb(
  id: string,
  patch: Partial<
    Pick<
      PublishedContent,
      | "title"
      | "body"
      | "platform"
      | "format"
      | "pillar"
      | "publishedAt"
      | "impressions"
      | "likes"
      | "comments"
      | "shares"
      | "clicks"
      | "keyTakeaway"
    >
  >
): PublishedContent | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM published_contents WHERE id = ?").get(id);
  if (!row) return null;
  const existing = rowToContent(row);
  const merged = { ...existing, ...patch };

  const totalInteractions =
    merged.likes + merged.comments * 2 + merged.shares * 2.5 + merged.clicks * 0.5;
  const engagementRate =
    merged.impressions > 0
      ? Number(((totalInteractions / merged.impressions) * 100).toFixed(2))
      : 0;
  const performanceTier: PublishedContent["performanceTier"] =
    engagementRate >= 4.5 ? "High" : engagementRate >= 2.5 ? "Medium" : "Low";

  db.prepare(
    `UPDATE published_contents SET
      title = ?, body = ?, platform = ?, format = ?, pillar = ?, published_at = ?,
      impressions = ?, likes = ?, comments = ?, shares = ?, clicks = ?,
      engagement_rate = ?, performance_tier = ?, key_takeaway = ?
     WHERE id = ?`
  ).run(
    merged.title,
    merged.body,
    merged.platform,
    merged.format,
    merged.pillar,
    merged.publishedAt,
    merged.impressions,
    merged.likes,
    merged.comments,
    merged.shares,
    merged.clicks,
    engagementRate,
    performanceTier,
    merged.keyTakeaway,
    id
  );

  const updatedRow = db.prepare("SELECT * FROM published_contents WHERE id = ?").get(id);
  return updatedRow ? rowToContent(updatedRow) : null;
}

export function deleteContentInDb(id: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM published_contents WHERE id = ?").run(id);
  return (res.changes ?? 0) > 0;
}

export function hasDuplicateCalendarItemInDb(
  brandId: string,
  date: string,
  platform: Platform,
  topic: string
): boolean {
  const db = getDb();
  const normTopic = topic.trim().toLowerCase();
  const rows = db
    .prepare(
      "SELECT topic FROM calendar_items WHERE brand_id = ? AND date = ? AND platform = ?"
    )
    .all(brandId, date, platform);
  return rows.some((r) => String(r.topic).trim().toLowerCase() === normTopic);
}

// Calendar CRUD
function rowToCalendar(row: Record<string, unknown>): CalendarItem {
  return {
    id: String(row.id),
    date: String(row.date),
    platform: String(row.platform) as Platform,
    pillar: String(row.pillar),
    topic: String(row.topic),
    contentIdea: String(row.content_idea),
    targetAudience: String(row.target_audience),
    marketingObjective: String(row.marketing_objective),
    format: String(row.format) as CalendarItem["format"],
    status: String(row.status) as CalendarItem["status"],
    rationale: row.rationale ? String(row.rationale) : undefined,
    draftContent: row.draft_content ? String(row.draft_content) : undefined,
    notes: row.notes ? String(row.notes) : undefined,
  };
}

export function listCalendarInDb(brandId: string): CalendarItem[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM calendar_items WHERE brand_id = ? ORDER BY date ASC, rowid ASC")
    .all(brandId);
  return rows.map(rowToCalendar);
}

export function insertCalendarItemInDb(
  brandId: string,
  item: Omit<CalendarItem, "id"> & { id?: string }
): CalendarItem {
  const db = getDb();
  const id = item.id || `cal-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  db.prepare(
    `INSERT INTO calendar_items (
      id, brand_id, date, platform, pillar, topic, content_idea,
      target_audience, marketing_objective, format, status, rationale, draft_content, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    brandId,
    item.date,
    item.platform,
    item.pillar,
    item.topic,
    item.contentIdea,
    item.targetAudience,
    item.marketingObjective,
    item.format,
    item.status,
    item.rationale ?? null,
    item.draftContent ?? null,
    item.notes ?? null
  );
  const row = db.prepare("SELECT * FROM calendar_items WHERE id = ?").get(id);
  return rowToCalendar(row!);
}

export function replacePlannedCalendarItemsInDb(
  brandId: string,
  newItems: CalendarItem[],
  replacePlanned: boolean
): CalendarItem[] {
  return runInTransaction((db) => {
    if (replacePlanned) {
      db.prepare(
        "DELETE FROM calendar_items WHERE brand_id = ? AND status = 'Planned'"
      ).run(brandId);
    }
    const inserted: CalendarItem[] = [];
    for (const item of newItems) {
      const id = item.id || `cal-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      db.prepare(
        `INSERT INTO calendar_items (
          id, brand_id, date, platform, pillar, topic, content_idea,
          target_audience, marketing_objective, format, status, rationale, draft_content, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        brandId,
        item.date,
        item.platform,
        item.pillar,
        item.topic,
        item.contentIdea,
        item.targetAudience,
        item.marketingObjective,
        item.format,
        item.status,
        item.rationale ?? null,
        item.draftContent ?? null,
        item.notes ?? null
      );
      const row = db.prepare("SELECT * FROM calendar_items WHERE id = ?").get(id);
      if (row) inserted.push(rowToCalendar(row));
    }
    return inserted;
  });
}

export function updateCalendarItemInDb(
  id: string,
  patch: Partial<CalendarItem>
): CalendarItem | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM calendar_items WHERE id = ?").get(id);
  if (!row) return null;
  const existing = rowToCalendar(row);
  const next: CalendarItem = { ...existing, ...patch, id };

  db.prepare(
    `UPDATE calendar_items SET
      date = ?, platform = ?, pillar = ?, topic = ?, content_idea = ?,
      target_audience = ?, marketing_objective = ?, format = ?, status = ?,
      rationale = ?, draft_content = ?, notes = ?
    WHERE id = ?`
  ).run(
    next.date,
    next.platform,
    next.pillar,
    next.topic,
    next.contentIdea,
    next.targetAudience,
    next.marketingObjective,
    next.format,
    next.status,
    next.rationale ?? null,
    next.draftContent ?? null,
    next.notes ?? null,
    id
  );
  return next;
}

export function deleteCalendarItemInDb(id: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM calendar_items WHERE id = ?").run(id);
  return (res.changes ?? 0) > 0;
}

// Strategies
export function listStrategiesInDb(brandId: string): ContentStrategy[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT payload_json FROM strategies WHERE brand_id = ? ORDER BY rowid DESC")
    .all(brandId);
  return rows.map((r) => JSON.parse(String(r.payload_json)) as ContentStrategy);
}

export function insertStrategyInDb(brandId: string, strategy: ContentStrategy) {
  const db = getDb();
  db.prepare(
    "INSERT INTO strategies (id, brand_id, payload_json, created_at) VALUES (?, ?, ?, ?)"
  ).run(strategy.id, brandId, JSON.stringify(strategy), strategy.createdAt);
}

export function markStrategyPlayAddedInDb(
  strategyId: string,
  playId: string
): ContentStrategy | null {
  const db = getDb();
  const row = db
    .prepare("SELECT brand_id, payload_json FROM strategies WHERE id = ?")
    .get(strategyId);
  if (!row) return null;
  const strat = JSON.parse(String(row.payload_json)) as ContentStrategy;
  const updated: ContentStrategy = {
    ...strat,
    plays: strat.plays.map((p) =>
      p.id === playId ? { ...p, addedToCalendar: true } : p
    ),
  };
  db.prepare("UPDATE strategies SET payload_json = ? WHERE id = ?").run(
    JSON.stringify(updated),
    strategyId
  );
  return updated;
}

// Recommendations
export function listRecommendationsInDb(brandId: string): MarketingRecommendation[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT payload_json FROM recommendations WHERE brand_id = ? ORDER BY rowid ASC")
    .all(brandId);
  return rows.map((r) => JSON.parse(String(r.payload_json)) as MarketingRecommendation);
}

export function applyRecommendationInDb(
  brandId: string,
  recId: string
): { recommendation: MarketingRecommendation; calendarItem: CalendarItem } | null {
  return runInTransaction((db) => {
    const row = db
      .prepare("SELECT payload_json FROM recommendations WHERE id = ? AND brand_id = ?")
      .get(recId, brandId);
    if (!row) return null;
    const rec = JSON.parse(String(row.payload_json)) as MarketingRecommendation;
    const updated: MarketingRecommendation = { ...rec, applied: true };
    db.prepare("UPDATE recommendations SET payload_json = ? WHERE id = ?").run(
      JSON.stringify(updated),
      recId
    );
    const brand = getBrandById(brandId);
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + 3);
    const calId = `cal-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const calDate = nextDate.toISOString().slice(0, 10);
    db.prepare(
      `INSERT INTO calendar_items (
        id, brand_id, date, platform, pillar, topic, content_idea,
        target_audience, marketing_objective, format, status, rationale
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      calId,
      brandId,
      calDate,
      rec.platform,
      rec.pillar,
      rec.title,
      rec.rationale,
      brand.audienceSegments[0]?.name ?? "Target Decision Makers",
      "Execute Hindsight-backed recommendation",
      rec.format,
      "Planned",
      rec.rationale
    );
    const calRow = db.prepare("SELECT * FROM calendar_items WHERE id = ?").get(calId);
    return { recommendation: updated, calendarItem: rowToCalendar(calRow!) };
  });
}

// Chat Messages
export function listChatMessagesInDb(brandId: string): ChatMessage[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT payload_json FROM chat_messages WHERE brand_id = ? ORDER BY seq ASC")
    .all(brandId);
  return rows.map((r) => JSON.parse(String(r.payload_json)) as ChatMessage);
}

export function insertChatMessageInDb(brandId: string, msg: ChatMessage) {
  const db = getDb();
  const row = db
    .prepare("SELECT COALESCE(MAX(seq), 0) as max_seq FROM chat_messages WHERE brand_id = ?")
    .get(brandId);
  const seq = Number(row?.max_seq ?? 0) + 1;
  db.prepare(
    "INSERT INTO chat_messages (id, brand_id, payload_json, seq) VALUES (?, ?, ?, ?)"
  ).run(msg.id, brandId, JSON.stringify(msg), seq);
}

export function updateChatMessageFeedbackInDb(
  msgId: string,
  feedback: ChatFeedbackState,
  editedContent?: string
): ChatMessage | null {
  const db = getDb();
  const row = db
    .prepare("SELECT payload_json FROM chat_messages WHERE id = ?")
    .get(msgId);
  if (!row) return null;
  const msg = JSON.parse(String(row.payload_json)) as ChatMessage;
  const updated: ChatMessage = {
    ...msg,
    draft:
      editedContent && msg.draft
        ? { ...msg.draft, content: editedContent }
        : msg.draft,
    feedback,
  };
  db.prepare("UPDATE chat_messages SET payload_json = ? WHERE id = ?").run(
    JSON.stringify(updated),
    msgId
  );
  return updated;
}

export function clearChatMessagesInDb(brandId: string) {
  const db = getDb();
  db.prepare("DELETE FROM chat_messages WHERE brand_id = ?").run(brandId);
}

// Social Generations
export function listSocialGenerationsInDb(brandId: string): SocialGenerationResult[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT payload_json FROM social_generations WHERE brand_id = ? ORDER BY seq DESC"
    )
    .all(brandId);
  return rows.map((r) => JSON.parse(String(r.payload_json)) as SocialGenerationResult);
}

export function insertSocialGenerationInDb(
  brandId: string,
  gen: SocialGenerationResult
) {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT COALESCE(MAX(seq), 0) as max_seq FROM social_generations WHERE brand_id = ?"
    )
    .get(brandId);
  const seq = Number(row?.max_seq ?? 0) + 1;
  db.prepare(
    "INSERT INTO social_generations (id, brand_id, payload_json, seq) VALUES (?, ?, ?, ?)"
  ).run(gen.id, brandId, JSON.stringify(gen), seq);
}

export function updateSocialGenerationFeedbackInDb(
  genId: string,
  feedback: SocialGenerationResult["feedback"]
): SocialGenerationResult | null {
  const db = getDb();
  const row = db
    .prepare("SELECT payload_json FROM social_generations WHERE id = ?")
    .get(genId);
  if (!row) return null;
  const gen = JSON.parse(String(row.payload_json)) as SocialGenerationResult;
  const updated: SocialGenerationResult = { ...gen, feedback };
  db.prepare("UPDATE social_generations SET payload_json = ? WHERE id = ?").run(
    JSON.stringify(updated),
    genId
  );
  return updated;
}

// Feedback Events & Learning Curve
export function insertFeedbackEventInDb(
  brandId: string,
  ev: {
    source: string;
    action: string;
    editDistancePct: number;
    note?: string;
  }
) {
  const db = getDb();
  db.prepare(
    `INSERT INTO feedback_events (id, brand_id, source, action, edit_distance_pct, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `fb-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    brandId,
    ev.source,
    ev.action,
    ev.editDistancePct,
    ev.note ?? null,
    new Date().toISOString()
  );
}

export function computeLearningCurveFromDb(
  brandId: string,
  liveMemoriesCount: number,
  liveDirectivesCount = 0,
  hindsightConnected = false
): LearningMetricPoint[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT action, edit_distance_pct, created_at FROM feedback_events WHERE brand_id = ? ORDER BY rowid ASC"
    )
    .all(brandId);

  const brand = getBrandById(brandId);
  const rulesCount = brand.learnedVoiceRules.length;

  // Never fabricate learning percentages when Hindsight is offline or no real feedback exists
  if (!hindsightConnected && rows.length === 0) {
    return [];
  }

  if (rows.length === 0) {
    return [
      {
        session: "Baseline (Live Bank)",
        memoriesCount: liveMemoriesCount,
        acceptanceRate: 0,
        avgEditDistance: 0,
        voiceAlignment:
          liveMemoriesCount > 0 || liveDirectivesCount > 0
            ? Math.min(100, liveMemoriesCount * 5 + liveDirectivesCount * 10)
            : 0,
      },
    ];
  }

  // Group real feedback events chronologically into cumulative points (up to 5 points)
  const points: LearningMetricPoint[] = [];
  let posSoFar = 0;
  let editSumSoFar = 0;

  rows.forEach((r, idx) => {
    const action = String(r.action);
    if (["approved", "excellent", "good", "preference"].includes(action)) {
      posSoFar += 1;
    }
    editSumSoFar += Number(r.edit_distance_pct ?? 0);

    const count = idx + 1;
    const acceptance = Math.round((posSoFar / count) * 100);
    const avgEdit = Math.round(editSumSoFar / count);
    const voiceAlign = Math.min(
      99,
      Math.round(
        Math.min(40, liveMemoriesCount * 4) +
          Math.min(30, liveDirectivesCount * 8 + rulesCount * 5) +
          acceptance * 0.3
      )
    );

    points.push({
      session: `Feedback #${count}`,
      memoriesCount: liveMemoriesCount,
      acceptanceRate: acceptance,
      avgEditDistance: avgEdit,
      voiceAlignment: voiceAlign,
    });
  });

  return points.slice(-6);
}

// Analytics Reports
export function saveAnalyticsReportInDb(
  brandId: string,
  report: PerformanceIntelligenceReport
) {
  const db = getDb();
  db.prepare(
    `INSERT INTO analytics_reports (brand_id, payload_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(brand_id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`
  ).run(brandId, JSON.stringify(report), new Date().toISOString());
}

export function getAnalyticsReportInDb(
  brandId: string
): PerformanceIntelligenceReport | null {
  const db = getDb();
  const row = db
    .prepare("SELECT payload_json FROM analytics_reports WHERE brand_id = ?")
    .get(brandId);
  if (!row) return null;
  return JSON.parse(String(row.payload_json)) as PerformanceIntelligenceReport;
}

// Retrieval Logs
export function insertRetrievalLogInDb(brandId: string, ev: RecentRetrievalEvent) {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT COALESCE(MAX(seq), 0) as max_seq FROM retrieval_logs WHERE brand_id = ?"
    )
    .get(brandId);
  const seq = Number(row?.max_seq ?? 0) + 1;
  db.prepare(
    "INSERT INTO retrieval_logs (id, brand_id, payload_json, seq) VALUES (?, ?, ?, ?)"
  ).run(ev.id, brandId, JSON.stringify(ev), seq);
}

export function listRetrievalLogsInDb(brandId: string): RecentRetrievalEvent[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT payload_json FROM retrieval_logs WHERE brand_id = ? ORDER BY seq DESC LIMIT 25"
    )
    .all(brandId);
  return rows.map((r) => JSON.parse(String(r.payload_json)) as RecentRetrievalEvent);
}

// Dynamic Content Gaps computed from actual SQLite contents + brand pillars
export function computeDynamicGapsFromDb(brandId: string): ContentGap[] {
  const brand = getBrandById(brandId);
  const contents = listContentsInDb(brandId);
  const nowMs = Date.now();

  const gaps: ContentGap[] = brand.contentPillars
    .map((pillar, idx) => {
      const matching = contents.filter((c) => c.pillar === pillar);
      const latestMs = matching
        .map((m) => Date.parse(m.publishedAt))
        .filter((t) => !Number.isNaN(t))
        .sort((a, b) => b - a)[0];
      const daysSince = latestMs
        ? Math.max(0, Math.round((nowMs - latestMs) / 86400000))
        : 60;
      const avgEng =
        matching.length > 0
          ? Number(
              (matching.reduce((s, m) => s + m.engagementRate, 0) / matching.length).toFixed(2)
            )
          : 0;

      return {
        id: `gap-dyn-${idx}`,
        pillar,
        severity: (matching.length === 0 || daysSince >= 25
          ? "High"
          : daysSince >= 12
          ? "Medium"
          : "Low") as ContentGap["severity"],
        daysSinceLastPost: daysSince,
        description:
          matching.length === 0
            ? `No published posts under "${pillar}" yet despite being a core brand pillar.`
            : `${matching.length} post(s) logged (${avgEng}% avg engagement), last published ${daysSince} day(s) ago.`,
        evidence:
          matching.length > 0
            ? `Latest post "${matching[0].title}" achieved ${matching[0].engagementRate}% engagement.`
            : `Target audience "${brand.audienceSegments[0]?.name ?? "ICPs"}" lacks coverage in this pillar.`,
        suggestedTopic: `${pillar}: Production benchmark & architectural walkthrough for ${brand.name}`,
        recommendedPlatform: (idx % 2 === 0 ? "LinkedIn" : "X") as Platform,
        recommendedFormat: idx % 2 === 0 ? ("Carousel" as const) : ("Thread" as const),
        estimatedEngagementLift: avgEng >= 4 ? "+32% ICP engagement" : "+25% topic coverage",
      };
    })
    .filter((g) => g.severity !== "Low")
    .sort((a, b) => b.daysSinceLastPost - a.daysSinceLastPost);

  return gaps.slice(0, 4);
}

// OAuth States (CSRF + Replay protection)
export function storeOAuthStateInDb(
  stateHash: string,
  sessionId: string,
  expiresAt: number
) {
  const db = getDb();
  // Clean up expired states
  db.prepare("DELETE FROM oauth_states WHERE expires_at < ? OR consumed = 1").run(
    Date.now()
  );
  db.prepare(
    "INSERT OR REPLACE INTO oauth_states (state_hash, session_id, expires_at, consumed) VALUES (?, ?, ?, 0)"
  ).run(stateHash, sessionId, expiresAt);
}

export function consumeOAuthStateInDb(
  stateHash: string,
  sessionId: string
): boolean {
  return runInTransaction((db) => {
    const row = db
      .prepare(
        "SELECT session_id, expires_at, consumed FROM oauth_states WHERE state_hash = ?"
      )
      .get(stateHash);
    if (!row) return false;
    if (Number(row.consumed) !== 0) return false;
    if (String(row.session_id) !== sessionId) return false;
    if (Date.now() > Number(row.expires_at)) return false;
    const upd = db
      .prepare("UPDATE oauth_states SET consumed = 1 WHERE state_hash = ? AND consumed = 0")
      .run(stateHash);
    return (upd.changes ?? 0) > 0;
  });
}

// Encrypted LinkedIn Connection Vault
export interface StoredLinkedInConnection {
  sessionId: string;
  memberSub: string;
  profile: LinkedInProfileSummary;
  scopes: string[];
  accessTokenEnc: string;
  refreshTokenEnc: string | null;
  expiresAt: string | null;
  connectedAt: string;
  updatedAt: string;
}

export function saveLinkedInConnectionInDb(conn: StoredLinkedInConnection) {
  const db = getDb();
  db.prepare(
    `INSERT INTO linkedin_connections (
      session_id, member_sub, profile_json, scopes_json,
      access_token_enc, refresh_token_enc, expires_at, connected_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(session_id) DO UPDATE SET
      member_sub = excluded.member_sub,
      profile_json = excluded.profile_json,
      scopes_json = excluded.scopes_json,
      access_token_enc = excluded.access_token_enc,
      refresh_token_enc = excluded.refresh_token_enc,
      expires_at = excluded.expires_at,
      updated_at = excluded.updated_at`
  ).run(
    conn.sessionId,
    conn.memberSub,
    JSON.stringify(conn.profile),
    JSON.stringify(conn.scopes),
    conn.accessTokenEnc,
    conn.refreshTokenEnc,
    conn.expiresAt,
    conn.connectedAt,
    conn.updatedAt
  );
}

export function getLinkedInConnectionInDb(
  sessionId: string
): StoredLinkedInConnection | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM linkedin_connections WHERE session_id = ?")
    .get(sessionId);
  if (!row) return null;
  return {
    sessionId: String(row.session_id),
    memberSub: String(row.member_sub),
    profile: JSON.parse(String(row.profile_json)) as LinkedInProfileSummary,
    scopes: JSON.parse(String(row.scopes_json)) as string[],
    accessTokenEnc: String(row.access_token_enc),
    refreshTokenEnc: row.refresh_token_enc ? String(row.refresh_token_enc) : null,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    connectedAt: String(row.connected_at),
    updatedAt: String(row.updated_at),
  };
}

export function deleteLinkedInConnectionInDb(sessionId: string): boolean {
  const db = getDb();
  const res = db
    .prepare("DELETE FROM linkedin_connections WHERE session_id = ?")
    .run(sessionId);
  return (res.changes ?? 0) > 0;
}

// LinkedIn Drafts CRUD
export function listLinkedInDraftsInDb(brandId: string): LinkedInDraftItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT payload_json FROM linkedin_drafts WHERE brand_id = ? ORDER BY updated_at DESC"
    )
    .all(brandId);
  return rows.map((r) => JSON.parse(String(r.payload_json)) as LinkedInDraftItem);
}

export function saveLinkedInDraftInDb(draft: LinkedInDraftItem): LinkedInDraftItem {
  const db = getDb();
  db.prepare(
    `INSERT INTO linkedin_drafts (id, brand_id, payload_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`
  ).run(draft.id, draft.brandId, JSON.stringify(draft), draft.createdAt, draft.updatedAt);
  return draft;
}

export function getLinkedInDraftInDb(id: string): LinkedInDraftItem | null {
  const db = getDb();
  const row = db
    .prepare("SELECT payload_json FROM linkedin_drafts WHERE id = ?")
    .get(id);
  if (!row) return null;
  return JSON.parse(String(row.payload_json)) as LinkedInDraftItem;
}

export function deleteLinkedInDraftInDb(id: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM linkedin_drafts WHERE id = ?").run(id);
  return (res.changes ?? 0) > 0;
}

// Security & Integration Audit Logs
export function recordAuditLogInDb(entry: {
  category: AuditLogItem["category"];
  action: string;
  status: AuditLogItem["status"];
  detail: string;
}) {
  try {
    const db = getDb();
    const id = `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const createdAt = new Date().toISOString();
    db.prepare(
      "INSERT INTO audit_logs (id, category, action, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, entry.category, entry.action, entry.status, entry.detail.slice(0, 400), createdAt);
  } catch {
    // Audit logging should never crash primary operations
  }
}

export function listAuditLogsInDb(category?: AuditLogItem["category"], limit = 50): AuditLogItem[] {
  const db = getDb();
  const rows = category
    ? db
        .prepare("SELECT * FROM audit_logs WHERE category = ? ORDER BY created_at DESC LIMIT ?")
        .all(category, limit)
    : db
        .prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?")
        .all(limit);
  return rows.map((r) => ({
    id: String(r.id),
    category: String(r.category) as AuditLogItem["category"],
    action: String(r.action),
    status: String(r.status) as AuditLogItem["status"],
    detail: String(r.detail),
    createdAt: String(r.created_at),
  }));
}

// Offline -> Online Recovery Queue for Hindsight
export interface PendingHindsightSyncItem {
  id: string;
  brandId: string;
  kind: "retain" | "directive";
  payload: {
    content?: string;
    context?: string;
    tags?: string[];
    documentId?: string;
    name?: string;
    priority?: number;
  };
  createdAt: string;
}

export function enqueuePendingHindsightSyncInDb(
  brandId: string,
  kind: PendingHindsightSyncItem["kind"],
  payload: PendingHindsightSyncItem["payload"]
) {
  const db = getDb();
  const id = `sync-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  db.prepare(
    "INSERT INTO pending_hindsight_sync (id, brand_id, kind, payload_json, created_at) VALUES (?, ?, ?, ?, ?)"
  ).run(id, brandId, kind, JSON.stringify(payload), new Date().toISOString());
}

export function listPendingHindsightSyncInDb(
  brandId: string
): PendingHindsightSyncItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT * FROM pending_hindsight_sync WHERE brand_id = ? ORDER BY rowid ASC"
    )
    .all(brandId);
  return rows.map((r) => ({
    id: String(r.id),
    brandId: String(r.brand_id),
    kind: String(r.kind) as PendingHindsightSyncItem["kind"],
    payload: JSON.parse(String(r.payload_json)) as PendingHindsightSyncItem["payload"],
    createdAt: String(r.created_at),
  }));
}

export function deletePendingHindsightSyncInDb(id: string) {
  const db = getDb();
  db.prepare("DELETE FROM pending_hindsight_sync WHERE id = ?").run(id);
}
