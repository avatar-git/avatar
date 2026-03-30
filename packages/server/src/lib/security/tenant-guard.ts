/**
 * Tenant Isolation Guards
 *
 * Explicit tenant boundary enforcement. Fail-closed.
 * Every cross-tenant access attempt is logged and rejected.
 */

export interface ResourceContext {
  resourceOrgId: string;
  resourceProjectId?: string;
  resourceUserId?: string;
  resourceType: 'asset' | 'job' | 'session' | 'webhook' | 'billing_event';
  resourceId: string;
}

export interface TenantAccessResult {
  allowed: boolean;
  reason?: string;
  code?: string;
}

/**
 * Assert that a tenant can access a resource. Throws on denial.
 */
export function assertTenantAccess(
  requestTenantId: string,
  resource: ResourceContext,
): void {
  const result = checkTenantAccess(requestTenantId, resource);
  if (!result.allowed) {
    console.warn(`[SECURITY] Tenant access denied: ${requestTenantId} → ${resource.resourceType}/${resource.resourceId} (${result.code})`);
    throw new TenantAccessError(result.code ?? 'TENANT_ACCESS_DENIED', result.reason ?? 'Access denied');
  }
}

/**
 * Check tenant access without throwing.
 */
export function checkTenantAccess(
  requestTenantId: string,
  resource: ResourceContext,
): TenantAccessResult {
  if (!requestTenantId) {
    return { allowed: false, reason: 'No tenant ID in request', code: 'TENANT_ACCESS_DENIED' };
  }

  if (resource.resourceOrgId !== requestTenantId) {
    return {
      allowed: false,
      reason: `Tenant ${requestTenantId} cannot access resource owned by ${resource.resourceOrgId}`,
      code: 'TENANT_ACCESS_DENIED',
    };
  }

  return { allowed: true };
}

/**
 * Validate R2 path is within tenant scope.
 */
export function assertR2PathScoped(tenantId: string, r2Key: string): void {
  if (!r2Key.startsWith(`${tenantId}/`)) {
    console.warn(`[SECURITY] R2 path scope violation: tenant=${tenantId}, key=${r2Key}`);
    throw new TenantAccessError('SIGNED_URL_TENANT_MISMATCH', `R2 key '${r2Key}' is not scoped to tenant '${tenantId}'`);
  }
}

/**
 * Validate signed URL target is within tenant scope.
 */
export function assertSignedUrlScoped(tenantId: string, assetKey: string): void {
  // Shared assets (flame/, models/) are accessible by all tenants
  const sharedPrefixes = ['flame/', 'models/', 'metahuman/templates/'];
  if (sharedPrefixes.some((p) => assetKey.startsWith(p))) {
    return; // Shared assets allowed
  }
  assertR2PathScoped(tenantId, assetKey);
}

export class TenantAccessError extends Error {
  public readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'TenantAccessError';
    this.code = code;
  }
}
