// ============================================
// Admin API Client
// Pattern: typed methods, try/catch, returns { data, available, reason }
// ============================================

import type {
  Tenant,
  TenantDetail,
  RevenueMetrics,
  SupportTicket,
  FeatureFlag,
  PaginatedResult,
  DateRange,
} from './contracts';

const API_BASE = '/api/admin';

interface ApiResponse<T> {
  data: T | null;
  available: boolean;
  reason?: string;
}

async function request<T>(path: string, options?: RequestInit): Promise<ApiResponse<T>> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    if (!res.ok) {
      return { data: null, available: false, reason: `HTTP ${res.status}: ${res.statusText}` };
    }
    const data = await res.json();
    return { data, available: true };
  } catch {
    return { data: null, available: false, reason: 'Admin API is not connected' };
  }
}

// --- Tenants ---

export async function listTenants(
  page = 1,
  filter?: string,
): Promise<ApiResponse<PaginatedResult<Tenant>>> {
  const params = new URLSearchParams({ page: String(page) });
  if (filter) params.set('filter', filter);
  return request(`/tenants?${params}`);
}

export async function getTenant(id: string): Promise<ApiResponse<TenantDetail>> {
  return request(`/tenants/${id}`);
}

export async function suspendTenant(id: string): Promise<ApiResponse<{ ok: boolean }>> {
  return request(`/tenants/${id}/suspend`, { method: 'POST' });
}

export async function unsuspendTenant(id: string): Promise<ApiResponse<{ ok: boolean }>> {
  return request(`/tenants/${id}/unsuspend`, { method: 'POST' });
}

// --- Revenue ---

export async function getRevenue(range?: DateRange): Promise<ApiResponse<RevenueMetrics>> {
  const params = range
    ? new URLSearchParams({ start: range.start, end: range.end })
    : new URLSearchParams();
  return request(`/revenue?${params}`);
}

export interface RevenueTrend {
  month: string;
  mrr: number;
}

export async function getRevenueTrend(months?: number): Promise<ApiResponse<RevenueTrend[]>> {
  const params = months ? new URLSearchParams({ months: String(months) }) : new URLSearchParams();
  return request(`/revenue/trend?${params}`);
}

export interface TopAccount {
  tenantId: string;
  name: string;
  plan: string;
  mrr: number;
}

export async function getTopAccounts(limit = 10): Promise<ApiResponse<TopAccount[]>> {
  return request(`/revenue/top-accounts?limit=${limit}`);
}

// --- Support ---

export async function listSupportTickets(
  status?: string,
  page = 1,
): Promise<ApiResponse<PaginatedResult<SupportTicket & { tenantName: string }>>> {
  const params = new URLSearchParams({ page: String(page) });
  if (status) params.set('status', status);
  return request(`/support?${params}`);
}

export async function updateTicketStatus(
  id: string,
  status: SupportTicket['status'],
): Promise<ApiResponse<{ ok: boolean }>> {
  return request(`/support/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

// --- Feature Flags ---

export async function listFeatureFlags(): Promise<ApiResponse<FeatureFlag[]>> {
  return request('/feature-flags');
}

export async function toggleFeatureFlag(
  id: string,
  enabled: boolean,
): Promise<ApiResponse<FeatureFlag>> {
  return request(`/feature-flags/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  });
}

