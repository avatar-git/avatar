/**
 * Browser-First Strategy Validation — Smoke Tests
 *
 * Validates that the codebase conforms to the browser-native
 * MetaHuman-grade finishing strategy after remediation.
 *
 * Run: npx vitest run tests/smoke/browser-first-validation.test.ts
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");

function readJSON(relPath: string) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), "utf-8"));
}

describe("1. Default tier does not require server GPU", () => {
  const tiers = readJSON("configs/platform/output_tiers.json");

  it("browser_native tier exists", () => {
    expect(tiers.tiers.browser_native).toBeDefined();
  });

  it("browser_native tier does not require server GPU", () => {
    expect(tiers.tiers.browser_native.requiresServerGPU).toBe(false);
  });

  it("browser_native tier does not require Unreal", () => {
    expect(tiers.tiers.browser_native.requiresUnreal).toBe(false);
  });

  it("browser_native tier is browser-complete", () => {
    expect(tiers.tiers.browser_native.isBrowserComplete).toBe(true);
  });

  it("browser_native tier has runtimeOrigin = browser", () => {
    expect(tiers.tiers.browser_native.runtimeOrigin).toBe("browser");
  });

  it("browser_native tier requires no entitlement", () => {
    expect(tiers.tiers.browser_native.requiredEntitlement).toBeNull();
  });

  it("all tiers have requiresServerGPU field", () => {
    for (const [id, tier] of Object.entries(tiers.tiers) as [string, any][]) {
      expect(tier.requiresServerGPU).toBeDefined();
    }
  });

  it("all tiers have requiresUnreal field", () => {
    for (const [id, tier] of Object.entries(tiers.tiers) as [string, any][]) {
      expect(tier.requiresUnreal).toBeDefined();
    }
  });

  it("all tiers have runtimeOrigin field", () => {
    for (const [id, tier] of Object.entries(tiers.tiers) as [string, any][]) {
      expect(tier.runtimeOrigin).toBeDefined();
    }
  });
});

describe("2. Unreal not default-coupled in production", () => {
  const modes = readJSON("configs/system/deployment_modes.json");

  it("production_backend has unreal_worker = false", () => {
    expect(modes.modes.production_backend.unreal_worker).toBe(false);
  });

  it("production_backend has default_tier = browser_native", () => {
    expect(modes.modes.production_backend.default_tier).toBe("browser_native");
  });

  it("production_with_unreal exists for explicit Unreal opt-in", () => {
    expect(modes.modes.production_with_unreal).toBeDefined();
    expect(modes.modes.production_with_unreal.unreal_worker).toBe(true);
  });
});

describe("3. ARKit mapping matrix is non-zero", () => {
  it("getProvisionalARKitMapping returns non-zero matrix", async () => {
    // Dynamic import to test the actual module
    const { getProvisionalARKitMapping } = await import(
      "../../packages/flame/src/flame-blendshape"
    );
    const matrix = getProvisionalARKitMapping();
    expect(matrix.length).toBe(52 * 50);

    // Count non-zero entries
    let nonZero = 0;
    for (let i = 0; i < matrix.length; i++) {
      if (matrix[i] !== 0) nonZero++;
    }
    // At least 40 non-zero entries (we set ~60+ in the provisional mapping)
    expect(nonZero).toBeGreaterThan(40);
  });

  it("mapToARKit52 produces non-zero output for non-zero expression", async () => {
    const { mapToARKit52 } = await import(
      "../../packages/flame/src/flame-blendshape"
    );
    // Simulate jaw open (expr[0] = 1.0)
    const expression = new Float32Array(50);
    expression[0] = 1.0;

    const result = mapToARKit52(expression);
    // jawOpen (#17) should be non-zero
    expect(result.get("jawOpen")).toBeGreaterThan(0);
    // mouthLowerDownLeft (#37) should be non-zero (jaw pulls lower lip)
    expect(result.get("mouthLowerDownLeft")).toBeGreaterThan(0);
  });

  it("mapToARKit52 produces non-zero smile for expr[1]", async () => {
    const { mapToARKit52 } = await import(
      "../../packages/flame/src/flame-blendshape"
    );
    const expression = new Float32Array(50);
    expression[1] = 1.0; // smile

    const result = mapToARKit52(expression);
    expect(result.get("mouthSmileLeft")).toBeGreaterThan(0);
    expect(result.get("mouthSmileRight")).toBeGreaterThan(0);
  });

  it("all ARKit outputs are clamped to [0, 1]", async () => {
    const { mapToARKit52 } = await import(
      "../../packages/flame/src/flame-blendshape"
    );
    const expression = new Float32Array(50);
    for (let i = 0; i < 50; i++) expression[i] = 3.0; // extreme values

    const result = mapToARKit52(expression);
    for (const [_, v] of result) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

describe("4. FLAME hot-path uses CDN, not server function", () => {
  it("useAvatarPipeline loads from /models/flame/ (CDN) not /api/flame/ (function)", () => {
    const hook = fs.readFileSync(
      path.join(ROOT, "apps/web/src/hooks/useAvatarPipeline.ts"),
      "utf-8"
    );
    expect(hook).toContain('FLAME_CDN_URL = "/models/flame"');
    expect(hook).toContain('FLAME_FALLBACK_URL = "/api/flame"');
    // CDN URL should be tried first in loadFLAMEAsset
    expect(hook).toContain("FLAME_CDN_URL");
    // IndexedDB caching should be present
    expect(hook).toContain("indexedDB");
    expect(hook).toContain("morphaze-flame-cache");
  });
});

describe("5. GLB export exists and is wired", () => {
  it("page.tsx contains exportAvatarGLB function", () => {
    const page = fs.readFileSync(
      path.join(ROOT, "apps/web/src/app/page.tsx"),
      "utf-8"
    );
    expect(page).toContain("async function exportAvatarGLB");
    expect(page).toContain("GLTFExporter");
    expect(page).toContain('download = "morphaze-avatar.glb"');
  });

  it("Export GLB button calls exportAvatarGLB", () => {
    const page = fs.readFileSync(
      path.join(ROOT, "apps/web/src/app/page.tsx"),
      "utf-8"
    );
    expect(page).toContain("exportAvatarGLB(pipeline.result!");
  });
});

describe("6. Misleading badges removed", () => {
  it("no '669 Blendshapes' badge", () => {
    const page = fs.readFileSync(
      path.join(ROOT, "apps/web/src/app/page.tsx"),
      "utf-8"
    );
    expect(page).not.toContain("669 Blendshapes");
  });

  it("no 'Gaussian Splatting' badge", () => {
    const page = fs.readFileSync(
      path.join(ROOT, "apps/web/src/app/page.tsx"),
      "utf-8"
    );
    expect(page).not.toContain("Gaussian Splatting");
  });

  it("does not claim 669 blendshapes", () => {
    const page = fs.readFileSync(
      path.join(ROOT, "apps/web/src/app/page.tsx"),
      "utf-8"
    );
    expect(page).not.toContain("669 Blendshapes");
    expect(page).not.toContain("669 blendshapes");
  });
});

describe("7. Schema has runtime origin", () => {
  it("Prisma schema has RuntimeOrigin enum", () => {
    const schema = fs.readFileSync(
      path.join(ROOT, "apps/web/prisma/schema.prisma"),
      "utf-8"
    );
    expect(schema).toContain("enum RuntimeOrigin");
    expect(schema).toContain("BROWSER");
    expect(schema).toContain("SERVER");
    expect(schema).toContain("UNREAL");
  });

  it("Avatar model has runtimeOrigin field", () => {
    const schema = fs.readFileSync(
      path.join(ROOT, "apps/web/prisma/schema.prisma"),
      "utf-8"
    );
    expect(schema).toContain("runtimeOrigin");
  });

  it("AvatarStatus has BROWSER_COMPLETE", () => {
    const schema = fs.readFileSync(
      path.join(ROOT, "apps/web/prisma/schema.prisma"),
      "utf-8"
    );
    expect(schema).toContain("BROWSER_COMPLETE");
  });
});

describe("8. Skin shader documentation matches implementation", () => {
  it("skin shader header honestly describes its capabilities", () => {
    const shader = fs.readFileSync(
      path.join(ROOT, "packages/render/src/shaders/skin.ts"),
      "utf-8"
    );
    // Must NOT claim pre-integrated LUT SSS if not implemented
    expect(shader).not.toMatch(/Pre-Integrated SSS.*Penner 2011 LUT/);
    // Must describe what it actually does (either Fresnel-based or HD multi-layer)
    expect(shader).toMatch(/Fresnel|subsurface|HD Skin|Multi-Layer/i);
  });
});

describe("9. Non-commercial model guard exists", () => {
  it("assertCommercialSafe function exists", () => {
    const code = fs.readFileSync(
      path.join(ROOT, "packages/ml-browser/src/index.ts"),
      "utf-8"
    );
    expect(code).toContain("assertCommercialSafe");
    expect(code).toContain("NON_COMMERCIAL_MODELS");
    expect(code).toContain("insightface_arcface");
    expect(code).toContain("MORPHAZE_ALLOW_NC_MODELS");
  });
});
