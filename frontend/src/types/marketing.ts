export type Platform = "LinkedIn" | "Instagram" | "X" | "Facebook" | "Blog" | "Newsletter";
export type SocialGenerationTarget =
  | "LinkedIn Post"
  | "Instagram Caption"
  | "X Post"
  | "Facebook Post"
  | "Marketing Campaign Ideas";
export type SocialFeedbackRating = "excellent" | "good" | "needs_improvement";
export type ContentFormat = "Carousel" | "Thread" | "Deep Dive" | "Case Study" | "Short Post" | "Product Update";
export type PerformanceTier = "High" | "Medium" | "Low";
export type CalendarStatus = "Planned" | "Drafted" | "Approved" | "Published";
export type MemoryOpType = "Retain" | "Recall" | "Reflect";
export type MemoryCategory = "Brand Voice" | "Performance" | "Feedback" | "Strategy" | "Content History";

export interface AudienceSegment {
  id: string;
  name: string;
  role: string;
  painPoints: string[];
  preferredFormats: ContentFormat[];
}

export interface ToneSliders {
  technicalVsAccessible: number; // 0-100 (higher = more technical)
  boldVsMeasured: number;        // 0-100 (higher = more bold)
  storyVsData: number;           // 0-100 (higher = more data-driven)
  conciseVsDetailed: number;     // 0-100 (higher = more concise)
}

export interface LearnedVoiceRule {
  id: string;
  rule: string;
  source: string;
  confidence: number;
  learnedAt: string;
}

export interface BrandProfile {
  name: string;
  tagline: string;
  industry: string;
  website: string;
  mission: string;
  hindsightBankId: string;
  contentPillars: string[];
  audienceSegments: AudienceSegment[];
  tone: ToneSliders;
  preferredTerms: string[];
  bannedWords: string[];
  learnedVoiceRules: LearnedVoiceRule[];
  updatedAt: string;
}

export interface PublishedContent {
  id: string;
  title: string;
  body: string;
  platform: Platform;
  format: ContentFormat;
  pillar: string;
  publishedAt: string;
  impressions: number; // Views
  likes: number;
  comments: number;
  shares: number;
  clicks: number;
  engagementRate: number;
  performanceTier: PerformanceTier;
  ingestedToMemory: boolean;
  keyTakeaway: string;
  dataSource?: "demo" | "uploaded";
}

export interface AnalyticsRecommendationItem {
  title: string;
  platform: Platform;
  format: ContentFormat;
  topic: string;
  rationale: string;
  expectedImpact: string;
}

export interface PerformanceIntelligenceReport {
  generatedAt: string;
  usedProvider: string;
  hindsightOffline?: boolean;
  hindsightWarning?: string;
  patternsRetainedCount: number;
  audiencePreferences: string[];
  successfulTopics: string[];
  weakStrategies: string[];
  potentialGaps: string[];
  futureRecommendations: AnalyticsRecommendationItem[];
  retrievedMemories: RetrievedHindsightMemory[];
}

export interface ContentGap {
  id: string;
  pillar: string;
  severity: "High" | "Medium" | "Low";
  daysSinceLastPost: number;
  description: string;
  evidence: string;
  suggestedTopic: string;
  recommendedPlatform: Platform;
  recommendedFormat: ContentFormat;
  estimatedEngagementLift: string;
}

export interface MarketingRecommendation {
  id: string;
  title: string;
  rationale: string;
  platform: Platform;
  pillar: string;
  format: ContentFormat;
  confidence: number;
  memoriesCited: string[];
  applied: boolean;
}

export interface StrategyPlay {
  id: string;
  week: number;
  platform: Platform;
  pillar: string;
  format: ContentFormat;
  topic: string;
  hookIdea: string;
  rationale: string;
  // Full 8-field AI Content Strategy Agent output
  contentIdea: string;
  targetAudience: string;
  marketingObjective: string;
  contentFormat: string;
  suggestedKeywords: string[];
  brandVoice: string;
  reasonForRecommendation: string;
  expectedBusinessValue: string;
  repetitionJustification?: string | null;
  addedToCalendar: boolean;
}

export interface AgentWorkflowStep {
  step: number;
  name: string;
  status: "completed" | "skipped";
  summary: string;
}

export interface ContentStrategy {
  id: string;
  goal: string;
  timeframeWeeks: number;
  targetPlatforms: Platform[];
  summary: string;
  brandToneSummary?: string;
  targetAudienceSummary?: string;
  topicsAlreadyCovered?: string[];
  identifiedContentGaps?: string[];
  memoriesUsed: string[];
  retrievedMemories?: RetrievedHindsightMemory[];
  memoryMaturity?: {
    level: "Cold Start" | "Developing" | "Mature";
    recalledCount: number;
    directivesCount: number;
    postsAnalyzed: number;
    note: string;
  };
  agentSteps?: AgentWorkflowStep[];
  usedProvider?: string;
  hindsightOffline?: boolean;
  hindsightWarning?: string;
  plays: StrategyPlay[];
  createdAt: string;
}

export interface CalendarItem {
  id: string;
  date: string; // YYYY-MM-DD
  platform: Platform;
  pillar: string;
  topic: string;
  contentIdea: string;
  targetAudience: string;
  marketingObjective: string;
  format: ContentFormat;
  status: CalendarStatus;
  rationale?: string;
  draftContent?: string;
  notes?: string;
}

export type CalendarCadence = "weekly" | "monthly";

export interface MemoryItem {
  id: string;
  op: MemoryOpType;
  category: MemoryCategory;
  title: string;
  detail: string;
  confidence: number;
  source: string;
  timestamp: string;
  tags: string[];
}

