/**
 * Prisma Migration Baseline Validation
 *
 * Verifies that the initial migration SQL file exists and contains
 * all expected CREATE TABLE, CREATE TYPE, and structural elements
 * matching the Prisma schema.
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");
const MIGRATIONS_DIR = path.join(ROOT, "apps/web/prisma/migrations");
const MIGRATION_SQL = path.join(MIGRATIONS_DIR, "0001_initial/migration.sql");
const LOCK_FILE = path.join(MIGRATIONS_DIR, "migration_lock.toml");

describe("Prisma baseline migration", () => {
  it("migration.sql file exists", () => {
    expect(fs.existsSync(MIGRATION_SQL)).toBe(true);
  });

  it("migration_lock.toml exists and specifies postgresql", () => {
    expect(fs.existsSync(LOCK_FILE)).toBe(true);
    const content = fs.readFileSync(LOCK_FILE, "utf-8");
    expect(content).toContain('provider = "postgresql"');
  });

  describe("CREATE TABLE statements", () => {
    let sql: string;
    beforeAll(() => {
      sql = fs.readFileSync(MIGRATION_SQL, "utf-8");
    });

    const requiredTables = [
      "User",
      "Avatar",
      "Organization",
      "CaptureFrame",
      "MetaHumanTemplate",
      "AvatarExportJob",
      "AvatarSession",
      "Asset",
      "Membership",
      "Project",
      "BillingPlan",
      "BillingEvent",
      "WebhookEndpoint",
      "WebhookDelivery",
      "ReconstructionJob",
      "MistralAuditEntry",
      "ApiKey",
      "ApiUsageEvent",
      "GeoEvent",
      "RateLimitBucket",
      "MonthlyQuota",
      "AnalyticsConsent",
      "AnimationClip",
      "LiveLinkSession",
      "PersonalityProfile",
      "CacheEntry",
      "BlenderJob",
      "DeepStackJob",
      "AvatarVersion",
    ];

    for (const table of requiredTables) {
      it(`contains CREATE TABLE "${table}"`, () => {
        expect(sql).toContain(`CREATE TABLE "${table}"`);
      });
    }
  });

  describe("CREATE TYPE (enum) statements", () => {
    let sql: string;
    beforeAll(() => {
      sql = fs.readFileSync(MIGRATION_SQL, "utf-8");
    });

    const requiredEnums = [
      "RuntimeOrigin",
      "AvatarStatus",
      "AvatarTier",
      "Plan",
      "InputMode",
      "Gender",
      "ExportPlatform",
      "ExportFormat",
      "ExportStatus",
      "SessionType",
      "AssetType",
      "WebhookDeliveryStatus",
      "ReconstructionStatus",
    ];

    for (const enumName of requiredEnums) {
      it(`contains CREATE TYPE "${enumName}"`, () => {
        expect(sql).toContain(`CREATE TYPE "${enumName}"`);
      });
    }
  });

  describe("key enum values", () => {
    let sql: string;
    beforeAll(() => {
      sql = fs.readFileSync(MIGRATION_SQL, "utf-8");
    });

    it("RuntimeOrigin includes BROWSER, SERVER, UNREAL", () => {
      expect(sql).toMatch(/CREATE TYPE "RuntimeOrigin".*'BROWSER'.*'SERVER'.*'UNREAL'/s);
    });

    it("AvatarStatus includes BROWSER_COMPLETE", () => {
      expect(sql).toContain("BROWSER_COMPLETE");
    });

    it("AvatarTier includes QUICK, STANDARD, ULTRA, SERVER", () => {
      expect(sql).toMatch(/CREATE TYPE "AvatarTier".*'QUICK'.*'STANDARD'.*'ULTRA'.*'SERVER'/s);
    });
  });

  describe("foreign keys", () => {
    let sql: string;
    beforeAll(() => {
      sql = fs.readFileSync(MIGRATION_SQL, "utf-8");
    });

    it("Avatar references User", () => {
      expect(sql).toContain('"Avatar_userId_fkey"');
    });

    it("Avatar references Organization", () => {
      expect(sql).toContain('"Avatar_orgId_fkey"');
    });

    it("Membership references User and Organization", () => {
      expect(sql).toContain('"Membership_userId_fkey"');
      expect(sql).toContain('"Membership_orgId_fkey"');
    });
  });
});
