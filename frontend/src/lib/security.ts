import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const BANK_ID_REGEX = /^[a-z0-9][a-z0-9_-]{1,62}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const VALID_PLATFORMS = new Set([
  "LinkedIn",
  "X",
  "Instagram",
  "Facebook",
  "Blog",
  "Newsletter",
]);

const VALID_FORMATS = new Set([
  "Carousel",
  "Thread",
  "Deep Dive",
  "Case Study",
  "Short Post",
  "Product Update",
]);

const VALID_CALENDAR_STATUSES = new Set([
  "Planned",
  "Drafted",
  "Scheduled",
  "Published",
]);

// Ephemeral fallback only for dev/test when no env var is provided
let cachedMasterSecret: string | null = null;

function getMasterSecret(): string {
  const fromEnv =
    process.env.APP_SESSION_SECRET?.trim() ||
    process.env.LINKEDIN_TOKEN_ENCRYPTION_KEY?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    return fromEnv;
  }
  if (cachedMasterSecret) return cachedMasterSecret;

  const dbDir = process.env.MARKETING_MEMORY_DB_PATH?.trim()
    ? path.dirname(process.env.MARKETING_MEMORY_DB_PATH.trim())
    : process.env.VERCEL === "1"
    ? path.join("/tmp", "pulseops-data")
    : path.join(process.cwd(), "data");
  const keyFile = path.join(dbDir, ".session_secret");
  try {
    if (fs.existsSync(keyFile)) {
      const existing = fs.readFileSync(keyFile, "utf8").trim();
      if (existing.length >= 32) {
        cachedMasterSecret = existing;
        return existing;
      }
    }
    fs.mkdirSync(dbDir, { recursive: true });
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(keyFile, generated, { mode: 0o600 });
    cachedMasterSecret = generated;
    return generated;
  } catch {
    cachedMasterSecret = crypto.randomBytes(32).toString("hex");
    return cachedMasterSecret;
  }
}

function getEncryptionKey(): Buffer {
  return crypto.createHash("sha256").update(`enc:${getMasterSecret()}`).digest();
}

function getSigningKey(): Buffer {
  return crypto.createHash("sha256").update(`sig:${getMasterSecret()}`).digest();
}

export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed encrypted token payload");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const data = Buffer.from(dataB64, "base64url");
  const decipher = crypto.createDecipheriv("aes-256-gcm", getEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

// Signed HTTP-only session cookie
export const SESSION_COOKIE_NAME = "pulseops_sid";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function signSessionToken(sid: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sid, iat: Date.now(), exp: Date.now() + SESSION_TTL_MS }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningKey())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = crypto
    .createHmac("sha256", getSigningKey())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      sid?: string;
      exp?: number;
    };
    if (!parsed.sid || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed.sid;
  } catch {
    return null;
  }
}

export function parseCookieValue(req: Request, name: string): string | undefined {
  const raw = req.headers.get("cookie");
  if (!raw) return undefined;
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return undefined;
}

export function getOrCreateSessionId(req: Request): {
  sessionId: string;
  cookieHeader: string | null;
} {
  const existing = verifySessionToken(parseCookieValue(req, SESSION_COOKIE_NAME));
  if (existing) {
    return { sessionId: existing, cookieHeader: null };
  }
  const sessionId = `sess_${crypto.randomBytes(18).toString("base64url")}`;
  const signed = signSessionToken(sessionId);
  const isHttps = isHttpsRequest(req);
  const cookieHeader = `${SESSION_COOKIE_NAME}=${encodeURIComponent(
    signed
  )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${
    isHttps ? "; Secure" : ""
  }`;
  return { sessionId, cookieHeader };
}

export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto === "https") return true;
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function hashOAuthState(state: string): string {
  return crypto.createHash("sha256").update(state).digest("hex");
}

export function createSignedOAuthState(sessionId: string): {
  state: string;
  stateHash: string;
  expiresAt: number;
} {
  const nonce = crypto.randomBytes(24).toString("base64url");
  const payload = `${sessionId}.${nonce}`;
  const sig = crypto
    .createHmac("sha256", getSigningKey())
    .update(payload)
    .digest("base64url");
  const state = `${payload}.${sig}`;
  return {
    state,
    stateHash: hashOAuthState(state),
    expiresAt: Date.now() + 10 * 60 * 1000,
  };
}

export function verifySignedOAuthState(state: string, expectedSessionId: string): boolean {
  const parts = state.split(".");
  if (parts.length !== 3) return false;
  const [sid, nonce, sig] = parts;
  if (!sid || !nonce || sid !== expectedSessionId) return false;
  const expectedSig = crypto
    .createHmac("sha256", getSigningKey())
    .update(`${sid}.${nonce}`)
    .digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Same-Origin CSRF check for state-changing browser API calls
export function assertSameOrigin(req: Request): { ok: true } | { ok: false; error: string } {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return { ok: true };
  }

  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");
  const host =
    req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    req.headers.get("host");

  if (!host) return { ok: true };

  if (origin === "null") {
    return { ok: false, error: "Null Origin rejected by CSRF policy." };
  }

  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        return { ok: false, error: "Cross-origin request blocked by CSRF policy." };
      }
    } catch {
      return { ok: false, error: "Invalid Origin header." };
    }
  } else if (referer) {
    try {
      const refHost = new URL(referer).host;
      if (refHost !== host) {
        return { ok: false, error: "Cross-origin referer blocked by CSRF policy." };
      }
    } catch {
      return { ok: false, error: "Invalid Referer header." };
    }
  }

  return { ok: true };
}

// Sliding-window in-memory rate limiter
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(
  req: Request,
  bucketName: string,
  maxRequests = 40,
  windowMs = 60_000
): { ok: true } | { ok: false; retryAfterSec: number } {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const sid = verifySessionToken(parseCookieValue(req, SESSION_COOKIE_NAME)) ?? "anon";
  const clientKey = `${bucketName}:${forwarded || sid}`;

  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (rateBuckets.get(clientKey) ?? []).filter((t) => t > cutoff);

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(clientKey, timestamps);
    return { ok: false, retryAfterSec };
  }

  timestamps.push(now);
  rateBuckets.set(clientKey, timestamps);

  // Prevent unbounded growth
  if (rateBuckets.size > 2000) {
    for (const [k, list] of rateBuckets.entries()) {
      if (list.every((t) => t <= cutoff)) rateBuckets.delete(k);
    }
  }

  return { ok: true };
}

// Validation & sanitization helpers
export function isValidBankId(bankId: string): boolean {
  return BANK_ID_REGEX.test(bankId.trim());
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function isValidPlatform(val: string): boolean {
  return VALID_PLATFORMS.has(val);
}

export function isValidFormat(val: string): boolean {
  return VALID_FORMATS.has(val);
}

export function isValidCalendarStatus(val: string): boolean {
  return VALID_CALENDAR_STATUSES.has(val);
}

export function sanitizePublicError(err: unknown, fallback = "Operation failed"): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : fallback;
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/\b(hsk|sk|AQ[A-Za-z0-9_-]{8,})[A-Za-z0-9._-]*/gi, "[REDACTED_KEY]")
    .replace(/\s+at\s+\S+\s+\(.*?\)/g, "")
    .slice(0, 320);
}

export function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}