export interface LearningMetricPoint {
  session: string;
  memoriesCount: number;
  acceptanceRate: number; // %
  avgEditDistance: number; // %
  voiceAlignment: number; // %
}

export interface ChatDraftPayload {
  platform: Platform;
  pillar: string;
  format: ContentFormat;
  topic: string;
  content: string;
  baselineNoMemory?: string;
  voiceScore?: number;
}

export interface ChatFeedbackState {
  action: "approved" | "edited" | "rejected";
  note?: string;
  editDistancePct?: number;
  learnedRule?: string;
  directiveCreated?: string | null;
  hindsightRetained?: boolean;
}

export interface RetrievedHindsightMemory {
  id: string;
  text: string;
  type: string;
  context?: string | null;
  tags?: string[] | null;
  documentId?: string | null;
  occurredAt?: string | null;
  score?: number | null;
}

export interface HindsightDirectiveItem {
  id: string;
  name: string;
  content: string;
  priority: number;
  is_active: boolean;
  tags?: string[];
}

export interface HindsightLiveMemoryItem {
  id: string;
  text: string;
  type?: string | null;
  context?: string;
  tags?: string[];
  document_id?: string | null;
  date?: string;
  mentioned_at?: string | null;
  metadata?: Record<string, unknown>;
}

export interface HindsightConnectionSettings {
  baseUrl: string;
  apiKey: string;
  bankId: string;
  llmProvider: "auto" | "openai" | "gemini" | "anthropic";
  llmApiKey: string;
}

export type HindsightConnectionState =
  | "connected"
  | "degraded"
  | "disconnected"
  | "reconnecting";

export interface HindsightHealthStatus {
  checking: boolean;
  connected: boolean;
  connectionState: HindsightConnectionState;
  baseUrl: string;
  bankId: string;
  version?: string;
  bankInitialized?: boolean;
  isVercelRuntime?: boolean;
  totalMemories: number;
  totalDirectives: number;
  error?: string;
}

export interface SocialGenerationResult {
  id: string;
  target: SocialGenerationTarget;
  platform: Platform;
  topic: string;
  targetAudience: string;
  objective: string;
  personalizedContent: string;
  genericBaselineContent: string;
  hashtagsOrKeywords: string[];
  brandVoiceApplied: string;
  audienceMessagingNotes: string;
  repetitionAvoidanceNote: string;
  differencesHighlighted: string[];
  retrievedMemories: RetrievedHindsightMemory[];
  activeDirectives: { id: string; name: string; content: string }[];
  missingMemories: boolean;
  hindsightOffline?: boolean;
  hindsightWarning?: string;
  usedProvider: string;
  createdAt: string;
  feedback?: {
    rating: SocialFeedbackRating;
    note?: string;
    directiveCreated?: string | null;
    retainedAt: string;
    hindsightRetained?: boolean;
  };
}

export interface RecentRetrievalEvent {
  id: string;
  timestamp: string;
  sourceModule: string;
  query: string;
  recalledCount: number;
  memories: RetrievedHindsightMemory[];
}

export interface JudgeDemoStepResult {
  step: 1 | 2 | 3 | 4;
  title: string;
  input: string;
  output: string;
  memoriesCountAtStep: number;
  directivesCountAtStep: number;
  retrievedMemories?: RetrievedHindsightMemory[];
  activeDirectives?: { id: string; name: string; content: string }[];
  usedProvider?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  isError?: boolean;
  usedProvider?: string;
  missingMemories?: boolean;
  hindsightOffline?: boolean;
  hindsightWarning?: string;
  influenceSummary?: string[];
  retrievedMemories?: RetrievedHindsightMemory[];
  activeDirectives?: { id: string; name: string; content: string }[];
  memoriesUsed?: {
    id: string;
    op: MemoryOpType;
    title: string;
    snippet: string;
  }[];
  draft?: ChatDraftPayload;
  feedback?: ChatFeedbackState;
}

export type ThemeMode = "light" | "dark";

export interface LinkedInProfileSummary {
  sub: string;
  name: string;
  givenName?: string;
  familyName?: string;
  email?: string;
  emailVerified?: boolean;
  picture?: string;
  locale?: string;
}

export interface LinkedInPermissionCheck {
  scope: string;
  granted: boolean;
  requiresLinkedInApproval: boolean;
  purpose: string;
}

export interface LinkedInConnectionStatus {
  configured: boolean;
  missingEnvVars: string[];
  connected: boolean;
  draftOnlyMode: boolean;
  canPublish: boolean;
  redirectUri: string;
  requestedScopes: string[];
  grantedScopes: string[];
  expiresAt?: string | null;
  tokenExpired?: boolean;
  connectedAt?: string | null;
  profile?: LinkedInProfileSummary | null;
  permissionChecks: LinkedInPermissionCheck[];
}

export type LinkedInDraftType = "post" | "carousel" | "article";
export type LinkedInDraftStatus = "draft" | "approved" | "published" | "failed";

export interface LinkedInDraftItem {
  id: string;
  brandId: string;
  postType: LinkedInDraftType;
  title: string;
  content: string;
  carouselSlides: string[];
  hashtags: string[];
  visibility: "PUBLIC" | "CONNECTIONS";
  status: LinkedInDraftStatus;
  approvedAt?: string | null;
  publishedPostId?: string | null;
  publishedPostUrl?: string | null;
  lastError?: string | null;
  hindsightOffline?: boolean;
  hindsightWarning?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogItem {
  id: string;
  category: "linkedin" | "hindsight" | "security" | "brand" | "content";
  action: string;
  status: "success" | "blocked" | "error" | "info";
  detail: string;
  createdAt: string;
}
