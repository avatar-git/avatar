-- =============================================================================
-- AVATAR PIPELINE — Initial Migration
-- Generated manually from apps/web/prisma/schema.prisma
-- =============================================================================

-- ---------------------------------------------------------------------------
-- ENUMS
-- ---------------------------------------------------------------------------

CREATE TYPE "Plan" AS ENUM ('FREE', 'PRO', 'ENTERPRISE');

CREATE TYPE "AvatarTier" AS ENUM ('QUICK', 'STANDARD', 'ULTRA', 'SERVER');

CREATE TYPE "InputMode" AS ENUM ('SINGLE_PHOTO', 'THREE_PHOTOS', 'MULTI_FRAME', 'WEBCAM_LIVE');

CREATE TYPE "AvatarStatus" AS ENUM ('CREATING', 'BROWSER_COMPLETE', 'VERIFYING', 'READY', 'ENHANCING', 'EXPORTING', 'FAILED');

CREATE TYPE "RuntimeOrigin" AS ENUM ('BROWSER', 'SERVER', 'UNREAL');

CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'NEUTRAL');

CREATE TYPE "ExportPlatform" AS ENUM ('WEB', 'UNITY', 'UNREAL', 'BLENDER', 'VRM', 'GENERIC');

CREATE TYPE "ExportFormat" AS ENUM ('GLB', 'VRM', 'FBX');

CREATE TYPE "ExportStatus" AS ENUM ('PENDING', 'PROCESSING', 'READY', 'FAILED', 'EXPIRED');

CREATE TYPE "SessionType" AS ENUM ('CREATE', 'EDIT_EXISTING', 'CREATE_OR_EDIT');

CREATE TYPE "AssetType" AS ENUM ('LOOK', 'HEAD', 'EYES', 'SHOES', 'ANIMATION', 'FACE_ANIMATION');

CREATE TYPE "WebhookDeliveryStatus" AS ENUM ('PENDING', 'DELIVERED', 'RETRYING', 'FAILED', 'DEAD_LETTER');

CREATE TYPE "ReconstructionStatus" AS ENUM (
    'QUEUED', 'PREPROCESSING', 'RECONSTRUCTING', 'REFINING', 'PACKAGING',
    'QA_PRECHECK_RUNNING', 'QA_PRECHECK_PASSED', 'QA_PRECHECK_FAILED',
    'CONFORM_SUBMITTED', 'CONFORM_IN_PROGRESS', 'CONFORM_COMPLETED',
    'POST_CONFORM_REVIEW', 'LIKENESS_CONFIRMED', 'LIKENESS_DRIFT_HIGH',
    'NEEDS_MANUAL_REVIEW', 'COMPLETE', 'FAILED', 'FAILED_RETRYABLE'
);

-- ---------------------------------------------------------------------------
-- TABLES
-- ---------------------------------------------------------------------------

-- User & Auth
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "name" TEXT,
    "avatarUrl" TEXT,
    "supabaseId" TEXT,
    "isDeveloper" BOOLEAN NOT NULL DEFAULT false,
    "apiKey" TEXT,
    "projectName" TEXT,
    "projectDomain" TEXT,
    "plan" "Plan" NOT NULL DEFAULT 'FREE',
    "orgId" TEXT,
    "orgRole" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- Avatar — Core Entity
CREATE TABLE "Avatar" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "projectId" TEXT,
    "name" TEXT NOT NULL DEFAULT 'My Avatar',
    "thumbnailUrl" TEXT,
    "creationTier" "AvatarTier" NOT NULL DEFAULT 'QUICK',
    "inputMode" "InputMode" NOT NULL DEFAULT 'SINGLE_PHOTO',
    "runtimeOrigin" "RuntimeOrigin" NOT NULL DEFAULT 'BROWSER',
    "verificationScore" DOUBLE PRECISION,
    "verificationTier" "AvatarTier",
    "verificationLoops" INTEGER,
    "flameShapeParams" JSONB,
    "flameExprParams" JSONB,
    "flamePoseParams" JSONB,
    "flameCameraParams" JSONB,
    "flameLightParams" JSONB,
    "flameDetailCode" JSONB,
    "identityEmbedding" JSONB,
    "restyleLatent" JSONB,
    "metahumanTemplateId" TEXT,
    "customization" JSONB,
    "glbUrl" TEXT,
    "vrmUrl" TEXT,
    "textureUrl" TEXT,
    "gaussianSplatUrl" TEXT,
    "status" "AvatarStatus" NOT NULL DEFAULT 'CREATING',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Avatar_pkey" PRIMARY KEY ("id")
);

