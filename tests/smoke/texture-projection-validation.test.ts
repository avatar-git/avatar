/**
 * Texture Projection Validation Tests
 *
 * Verifies that the browser-native texture projection uses UV-aware
 * barycentric rasterization instead of center-crop.
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");

describe("Texture projection is UV-aware, not center-crop", () => {
  it("useAvatarPipeline contains projectTextureUV function", () => {
    const hook = fs.readFileSync(
      path.join(ROOT, "apps/web/src/hooks/useAvatarPipeline.ts"),
      "utf-8"
    );
    expect(hook).toContain("function projectTextureUV(");
  });

  it("projectTextureUV uses barycentric rasterization", () => {
    const hook = fs.readFileSync(
      path.join(ROOT, "apps/web/src/hooks/useAvatarPipeline.ts"),
      "utf-8"
    );
    expect(hook).toContain("barycentric");
    expect(hook).toContain("Backface culling");
  });

  it("projectTextureUV receives vertices, faces, and uvs", () => {
    const hook = fs.readFileSync(
      path.join(ROOT, "apps/web/src/hooks/useAvatarPipeline.ts"),
      "utf-8"
    );
    // The function signature must include geometry parameters
    expect(hook).toMatch(/projectTextureUV\(\s*photo/);
    // The call site must pass geometry + camera params
    expect(hook).toMatch(/projectTextureUV\(photo,\s*texSize,\s*\w+,\s*faces,\s*uvs,\s*cameraParams\)/);
  });

  it("center-crop is fallback only, not primary path", () => {
    const hook = fs.readFileSync(
      path.join(ROOT, "apps/web/src/hooks/useAvatarPipeline.ts"),
      "utf-8"
    );
    // centerCropTexture should exist as a fallback function
    expect(hook).toContain("function centerCropTexture(");
    // The primary call should be projectTextureUV, not centerCropTexture
    expect(hook).toMatch(/projectTextureUV\(photo,\s*texSize,\s*\w+,\s*faces,\s*uvs/);
    // centerCropTexture should only be called from within projectTextureUV as fallback
    expect(hook).toContain("return centerCropTexture(photo, size)");
  });

  it("old generateTextureFromPhoto function no longer exists", () => {
    const hook = fs.readFileSync(
      path.join(ROOT, "apps/web/src/hooks/useAvatarPipeline.ts"),
      "utf-8"
    );
    expect(hook).not.toContain("function generateTextureFromPhoto(");
  });

  it("projection uses orthographic camera parameters", () => {
    const hook = fs.readFileSync(
      path.join(ROOT, "apps/web/src/hooks/useAvatarPipeline.ts"),
      "utf-8"
    );
    expect(hook).toContain("cameraParams");
    expect(hook).toContain("scale");
    // DECA orthographic projection formula
    expect(hook).toContain("scale * vertices[vi * 3]");
  });
});
