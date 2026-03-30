/**
 * Shader Quality Honesty — Smoke Tests
 *
 * Ensures shader file headers do not overclaim capabilities beyond
 * what the code actually implements. Marketing-grade claims in code
 * comments mislead other developers and auditors.
 *
 * Run: npx vitest run tests/smoke/shader-quality-honesty.test.ts
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");

function readShader(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf-8");
}

describe("Eye shader honesty", () => {
  const src = readShader("packages/render/src/shaders/eyes.ts");

  it("does not claim parallax mapping without actual UV offset code", () => {
    const claimsParallax = /parallax/i.test(src);
    if (claimsParallax) {
      // If the header mentions parallax, there must be actual UV offset logic
      // (positionViewDirection or viewDir used to shift UVs)
      const hasParallaxImpl =
        /positionViewDirection/.test(src) || /viewDir/.test(src);
      expect(hasParallaxImpl).toBe(true);
    }
  });

  it("uses correct cornea IOR value", () => {
    expect(src).toContain("1.336");
  });
});

describe("Hair shader honesty", () => {
  const src = readShader("packages/render/src/shaders/hair.ts");

  it("does not claim Kajiya-Kay in header if only using PBR anisotropy", () => {
    const usesBuiltInAnisotropy =
      /material\.anisotropy\s*=/.test(src);
    const hasCustomKajiyaKay =
      /tangent/i.test(src) && /specular.*lobe/i.test(src);

    if (usesBuiltInAnisotropy && !hasCustomKajiyaKay) {
      // The top-level header (first docblock) should NOT claim Kajiya-Kay
      const headerMatch = src.match(/^\/\*\*[\s\S]*?\*\//);
      expect(headerMatch).toBeTruthy();
      const header = headerMatch![0];
      expect(header).not.toMatch(/Kajiya-Kay/);
    }
  });

  it("documents that anisotropy is single-lobe GGX", () => {
    expect(src).toMatch(/single.lobe/i);
  });
});
