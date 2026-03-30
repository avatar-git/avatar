/**
 * Smoke test — Verify shadow mapping configuration in AvatarViewport.tsx
 *
 * Checks that all required shadow props are present in the source so
 * the Three.js renderer actually produces visible shadows.
 */

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const SRC = fs.readFileSync(
  path.resolve(__dirname, "../../apps/web/src/components/AvatarViewport.tsx"),
  "utf-8"
);

describe("AvatarViewport shadow mapping", () => {
  it("Canvas has shadows enabled", () => {
    // R3F Canvas must have the `shadows` prop to enable the shadow map on the renderer
    expect(SRC).toMatch(/<Canvas[\s\S]*?\bshadows\b/);
  });

  it("ground mesh has receiveShadow", () => {
    // The ground plane mesh should receive shadows cast by the avatar
    expect(SRC).toMatch(/<mesh[\s\S]*?receiveShadow/);
  });

  it("avatar mesh has castShadow", () => {
    // The FLAMEMesh <mesh> element should cast shadows
    expect(SRC).toMatch(/<mesh\s+ref={meshRef}[\s\S]*?castShadow/);
  });

  it("directional light has shadow camera configuration", () => {
    // Shadow map size
    expect(SRC).toContain("shadow-mapSize-width={1024}");
    expect(SRC).toContain("shadow-mapSize-height={1024}");
    // Shadow camera bounds
    expect(SRC).toContain("shadow-camera-near=");
    expect(SRC).toContain("shadow-camera-far=");
    expect(SRC).toContain("shadow-camera-left=");
    expect(SRC).toContain("shadow-camera-right=");
    expect(SRC).toContain("shadow-camera-top=");
    expect(SRC).toContain("shadow-camera-bottom=");
    // Shadow bias to reduce artifacts
    expect(SRC).toContain("shadow-bias=");
  });

  it("ground material supports lighting (not meshBasicMaterial)", () => {
    // meshBasicMaterial ignores lights and therefore cannot display shadows.
    // The ground plane must use a lit material (e.g., meshStandardMaterial).
    const groundMeshBlock = SRC.match(
      /receiveShadow[\s\S]*?<\/mesh>/
    );
    expect(groundMeshBlock).not.toBeNull();
    expect(groundMeshBlock![0]).not.toContain("meshBasicMaterial");
    expect(groundMeshBlock![0]).toMatch(/meshStandardMaterial|meshPhysicalMaterial|meshPhongMaterial|meshLambertMaterial/);
  });
});