export async function updateFlagRollout(
  id: string,
  rolloutPercentage: number,
): Promise<ApiResponse<FeatureFlag>> {
  return request(`/feature-flags/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ rolloutPercentage }),
  });
}

// --- Audit Log ---

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  resource: string;
  details: string;
}

export async function getAuditLog(
  page = 1,
  filter?: string,
): Promise<ApiResponse<PaginatedResult<AuditEntry>>> {
  const params = new URLSearchParams({ page: String(page) });
  if (filter) params.set('filter', filter);
  return request(`/audit?${params}`);
}

// --- Platform Config ---

export interface ConfigGroup {
  name: string;
  description: string;
  entries: ConfigEntry[];
}

export interface ConfigEntry {
  key: string;
  value: string;
  type: 'string' | 'number' | 'boolean';
  description: string;
  updatedAt: string;
}

export async function getPlatformConfig(): Promise<ApiResponse<ConfigGroup[]>> {
  return request('/config');
}

export async function updateConfigEntry(
  group: string,
  key: string,
  value: string,
): Promise<ApiResponse<{ ok: boolean }>> {
  return request('/config', {
    method: 'PATCH',
    body: JSON.stringify({ group, key, value }),
  });
}

// --- Users ---

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  tenantName: string;
  tenantId: string;
  role: 'owner' | 'admin' | 'member' | 'viewer';
  status: 'active' | 'disabled';
  lastActiveAt: string;
}

export async function listUsers(
  page = 1,
  filter?: string,
): Promise<ApiResponse<PaginatedResult<AdminUser>>> {
  const params = new URLSearchParams({ page: String(page) });
  if (filter) params.set('filter', filter);
  return request(`/users?${params}`);
}

export async function toggleUserStatus(
  id: string,
  status: 'active' | 'disabled',
): Promise<ApiResponse<{ ok: boolean }>> {
  return request(`/users/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

// --- Moderation / Reviews ---

export interface ModerationItem {
  id: string;
  avatarThumbnailUrl: string;
  tenantName: string;
  tenantId: string;
  submittedAt: string;
  flags: string[];
  status: 'pending' | 'approved' | 'rejected' | 'escalated';
}

export async function listModerationQueue(
  page = 1,
  flagType?: string,
): Promise<ApiResponse<PaginatedResult<ModerationItem>>> {
  const params = new URLSearchParams({ page: String(page) });
  if (flagType) params.set('flagType', flagType);
  return request(`/reviews?${params}`);
}

export async function moderateItem(
  id: string,
  action: 'approve' | 'reject' | 'escalate',
): Promise<ApiResponse<{ ok: boolean }>> {
  return request(`/reviews/${id}`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}

// --- Risk ---

export interface RiskAccount {
  tenantId: string;
  tenantName: string;
  riskScore: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  flags: string[];
  excessiveApiCalls: boolean;
  suspiciousContent: boolean;
  lastReviewedAt: string | null;
}

export async function listRiskAccounts(
  page = 1,
): Promise<ApiResponse<PaginatedResult<RiskAccount>>> {
  return request(`/risk?page=${page}`);
}

// --- Projects (cross-tenant) ---

export interface AdminProject {
  id: string;
  name: string;
  tenantName: string;
  tenantId: string;
  plan: string;
  avatarCount: number;
  status: 'active' | 'suspended';
  health: 'healthy' | 'degraded' | 'unhealthy';
  createdAt: string;
}

export async function listAllProjects(
  page = 1,
  filter?: string,
): Promise<ApiResponse<PaginatedResult<AdminProject>>> {
  const params = new URLSearchParams({ page: String(page) });
  if (filter) params.set('filter', filter);
  return request(`/projects?${params}`);
}

// --- Plans ---

export interface PlanDefinition {
  id: string;
  name: string;
  price: number;
  currency: string;
  interval: 'monthly' | 'yearly';
  limits: {
    avatarsPerMonth: number;
    apiCallsPerMonth: number;
    storageGb: number;
    teamMembers: number;
  };
  features: string[];
  activeTenants: number;
}

export async function listPlans(): Promise<ApiResponse<PlanDefinition[]>> {
  return request('/plans');
}

export async function updatePlan(
  id: string,
  updates: Partial<PlanDefinition>,
): Promise<ApiResponse<PlanDefinition>> {
  return request(`/plans/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

// --- Entitlements ---

export interface Entitlement {
  featureId: string;
  featureName: string;
  description: string;
  plans: Record<string, boolean>;
  overrides: { tenantId: string; tenantName: string; enabled: boolean }[];
}

export async function listEntitlements(): Promise<ApiResponse<Entitlement[]>> {
  return request('/entitlements');
}

export async function updateEntitlement(
  featureId: string,
  planId: string,
  enabled: boolean,
): Promise<ApiResponse<{ ok: boolean }>> {
  return request(`/entitlements/${featureId}`, {
    method: 'PATCH',
    body: JSON.stringify({ planId, enabled }),
  });
}

// --- Deployments ---

export interface Deployment {
  id: string;
  version: string;
  commitSha: string;
  timestamp: string;
  status: 'active' | 'rolled_back' | 'failed';
  deployer: string;
}

export interface DeploymentStatus {
  current: Deployment;
  history: Deployment[];
  healthChecks: { name: string; status: 'pass' | 'fail' | 'warn'; latencyMs: number }[];
}

export async function getDeploymentStatus(): Promise<ApiResponse<DeploymentStatus>> {
  return request('/deployments');
}

export async function rollbackDeployment(
  deploymentId: string,
): Promise<ApiResponse<{ ok: boolean }>> {
  return request(`/deployments/${deploymentId}/rollback`, { method: 'POST' });
}

// --- Compliance ---

export interface ComplianceRequest {
  id: string;
  type: 'data_export' | 'data_deletion' | 'report';
  tenantName: string;
  tenantId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  requestedAt: string;
  completedAt: string | null;
}

export async function listComplianceRequests(
  page = 1,
): Promise<ApiResponse<PaginatedResult<ComplianceRequest>>> {
  return request(`/compliance?page=${page}`);
}

export async function processComplianceRequest(
  id: string,
): Promise<ApiResponse<{ ok: boolean }>> {
  return request(`/compliance/${id}/process`, { method: 'POST' });
}

// --- Overview / Dashboard aggregates ---

export interface AdminOverview {
  activeTenants: number;
  mrr: number;
  churnRate: number;
  atRiskAccounts: number;
  recentTickets: (SupportTicket & { tenantName: string })[];
  systemHealth: { name: string; status: 'healthy' | 'degraded' | 'down' }[];
  revenueTrend: RevenueTrend[];
}

export async function getAdminOverview(): Promise<ApiResponse<AdminOverview>> {
  return request('/overview');
}
