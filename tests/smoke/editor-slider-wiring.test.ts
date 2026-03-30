/**
 * Editor Slider Wiring Validation
 *
 * Verifies that:
 * 1. Sliders use FLAME shape PCA ids (not body proportion labels)
 * 2. Sliders are imported into the editor page
 * 3. The pipeline hook exposes updateShape()
 * 4. Slider onChange calls pipeline.updateShape with correct index
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");

describe("Editor sliders are wired to FLAME shape parameters", () => {
  it("slider component uses shape-N ids (not body proportion ids)", () => {
    const slider = fs.readFileSync(
      path.join(ROOT, "apps/web/src/components/editor/BodyProportionSliders.tsx"),
      "utf-8"
    );
    // Should have FLAME PCA shape ids
    expect(slider).toContain("'shape-0'");
    expect(slider).toContain("'shape-1'");
    expect(slider).toContain("'shape-2'");
    // Should NOT have old body proportion ids
    expect(slider).not.toContain("'head-scale'");
    expect(slider).not.toContain("'chest-width'");
    expect(slider).not.toContain("'arm-length'");
  });

  it("slider labels describe face shape, not body proportions", () => {
    const slider = fs.readFileSync(
      path.join(ROOT, "apps/web/src/components/editor/BodyProportionSliders.tsx"),
      "utf-8"
    );
    expect(slider).toContain("Face Scale");
    expect(slider).toContain("Jaw Width");
    expect(slider).toContain("Face Shape"); // section header
    expect(slider).not.toContain("Body Proportions"); // old header removed
  });

  it("slider range is ±3 (FLAME PCA standard deviations)", () => {
    const slider = fs.readFileSync(
      path.join(ROOT, "apps/web/src/components/editor/BodyProportionSliders.tsx"),
      "utf-8"
    );
    expect(slider).toContain("min: -3, max: 3");
  });

  it("page.tsx imports BodyProportionSliders", () => {
    const page = fs.readFileSync(
      path.join(ROOT, "apps/web/src/app/page.tsx"),
      "utf-8"
    );
    expect(page).toContain("import BodyProportionSliders");
  });

  it("page.tsx renders BodyProportionSliders in editor section", () => {
    const page = fs.readFileSync(
      path.join(ROOT, "apps/web/src/app/page.tsx"),
      "utf-8"
    );
    expect(page).toContain("<BodyProportionSliders");
  });

  it("slider onChange extracts shape index and calls pipeline.updateShape", () => {
    const page = fs.readFileSync(
      path.join(ROOT, "apps/web/src/app/page.tsx"),
      "utf-8"
    );
    // The onChange handler should parse "shape-N" and call updateShape
    expect(page).toContain('id.match(/^shape-(\\d+)$/)');
    expect(page).toContain("pipeline.updateShape(parseInt(match[1], 10), value)");
  });

  it("useAvatarPipeline hook exports updateShape function", () => {
    const hook = fs.readFileSync(
      path.join(ROOT, "apps/web/src/hooks/useAvatarPipeline.ts"),
      "utf-8"
    );
    expect(hook).toContain("const updateShape = useCallback(");
    expect(hook).toContain("updateShape,");
  });

  it("updateShape re-computes vertices via recomputeVertices()", () => {
    const hook = fs.readFileSync(
      path.join(ROOT, "apps/web/src/hooks/useAvatarPipeline.ts"),
      "utf-8"
    );
    expect(hook).toContain("function recomputeVertices(");
    expect(hook).toContain("recomputeVertices(cache, shapeParamsRef.current, exprParamsRef.current)");
  });

  it("FLAME data is cached for slider re-computation", () => {
    const hook = fs.readFileSync(
      path.join(ROOT, "apps/web/src/hooks/useAvatarPipeline.ts"),
      "utf-8"
    );
    expect(hook).toContain("flameCacheRef");
    expect(hook).toContain("interface FLAMECache");
  });
});