-- Capture Frames
CREATE TABLE "CaptureFrame" (
    "id" TEXT NOT NULL,
    "avatarId" TEXT NOT NULL,
    "frameIndex" INTEGER NOT NULL,
    "cameraIntrinsics" JSONB,
    "cameraExtrinsics" JSONB,
    "headPose" JSONB,
    "landmarks468" JSONB,
    "faceDetected" BOOLEAN NOT NULL DEFAULT false,
    "blurScore" DOUBLE PRECISION,
    "occlusionScore" DOUBLE PRECISION,
    "imageUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CaptureFrame_pkey" PRIMARY KEY ("id")
);

-- MetaHuman Templates
CREATE TABLE "MetaHumanTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "gender" "Gender" NOT NULL,
    "ageRange" TEXT NOT NULL,
    "ethnicity" TEXT,
    "glbUrl" TEXT NOT NULL,
    "thumbnailUrl" TEXT,
    "jointCount" INTEGER NOT NULL DEFAULT 713,
    "blendshapeCount" INTEGER NOT NULL DEFAULT 669,
    "lodLevels" INTEGER NOT NULL DEFAULT 8,
    "textureRes" INTEGER NOT NULL DEFAULT 8192,
    "mappingUrl" TEXT,
    "shapeCentroid" JSONB,
    "groomVariants" JSONB,
    "clothingSlots" JSONB,
    "dnaVersion" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MetaHumanTemplate_pkey" PRIMARY KEY ("id")
);

-- Avatar Export Jobs
CREATE TABLE "AvatarExportJob" (
    "id" TEXT NOT NULL,
    "avatarId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "projectId" TEXT,
    "targetPlatform" "ExportPlatform" NOT NULL,
    "format" "ExportFormat" NOT NULL,
    "maxTextureRes" INTEGER NOT NULL DEFAULT 2048,
    "includeDraco" BOOLEAN NOT NULL DEFAULT true,
    "includeAnimation" BOOLEAN NOT NULL DEFAULT true,
    "includeMorphs" BOOLEAN NOT NULL DEFAULT true,
    "outputUrl" TEXT,
    "fileSizeBytes" BIGINT,
    "status" "ExportStatus" NOT NULL DEFAULT 'PENDING',
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AvatarExportJob_pkey" PRIMARY KEY ("id")
);

-- Avatar Sessions
CREATE TABLE "AvatarSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "projectId" TEXT,
    "type" "SessionType" NOT NULL DEFAULT 'CREATE_OR_EDIT',
    "avatarId" TEXT,
    "token" TEXT NOT NULL,
    "config" JSONB,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AvatarSession_pkey" PRIMARY KEY ("id")
);

