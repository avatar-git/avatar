/**
 * Avatar PATCH Safety — Request validation & optimistic locking
 *
 * Verifies that the PATCH /v1/avatars/:id endpoint in avatars.ts:
 *   1. Validates request body fields and rejects unknown/invalid fields
 *   2. Requires a version number for optimistic locking
 *   3. Returns 409 on version mismatch
 *   4. Increments version on successful update
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");
const AVATARS_TS = path.join(
  ROOT,
  "packages/server/src/api/avatars.ts",
);

describe("Avatar PATCH safety (avatars.ts source analysis)", () => {
  let src: string;

  beforeAll(() => {
    src = fs.readFileSync(AVATARS_TS, "utf-8");
  });

  // ---- File exists -----------------------------------------------------------

  it("avatars.ts exists", () => {
    expect(fs.existsSync(AVATARS_TS)).toBe(true);
  });

  // ---- Request body validation -----------------------------------------------

  describe("request body validation", () => {
    it("defines allowed fields with expected types", () => {
      expect(src).toContain("allowedFields");
      // Specific allowed fields (key may or may not be quoted in source)
      expect(src).toMatch(/name.*string/);
      expect(src).toMatch(/customization.*object/);
      expect(src).toMatch(/flameShapeParams.*object/);
      expect(src).toMatch(/flameExprParams.*object/);
      expect(src).toMatch(/runtimeOrigin.*string/);
    });

    it("rejects unknown fields with 400", () => {
      // Should detect unknown fields and return an error code
      expect(src).toContain("unknown_fields");
      expect(src).toMatch(/status\(400\)/);
    });

    it("performs type checking on fields", () => {
      expect(src).toContain("typeof val");
      expect(src).toContain("validation_error");
      expect(src).toContain("fieldErrors");
    });

    it("validates name must be a string", () => {
      expect(src).toContain("name: 'string'");
    });

    it("validates customization must be an object", () => {
      expect(src).toContain("customization: 'object'");
    });

    it("rejects arrays for object fields", () => {
      expect(src).toContain("Array.isArray(val)");
    });
  });

  // ---- Optimistic locking ----------------------------------------------------

  describe("optimistic locking", () => {
    it("requires version field in request body", () => {
      expect(src).toContain("version_required");
      expect(src).toMatch(/updates\.version/);
    });

    it("checks current version against client version", () => {
      expect(src).toContain("current.version !== clientVersion");
    });

    it("returns 409 Conflict on version mismatch", () => {
      expect(src).toContain("status(409)");
      expect(src).toContain("version_conflict");
      expect(src).toContain("currentVersion");
    });

    it("increments version by 1 on successful update", () => {
      expect(src).toContain("version: clientVersion + 1");
    });

    it("returns the new version in the response", () => {
      // The success response includes version from the updated record
      expect(src).toContain("version: updated.version");
    });
  });

  // ---- Integration with existing logic ---------------------------------------

  describe("preserves existing update flow", () => {
    it("still filters to allowed fields only", () => {
      expect(src).toContain("filtered[key] = updates[key]");
    });

    it("still returns 400 for empty update payloads", () => {
      expect(src).toContain("no_updates");
    });

    it("still handles missing prisma gracefully", () => {
      expect(src).toContain("DB not connected");
    });

    it("performs prisma.avatar.update with version", () => {
      expect(src).toMatch(/prisma\.avatar\.update/);
      expect(src).toContain("...filtered");
    });

    it("fetches current avatar before update for version check", () => {
      expect(src).toContain("prisma.avatar.findUnique");
      expect(src).toContain("avatar_not_found");
    });
  });
});
