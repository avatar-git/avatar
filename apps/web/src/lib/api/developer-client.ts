// ============================================
// Developer Portal API Client
// Every method tries the real endpoint first.
// If it fails, returns { available: false, reason }.
// ============================================

import type {
  Project,
  ApiKey,
  UsageMetrics,
  Webhook,
  Invoice,
} from './contracts';

const API_BASE = '/api/developer';

// --- Generic result wrapper ---

export interface ApiResult<T> {
  data: T | null;
  available: boolean;
  reason?: string;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`${API_BASE}${path}`, init);
    if (!res.ok) {
      return { data: null, available: false, reason: `API returned ${res.status}` };
    }
    const data: T = await res.json();
    return { data, available: true };
  } catch {
    return { data: null, available: false, reason: 'Developer API not connected' };
  }
}

// --- Projects ---

export function listProjects(): Promise<ApiResult<Project[]>> {
  return apiFetch<Project[]>('/projects');
}

export function getProject(id: string): Promise<ApiResult<Project>> {
  return apiFetch<Project>(`/projects/${encodeURIComponent(id)}`);
}

export function createProject(name: string): Promise<ApiResult<Project>> {
  return apiFetch<Project>('/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}

// --- API Keys ---

export function listApiKeys(): Promise<ApiResult<ApiKey[]>> {
  return apiFetch<ApiKey[]>('/api-keys');
}

export function createApiKey(name: string, projectId?: string): Promise<ApiResult<ApiKey>> {
  return apiFetch<ApiKey>('/api-keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, projectId }),
  });
}

export function revokeApiKey(id: string): Promise<ApiResult<{ success: boolean }>> {
  return apiFetch<{ success: boolean }>(`/api-keys/${encodeURIComponent(id)}/revoke`, {
    method: 'POST',
  });
}

// --- Usage ---

export interface UsageQuery {
  range: '7d' | '30d' | '90d';
  projectId?: string;
}

export function getUsage(query: UsageQuery): Promise<ApiResult<UsageMetrics>> {
  const params = new URLSearchParams({ range: query.range });
  if (query.projectId) params.set('projectId', query.projectId);
  return apiFetch<UsageMetrics>(`/usage?${params.toString()}`);
}

export interface DailyUsagePoint {
  date: string;
  avatarsCreated: number;
  apiCalls: number;
}

export function getUsageTimeseries(query: UsageQuery): Promise<ApiResult<DailyUsagePoint[]>> {
  const params = new URLSearchParams({ range: query.range });
  if (query.projectId) params.set('projectId', query.projectId);
  return apiFetch<DailyUsagePoint[]>(`/usage/timeseries?${params.toString()}`);
}

export interface LatencyPercentiles {
  p50: number;
  p95: number;
  p99: number;
}

export function getLatencyPercentiles(query: UsageQuery): Promise<ApiResult<LatencyPercentiles>> {
  const params = new URLSearchParams({ range: query.range });
  return apiFetch<LatencyPercentiles>(`/usage/latency?${params.toString()}`);
}

// --- Webhooks ---

export function listWebhooks(): Promise<ApiResult<Webhook[]>> {
  return apiFetch<Webhook[]>('/webhooks');
}

export function createWebhook(url: string, events: string[]): Promise<ApiResult<Webhook>> {
  return apiFetch<Webhook>('/webhooks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, events }),
  });
}

export function deleteWebhook(id: string): Promise<ApiResult<{ success: boolean }>> {
  return apiFetch<{ success: boolean }>(`/webhooks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function testWebhook(id: string): Promise<ApiResult<{ delivered: boolean; statusCode: number }>> {
  return apiFetch<{ delivered: boolean; statusCode: number }>(
    `/webhooks/${encodeURIComponent(id)}/test`,
    { method: 'POST' },
  );
}

export interface WebhookDelivery {
  id: string;
  webhookId: string;
  event: string;
  statusCode: number;
  success: boolean;
  timestamp: string;
}

export function listWebhookDeliveries(webhookId: string): Promise<ApiResult<WebhookDelivery[]>> {
  return apiFetch<WebhookDelivery[]>(`/webhooks/${encodeURIComponent(webhookId)}/deliveries`);
}

// --- Logs ---

export interface ApiLogEntry {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  statusCode: number;
  latencyMs: number;
  projectId?: string;
  requestBody?: string;
  responseBody?: string;
}

export interface LogsQuery {
  page?: number;
  pageSize?: number;
  status?: 'all' | '2xx' | '4xx' | '5xx';
  method?: string;
}

export function listLogs(query: LogsQuery = {}): Promise<ApiResult<{ items: ApiLogEntry[]; total: number }>> {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  if (query.status && query.status !== 'all') params.set('status', query.status);
  if (query.method) params.set('method', query.method);
  return apiFetch<{ items: ApiLogEntry[]; total: number }>(`/logs?${params.toString()}`);
}

// --- Billing ---

export interface BillingInfo {
  plan: string;
  planDisplayName: string;
  usageThisPeriod: number;
  quota: number;
  periodEnd: string;
  invoices: Invoice[];
}

export function getBilling(): Promise<ApiResult<BillingInfo>> {
  return apiFetch<BillingInfo>('/billing');
}

// --- Team ---

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'admin' | 'developer' | 'viewer';
  lastActiveAt?: string;
  avatarUrl?: string;
}

export function listTeamMembers(): Promise<ApiResult<TeamMember[]>> {
  return apiFetch<TeamMember[]>('/team');
}

export function inviteTeamMember(email: string, role: TeamMember['role']): Promise<ApiResult<TeamMember>> {
  return apiFetch<TeamMember>('/team/invite', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, role }),
  });
}

export function updateMemberRole(id: string, role: TeamMember['role']): Promise<ApiResult<TeamMember>> {
  return apiFetch<TeamMember>(`/team/${encodeURIComponent(id)}/role`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role }),
  });
}

export function removeMember(id: string): Promise<ApiResult<{ success: boolean }>> {
  return apiFetch<{ success: boolean }>(`/team/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Environments ---

export interface Environment {
  id: string;
  name: 'development' | 'staging' | 'production';
  apiBaseUrl: string;
  webhookUrl: string;
  modelVersion: string;
  apiKeyPrefix?: string;
}

export function listEnvironments(): Promise<ApiResult<Environment[]>> {
  return apiFetch<Environment[]>('/environments');
}

// --- Overview ---

export interface OverviewMetrics {
  projectCount: number;
  apiCalls30d: number;
  avgLatencyMs: number;
  successRate: number;
  recentProjects: Project[];
}

export function getOverview(): Promise<ApiResult<OverviewMetrics>> {
  return apiFetch<OverviewMetrics>('/overview');
}