-- Asset Catalog
CREATE TABLE "Asset" (
    "id" TEXT NOT NULL,
    "alias" TEXT NOT NULL,
    "type" "AssetType" NOT NULL,
    "gender" "Gender",
    "glbUrl" TEXT NOT NULL,
    "previewUrl" TEXT,
    "previewWebpUrl" TEXT,
    "settings" JSONB,
    "ageGroups" TEXT[],
    "rank" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "fileSizeBytes" BIGINT,
    "triangleCount" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- Organization
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "planId" TEXT NOT NULL DEFAULT 'free',
    "monthlyAvatarOverride" INTEGER,
    "assetRetentionOverride" INTEGER,
    "concurrentJobsOverride" INTEGER,
    "webhookSecret" TEXT,
    "stripeCustomerId" TEXT,
    "stripeSubscriptionId" TEXT,
    "analyticsConsent" BOOLEAN NOT NULL DEFAULT false,
    "geoTrackingConsent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- Membership
CREATE TABLE "Membership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- Project
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "domain" TEXT,
    "accessToken" TEXT NOT NULL,
    "defaultOutputTier" TEXT NOT NULL DEFAULT 'standard',
    "enabledFormats" TEXT[] DEFAULT ARRAY['glb']::TEXT[],
    "brandingConfig" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- Billing Plan
CREATE TABLE "BillingPlan" (
    "id" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "monthlyPriceCents" INTEGER NOT NULL DEFAULT 0,
    "monthlyAvatars" INTEGER NOT NULL DEFAULT 50,
    "overagePerAvatarCents" INTEGER NOT NULL DEFAULT 0,
    "overageAllowed" BOOLEAN NOT NULL DEFAULT false,
    "concurrentJobs" INTEGER NOT NULL DEFAULT 2,
    "assetRetentionDays" INTEGER NOT NULL DEFAULT 7,
    "maxConcurrentSessions" INTEGER NOT NULL DEFAULT 5,
    "entitlements" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingPlan_pkey" PRIMARY KEY ("id")
);

-- Billing Event
CREATE TABLE "BillingEvent" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "billable" BOOLEAN NOT NULL DEFAULT false,
    "projectId" TEXT,
    "userId" TEXT,
    "sessionId" TEXT,
    "jobId" TEXT,
    "tier" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingEvent_pkey" PRIMARY KEY ("id")
);

-- Webhook Endpoint
CREATE TABLE "WebhookEndpoint" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "events" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebhookEndpoint_pkey" PRIMARY KEY ("id")
);

-- Webhook Delivery
CREATE TABLE "WebhookDelivery" (
    "id" TEXT NOT NULL,
    "endpointId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "WebhookDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "lastAttemptAt" TIMESTAMP(3),
    "lastHttpStatus" INTEGER,
    "lastError" TEXT,
    "nextRetryAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookDelivery_pkey" PRIMARY KEY ("id")
);

-- Reconstruction Job
CREATE TABLE "ReconstructionJob" (
    "id" TEXT NOT NULL,
    "avatarId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "projectId" TEXT,
    "outputTier" TEXT NOT NULL DEFAULT 'standard',
    "pipelineConfig" JSONB,
    "status" "ReconstructionStatus" NOT NULL DEFAULT 'QUEUED',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "steps" JSONB,
    "qaPreConformStatus" TEXT,
    "qaPreConformReasonCode" TEXT,
    "qaPreConformSummary" TEXT,
    "qaPostConformStatus" TEXT,
    "qaPostConformReasonCode" TEXT,
    "qaPostConformSummary" TEXT,
    "likenessScore" DOUBLE PRECISION,
    "landmarkDriftScore" DOUBLE PRECISION,
    "packageUrl" TEXT,
    "confidence" DOUBLE PRECISION,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReconstructionJob_pkey" PRIMARY KEY ("id")
);

-- Mistral Audit Entry
CREATE TABLE "MistralAuditEntry" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "previousState" TEXT NOT NULL,
    "newState" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "reasonCodes" TEXT[],
    "confidenceBand" TEXT,
    "summary" TEXT,
    "mistralModel" TEXT,
    "toolCalled" TEXT,
    "tokenUsage" JSONB,
    "inputMetrics" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MistralAuditEntry_pkey" PRIMARY KEY ("id")
);

-- API Key
CREATE TABLE "ApiKey" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "permissions" TEXT[],
    "rateLimitTier" TEXT NOT NULL DEFAULT 'standard',
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

-- API Usage Event
CREATE TABLE "ApiUsageEvent" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "apiKeyId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "requestSizeB" INTEGER,
    "responseSizeB" INTEGER,
    "captureMode" TEXT,
    "mode" TEXT,
    "tier" TEXT,
    "sdkType" TEXT,
    "sdkVersion" TEXT,
    "correlationId" TEXT,
    "jobId" TEXT,
    "userId" TEXT,
    "geoCountry" TEXT,
    "errorCode" TEXT,
    "isBillable" BOOLEAN NOT NULL DEFAULT false,
    "tokensConsumed" INTEGER NOT NULL DEFAULT 1,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApiUsageEvent_pkey" PRIMARY KEY ("id")
);

