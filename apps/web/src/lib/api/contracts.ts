// ============================================
// Morphaze API Contract Types
// All domain API shapes: Studio, Developer, Admin
// ============================================

// --- Studio contracts ---

export type CaptureMethod =
  | "quick_selfie"
  | "standard_3view"
  | "ultra_360"
  | "video"
  | "live_stream"
  | "text_to_avatar";

export interface CaptureSession {
  id: string;
  mode: CaptureMethod;
  status: "created" | "uploading" | "processing" | "complete" | "failed";
  frameCount: number;
  createdAt: string;
}

export interface PipelineStage {
  name: string;
  status: "pending" | "running" | "complete" | "failed";
  durationMs?: number;
}

export interface ProcessingStatus {
  jobId: string;
  stage: string;
  progress: number;
  stages: PipelineStage[];
  metrics?: Record<string, number>;
}

export interface AvatarAsset {
  id: string;
  type: "glb" | "vrm" | "fbx";
  url: string;
  format: string;
  fileSizeBytes: number;
}

// --- Developer contracts ---

export interface Project {
  id: string;
  name: string;
  apiKeyPrefix: string;
  avatarCount: number;
  status: "active" | "suspended";
  createdAt: string;
}

export interface ApiKey {
  id: string;
  prefix: string;
  name: string;
  status: "active" | "revoked";
  createdAt: string;
  lastUsedAt?: string;
}

export interface UsageMetrics {
  period: string;
  avatarsCreated: number;
  apiCalls: number;
  avgLatencyMs: number;
  successRate: number;
  byMode: Record<string, number>;
}

export interface Webhook {
  id: string;
  url: string;
  events: string[];
  status: "active" | "disabled";
  deliverySuccessRate: number;
}

// --- Admin contracts ---

export interface Tenant {
  id: string;
  name: string;
  plan: string;
  status: "active" | "trial" | "suspended" | "churned";
  mrr: number;
  avatarCount: number;
  teamSize: number;
  riskLevel: "low" | "medium" | "high";
}

export interface TenantDetail extends Tenant {
  apiKeys: ApiKey[];
  projects: Project[];
  usage: UsageMetrics;
  billingHistory: Invoice[];
  supportTickets: SupportTicket[];
  featureAccess: Record<string, boolean>;
}

export interface Invoice {
  id: string;
  amount: number;
  currency: string;
  status: "paid" | "pending" | "failed";
  date: string;
}

export interface SupportTicket {
  id: string;
  subject: string;
  status: "open" | "in_progress" | "resolved" | "closed";
  priority: "low" | "normal" | "high" | "urgent";
  createdAt: string;
}

export interface RevenueMetrics {
  mrr: number;
  arr: number;
  growth: number;
  churnRate: number;
  expansionRevenue: number;
  atRiskAccounts: number;
}

export interface FeatureFlag {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  rolloutPercentage: number;
}

// --- Pagination ---

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface DateRange {
  start: string;
  end: string;
}

// --- Service availability ---

export interface ServiceStatus {
  available: boolean;
  reason?: string;
  dependency?: string;
}
