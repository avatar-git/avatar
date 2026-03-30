/**
 * API Key Authentication Middleware
 *
 * Resolves tenant context (org, project, plan) from API key.
 * Used by all developer-facing /v1/* API routes.
 *
 * Supports two auth modes:
 * 1. Project access token: `Authorization: Bearer prj_xxxx` → resolves project + org + plan
 * 2. Legacy user API key: `Authorization: Bearer ak_xxxx` → resolves user + plan (deprecated)
 *
 * Returns structured error codes from configs/platform/reason_codes.json
 */

import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

// Lazy singleton (Next.js edge-compatible)
const prisma = new PrismaClient();

export interface TenantContext {
  orgId: string;
  orgSlug: string;
  projectId: string | null;
  projectName: string | null;
  planId: string;
  userId: string | null;
  /** Resolved plan entitlements */
  entitlements: Record<string, boolean>;
  /** Resolved quotas */
  quotas: {
    monthlyAvatars: number;
    concurrentJobs: number;
    assetRetentionDays: number;
  };
  /** Whether this is a sandbox/test key */
  isSandbox: boolean;
}

export interface AuthResult {
  success: true;
  tenant: TenantContext;
}

export interface AuthError {
  success: false;
  status: number;
  error: { code: string; message: string };
}

/**
 * Authenticate and resolve tenant context from request.
 */
export async function authenticateRequest(
  request: NextRequest,
): Promise<AuthResult | AuthError> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      success: false,
      status: 401,
      error: { code: 'auth_invalid', message: 'Missing or invalid Authorization header. Expected: Bearer <api_key>' },
    };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return {
      success: false,
      status: 401,
      error: { code: 'auth_invalid', message: 'Empty API key' },
    };
  }

  const isSandbox = token.startsWith('ak_test_') || token.startsWith('prj_test_');

  // Try project access token first (new model)
  try {
    const project = await prisma.project.findUnique({
      where: { accessToken: token },
      include: {
        org: {
          include: {
            plan: true,
          },
        },
      },
    });

    if (project && project.org) {
      const plan = project.org.plan;
      const entitlements = (plan?.entitlements as Record<string, boolean>) ?? {};
      const quotas = {
        monthlyAvatars: project.org.monthlyAvatarOverride ?? plan?.monthlyAvatars ?? 50,
        concurrentJobs: project.org.concurrentJobsOverride ?? plan?.concurrentJobs ?? 2,
        assetRetentionDays: project.org.assetRetentionOverride ?? plan?.assetRetentionDays ?? 7,
      };

      return {
        success: true,
        tenant: {
          orgId: project.org.id,
          orgSlug: project.org.slug,
          projectId: project.id,
          projectName: project.name,
          planId: project.org.planId,
          userId: null,
          entitlements,
          quotas,
          isSandbox,
        },
      };
    }
  } catch {
    // Fall through to legacy check
  }

  // Fall back to legacy user API key
  try {
    const user = await prisma.user.findUnique({
      where: { apiKey: token },
    });

    if (user) {
      // Legacy: derive plan from user.plan enum
      const planMap: Record<string, string> = { FREE: 'free', PRO: 'pro', ENTERPRISE: 'enterprise' };
      const planId = planMap[user.plan] ?? 'free';

      return {
        success: true,
        tenant: {
          orgId: user.orgId ?? user.id,
          orgSlug: user.projectName ?? user.id,
          projectId: null,
          projectName: user.projectName,
          planId,
          userId: user.id,
          entitlements: {}, // Legacy: no structured entitlements
          quotas: {
            monthlyAvatars: planId === 'enterprise' ? -1 : planId === 'pro' ? 1000 : 50,
            concurrentJobs: planId === 'enterprise' ? 50 : planId === 'pro' ? 10 : 2,
            assetRetentionDays: planId === 'enterprise' ? 365 : planId === 'pro' ? 30 : 7,
          },
          isSandbox,
        },
      };
    }
  } catch {
    // Not found
  }

  return {
    success: false,
    status: 401,
    error: { code: 'auth_invalid', message: 'Invalid or expired API key' },
  };
}

/**
 * Check if tenant has a specific entitlement.
 */
export function hasEntitlement(tenant: TenantContext, feature: string): boolean {
  return !!tenant.entitlements[feature];
}

/**
 * Helper: wrap auth check into a standard API response pattern.
 */
export async function withAuth(
  request: NextRequest,
  handler: (tenant: TenantContext) => Promise<NextResponse>,
): Promise<NextResponse> {
  const auth = await authenticateRequest(request);

  if (!auth.success) {
    return NextResponse.json(auth.error, { status: auth.status });
  }

  return handler(auth.tenant);
}

/**
 * Helper: check entitlement and return 403 if missing.
 */
export function requireEntitlement(
  tenant: TenantContext,
  feature: string,
): NextResponse | null {
  if (!hasEntitlement(tenant, feature)) {
    return NextResponse.json(
      {
        code: 'auth_insufficient',
        message: `Your plan (${tenant.planId}) does not include the '${feature}' feature. Upgrade to access this.`,
      },
      { status: 403 },
    );
  }
  return null; // Entitlement satisfied
}