-- Geo Event
CREATE TABLE "GeoEvent" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "region" TEXT,
    "city" TEXT,
    "timezone" TEXT,
    "company" TEXT,
    "sdkType" TEXT NOT NULL,
    "deviceType" TEXT,
    "browserTier" TEXT,
    "eventType" TEXT NOT NULL,
    "consentGiven" BOOLEAN NOT NULL DEFAULT false,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeoEvent_pkey" PRIMARY KEY ("id")
);

-- Rate Limit Bucket
CREATE TABLE "RateLimitBucket" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "tokens" DOUBLE PRECISION NOT NULL,
    "maxTokens" DOUBLE PRECISION NOT NULL,
    "refillRate" DOUBLE PRECISION NOT NULL,
    "lastRefill" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("id")
);

-- Monthly Quota
CREATE TABLE "MonthlyQuota" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "projectId" TEXT,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "avatarsCreated" INTEGER NOT NULL DEFAULT 0,
    "avatarsLimit" INTEGER NOT NULL,
    "overageCount" INTEGER NOT NULL DEFAULT 0,
    "overageRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalCostCents" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyQuota_pkey" PRIMARY KEY ("id")
);

-- Analytics Consent
CREATE TABLE "AnalyticsConsent" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "userId" TEXT,
    "consentType" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "AnalyticsConsent_pkey" PRIMARY KEY ("id")
);

-- Animation Clip
CREATE TABLE "AnimationClip" (
    "id" TEXT NOT NULL,
    "avatarId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceId" TEXT,
    "clipType" TEXT NOT NULL,
    "duration" DOUBLE PRECISION,
    "fps" INTEGER NOT NULL DEFAULT 60,
    "loopable" BOOLEAN NOT NULL DEFAULT true,
    "glbUrl" TEXT,
    "csvUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimationClip_pkey" PRIMARY KEY ("id")
);

-- Live Link Session
CREATE TABLE "LiveLinkSession" (
    "id" TEXT NOT NULL,
    "avatarId" TEXT,
    "deviceType" TEXT NOT NULL,
    "fps" INTEGER NOT NULL DEFAULT 60,
    "duration" DOUBLE PRECISION,
    "csvUrl" TEXT,
    "frameCount" INTEGER NOT NULL DEFAULT 0,
    "avgConfidence" DOUBLE PRECISION,
    "dropFrames" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LiveLinkSession_pkey" PRIMARY KEY ("id")
);

-- Personality Profile
CREATE TABLE "PersonalityProfile" (
    "id" TEXT NOT NULL,
    "avatarId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "breathRate" DOUBLE PRECISION NOT NULL DEFAULT 0.25,
    "shoulderBias" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "headTilt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "blinkFrequency" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "gazeInfluence" DOUBLE PRECISION NOT NULL DEFAULT 0.8,
    "swayAmplitude" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PersonalityProfile_pkey" PRIMARY KEY ("id")
);

-- Cache Entry
CREATE TABLE "CacheEntry" (
    "id" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "orgId" TEXT,
    "jobId" TEXT NOT NULL,
    "outputTier" TEXT NOT NULL,
    "assets" JSONB NOT NULL,
    "quality" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CacheEntry_pkey" PRIMARY KEY ("id")
);

-- Blender Job
CREATE TABLE "BlenderJob" (
    "id" TEXT NOT NULL,
    "orgId" TEXT,
    "avatarId" TEXT,
    "jobType" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'UNIVERSAL',
    "params" JSONB,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "progress" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stage" TEXT,
    "workerId" INTEGER,
    "workerPid" INTEGER,
    "outputPath" TEXT,
    "outputUrl" TEXT,
    "fileSizeMB" DOUBLE PRECISION,
    "errorMessage" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlenderJob_pkey" PRIMARY KEY ("id")
);

