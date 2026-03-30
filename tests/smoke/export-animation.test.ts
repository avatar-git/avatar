/**
 * Export Animation Validation
 *
 * Verifies that exportAvatarGLB in page.tsx includes idle animation data
 * (breathing + blink) as a Three.js AnimationClip with proper keyframe tracks.
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");
const PAGE_SRC = fs.readFileSync(
  path.join(ROOT, "apps/web/src/app/page.tsx"),
  "utf-8"
);

describe("exportAvatarGLB includes idle animation data", () => {
  it("creates an AnimationClip named 'Idle'", () => {
    expect(PAGE_SRC).toContain('AnimationClip("Idle"');
  });

  it("includes a breathing track targeting jawOpen morph target", () => {
    // Breathing uses jawOpen morph target with sin-based oscillation
    expect(PAGE_SRC).toContain("breathTrack");
    expect(PAGE_SRC).toContain('morphTargetDictionary["jawOpen"]');
    expect(PAGE_SRC).toContain("BREATH_RATE");
    expect(PAGE_SRC).toMatch(/Math\.sin.*BREATH_RATE/);
  });

  it("includes blink tracks targeting eyeBlinkLeft and eyeBlinkRight", () => {
    expect(PAGE_SRC).toContain("blinkTrackL");
    expect(PAGE_SRC).toContain("blinkTrackR");
    expect(PAGE_SRC).toContain('morphTargetDictionary["eyeBlinkLeft"]');
    expect(PAGE_SRC).toContain('morphTargetDictionary["eyeBlinkRight"]');
  });

  it("uses correct blink timing (60ms close, 40ms hold, 100ms open)", () => {
    expect(PAGE_SRC).toContain("blinkClose = 0.06");
    expect(PAGE_SRC).toContain("blinkHold = 0.04");
    expect(PAGE_SRC).toContain("blinkOpen = 0.1");
  });

  it("sets up morph target geometry so GLTFExporter includes the targets", () => {
    expect(PAGE_SRC).toContain("geometry.morphAttributes.position");
    expect(PAGE_SRC).toContain("morphTargetDictionary");
    expect(PAGE_SRC).toContain("morphTargetInfluences");
  });

  it("passes the animation clip to GLTFExporter", () => {
    expect(PAGE_SRC).toContain("scene.animations = [idleClip]");
    expect(PAGE_SRC).toMatch(/parseAsync.*animations.*idleClip/s);
  });

  it("uses NumberKeyframeTrack for morph target animation", () => {
    expect(PAGE_SRC).toContain("NumberKeyframeTrack");
    expect(PAGE_SRC).toContain("morphTargetInfluences[");
  });

  it("marks morphTargetGeometryIncluded and idleAnimationIncluded in metadata", () => {
    // morphTargetGeometryIncluded is honestly set to false (epsilon deltas, not real FLAME blendshapes)
    expect(PAGE_SRC).toContain("morphTargetGeometryIncluded: false");
    expect(PAGE_SRC).toContain("idleAnimationIncluded: true");
  });
});