-- Deep Stack Job
CREATE TABLE "DeepStackJob" (
    "id" TEXT NOT NULL,
    "orgId" TEXT,
    "avatarId" TEXT,
    "metahumanId" TEXT,
    "bodyAnimation" TEXT,
    "faceAnimation" TEXT,
    "draco" BOOLEAN NOT NULL DEFAULT true,
    "ktx2Quality" INTEGER NOT NULL DEFAULT 128,
    "targetPlatform" TEXT NOT NULL DEFAULT 'universal_sdk',
    "status" TEXT NOT NULL DEFAULT 'queued',
    "progress" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stage" TEXT,
    "glbUrl" TEXT,
    "encryption" JSONB,
    "metadata" JSONB,
    "errorMessage" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeepStackJob_pkey" PRIMARY KEY ("id")
);

-- Avatar Version
CREATE TABLE "AvatarVersion" (
    "id" TEXT NOT NULL,
    "avatarId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "changeType" TEXT NOT NULL,
    "flameShapeParams" JSONB,
    "flameExprParams" JSONB,
    "customization" JSONB,
    "glbUrl" TEXT,
    "thumbnailUrl" TEXT,
    "changelog" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AvatarVersion_pkey" PRIMARY KEY ("id")
);

-- ---------------------------------------------------------------------------
-- UNIQUE CONSTRAINTS
-- ---------------------------------------------------------------------------

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "User_supabaseId_key" ON "User"("supabaseId");
CREATE UNIQUE INDEX "User_apiKey_key" ON "User"("apiKey");
CREATE UNIQUE INDEX "CaptureFrame_avatarId_frameIndex_key" ON "CaptureFrame"("avatarId", "frameIndex");
CREATE UNIQUE INDEX "AvatarSession_token_key" ON "AvatarSession"("token");
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");
CREATE UNIQUE INDEX "Organization_stripeCustomerId_key" ON "Organization"("stripeCustomerId");
CREATE UNIQUE INDEX "Membership_userId_orgId_key" ON "Membership"("userId", "orgId");
CREATE UNIQUE INDEX "Project_domain_key" ON "Project"("domain");
CREATE UNIQUE INDEX "Project_accessToken_key" ON "Project"("accessToken");
CREATE UNIQUE INDEX "ApiKey_keyHash_key" ON "ApiKey"("keyHash");
CREATE UNIQUE INDEX "MonthlyQuota_orgId_periodStart_key" ON "MonthlyQuota"("orgId", "periodStart");
CREATE UNIQUE INDEX "CacheEntry_contentHash_key" ON "CacheEntry"("contentHash");
CREATE UNIQUE INDEX "AvatarVersion_avatarId_version_key" ON "AvatarVersion"("avatarId", "version");

-- ---------------------------------------------------------------------------
-- INDEXES
-- ---------------------------------------------------------------------------

-- User
CREATE INDEX "User_supabaseId_idx" ON "User"("supabaseId");
CREATE INDEX "User_apiKey_idx" ON "User"("apiKey");

-- Avatar
CREATE INDEX "Avatar_userId_idx" ON "Avatar"("userId");
CREATE INDEX "Avatar_orgId_idx" ON "Avatar"("orgId");
CREATE INDEX "Avatar_status_idx" ON "Avatar"("status");
CREATE INDEX "Avatar_metahumanTemplateId_idx" ON "Avatar"("metahumanTemplateId");
CREATE INDEX "Avatar_userId_status_idx" ON "Avatar"("userId", "status");

-- CaptureFrame
CREATE INDEX "CaptureFrame_avatarId_idx" ON "CaptureFrame"("avatarId");

-- AvatarExportJob
CREATE INDEX "AvatarExportJob_avatarId_idx" ON "AvatarExportJob"("avatarId");
CREATE INDEX "AvatarExportJob_userId_idx" ON "AvatarExportJob"("userId");
CREATE INDEX "AvatarExportJob_status_idx" ON "AvatarExportJob"("status");

-- AvatarSession
CREATE INDEX "AvatarSession_token_idx" ON "AvatarSession"("token");
CREATE INDEX "AvatarSession_userId_idx" ON "AvatarSession"("userId");

-- Asset
CREATE INDEX "Asset_type_idx" ON "Asset"("type");
CREATE INDEX "Asset_gender_idx" ON "Asset"("gender");
CREATE INDEX "Asset_isActive_idx" ON "Asset"("isActive");

-- Organization
CREATE INDEX "Organization_planId_idx" ON "Organization"("planId");

-- Membership
CREATE INDEX "Membership_orgId_idx" ON "Membership"("orgId");
CREATE INDEX "Membership_userId_idx" ON "Membership"("userId");

-- Project
CREATE INDEX "Project_orgId_idx" ON "Project"("orgId");
CREATE INDEX "Project_accessToken_idx" ON "Project"("accessToken");

-- BillingEvent
CREATE INDEX "BillingEvent_orgId_createdAt_idx" ON "BillingEvent"("orgId", "createdAt");
CREATE INDEX "BillingEvent_orgId_eventType_createdAt_idx" ON "BillingEvent"("orgId", "eventType", "createdAt");
CREATE INDEX "BillingEvent_billable_createdAt_idx" ON "BillingEvent"("billable", "createdAt");

-- WebhookEndpoint
CREATE INDEX "WebhookEndpoint_orgId_idx" ON "WebhookEndpoint"("orgId");

-- WebhookDelivery
CREATE INDEX "WebhookDelivery_endpointId_status_idx" ON "WebhookDelivery"("endpointId", "status");
CREATE INDEX "WebhookDelivery_status_nextRetryAt_idx" ON "WebhookDelivery"("status", "nextRetryAt");
CREATE INDEX "WebhookDelivery_eventId_idx" ON "WebhookDelivery"("eventId");

-- ReconstructionJob
CREATE INDEX "ReconstructionJob_avatarId_idx" ON "ReconstructionJob"("avatarId");
CREATE INDEX "ReconstructionJob_orgId_idx" ON "ReconstructionJob"("orgId");
CREATE INDEX "ReconstructionJob_status_idx" ON "ReconstructionJob"("status");
CREATE INDEX "ReconstructionJob_orgId_status_createdAt_idx" ON "ReconstructionJob"("orgId", "status", "createdAt");

-- MistralAuditEntry
CREATE INDEX "MistralAuditEntry_jobId_idx" ON "MistralAuditEntry"("jobId");
CREATE INDEX "MistralAuditEntry_orgId_createdAt_idx" ON "MistralAuditEntry"("orgId", "createdAt");

-- ApiKey
CREATE INDEX "ApiKey_orgId_idx" ON "ApiKey"("orgId");

-- ApiUsageEvent
CREATE INDEX "ApiUsageEvent_orgId_timestamp_idx" ON "ApiUsageEvent"("orgId", "timestamp");
CREATE INDEX "ApiUsageEvent_projectId_timestamp_idx" ON "ApiUsageEvent"("projectId", "timestamp");
CREATE INDEX "ApiUsageEvent_eventType_timestamp_idx" ON "ApiUsageEvent"("eventType", "timestamp");

-- GeoEvent
CREATE INDEX "GeoEvent_country_timestamp_idx" ON "GeoEvent"("country", "timestamp");
CREATE INDEX "GeoEvent_orgId_country_idx" ON "GeoEvent"("orgId", "country");

-- RateLimitBucket
CREATE INDEX "RateLimitBucket_orgId_idx" ON "RateLimitBucket"("orgId");

-- MonthlyQuota
CREATE INDEX "MonthlyQuota_orgId_periodStart_idx" ON "MonthlyQuota"("orgId", "periodStart");

-- AnalyticsConsent
CREATE INDEX "AnalyticsConsent_orgId_consentType_idx" ON "AnalyticsConsent"("orgId", "consentType");

-- AnimationClip
CREATE INDEX "AnimationClip_avatarId_idx" ON "AnimationClip"("avatarId");
CREATE INDEX "AnimationClip_source_idx" ON "AnimationClip"("source");

-- LiveLinkSession
CREATE INDEX "LiveLinkSession_avatarId_idx" ON "LiveLinkSession"("avatarId");

-- PersonalityProfile
CREATE INDEX "PersonalityProfile_avatarId_idx" ON "PersonalityProfile"("avatarId");

-- CacheEntry
CREATE INDEX "CacheEntry_contentHash_idx" ON "CacheEntry"("contentHash");
CREATE INDEX "CacheEntry_expiresAt_idx" ON "CacheEntry"("expiresAt");

-- BlenderJob
CREATE INDEX "BlenderJob_status_idx" ON "BlenderJob"("status");
CREATE INDEX "BlenderJob_orgId_idx" ON "BlenderJob"("orgId");

-- DeepStackJob
CREATE INDEX "DeepStackJob_status_idx" ON "DeepStackJob"("status");
CREATE INDEX "DeepStackJob_orgId_idx" ON "DeepStackJob"("orgId");

-- AvatarVersion
CREATE INDEX "AvatarVersion_avatarId_idx" ON "AvatarVersion"("avatarId");

-- ---------------------------------------------------------------------------
-- FOREIGN KEYS
-- ---------------------------------------------------------------------------

-- Avatar
ALTER TABLE "Avatar" ADD CONSTRAINT "Avatar_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Avatar" ADD CONSTRAINT "Avatar_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Avatar" ADD CONSTRAINT "Avatar_metahumanTemplateId_fkey" FOREIGN KEY ("metahumanTemplateId") REFERENCES "MetaHumanTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CaptureFrame
ALTER TABLE "CaptureFrame" ADD CONSTRAINT "CaptureFrame_avatarId_fkey" FOREIGN KEY ("avatarId") REFERENCES "Avatar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AvatarExportJob
ALTER TABLE "AvatarExportJob" ADD CONSTRAINT "AvatarExportJob_avatarId_fkey" FOREIGN KEY ("avatarId") REFERENCES "Avatar"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AvatarExportJob" ADD CONSTRAINT "AvatarExportJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AvatarSession
ALTER TABLE "AvatarSession" ADD CONSTRAINT "AvatarSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Organization
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_planId_fkey" FOREIGN KEY ("planId") REFERENCES "BillingPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Membership
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Project
ALTER TABLE "Project" ADD CONSTRAINT "Project_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- BillingEvent
ALTER TABLE "BillingEvent" ADD CONSTRAINT "BillingEvent_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- WebhookEndpoint
ALTER TABLE "WebhookEndpoint" ADD CONSTRAINT "WebhookEndpoint_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- WebhookDelivery
ALTER TABLE "WebhookDelivery" ADD CONSTRAINT "WebhookDelivery_endpointId_fkey" FOREIGN KEY ("endpointId") REFERENCES "WebhookEndpoint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ReconstructionJob
ALTER TABLE "ReconstructionJob" ADD CONSTRAINT "ReconstructionJob_avatarId_fkey" FOREIGN KEY ("avatarId") REFERENCES "Avatar"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReconstructionJob" ADD CONSTRAINT "ReconstructionJob_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- MistralAuditEntry
ALTER TABLE "MistralAuditEntry" ADD CONSTRAINT "MistralAuditEntry_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "ReconstructionJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ApiKey
ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ApiUsageEvent
ALTER TABLE "ApiUsageEvent" ADD CONSTRAINT "ApiUsageEvent_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "ApiKey"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- MonthlyQuota
ALTER TABLE "MonthlyQuota" ADD CONSTRAINT "MonthlyQuota_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AnimationClip
ALTER TABLE "AnimationClip" ADD CONSTRAINT "AnimationClip_avatarId_fkey" FOREIGN KEY ("avatarId") REFERENCES "Avatar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- PersonalityProfile
ALTER TABLE "PersonalityProfile" ADD CONSTRAINT "PersonalityProfile_avatarId_fkey" FOREIGN KEY ("avatarId") REFERENCES "Avatar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AvatarVersion
ALTER TABLE "AvatarVersion" ADD CONSTRAINT "AvatarVersion_avatarId_fkey" FOREIGN KEY ("avatarId") REFERENCES "Avatar"("id") ON DELETE CASCADE ON UPDATE CASCADE;
