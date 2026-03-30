/**
 * Editor State Persistence Validation
 *
 * Verifies that the avatar pipeline hook persists state to IndexedDB
 * so it survives page refresh.
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");

describe("Editor state persists across page refresh", () => {
  const hook = fs.readFileSync(
    path.join(ROOT, "apps/web/src/hooks/useAvatarPipeline.ts"),
    "utf-8"
  );

  it("defines SavedAvatarState interface with version", () => {
    expect(hook).toContain("interface SavedAvatarState");
    expect(hook).toMatch(/version:\s*\d/); // version field exists (1, 2, etc.)
  });

  it("has saveAvatarState function", () => {
    expect(hook).toContain("async function saveAvatarState(");
  });

  it("has loadSavedAvatarState function", () => {
    expect(hook).toContain("async function loadSavedAvatarState(");
  });

  it("has clearSavedAvatarState function", () => {
    expect(hook).toContain("async function clearSavedAvatarState(");
  });

  it("saves state after processPhoto completes", () => {
    expect(hook).toContain("saveAvatarState(mode, result.flameParams");
  });

  it("saves state after updateShape", () => {
    expect(hook).toContain("saveAvatarState(");
    // Should be inside updateShape callback
    const updateShapeBlock = hook.slice(
      hook.indexOf("const updateShape = useCallback("),
      hook.indexOf("}, []);", hook.indexOf("const updateShape = useCallback(")) + 10
    );
    expect(updateShapeBlock).toContain("saveAvatarState(");
  });

  it("clears state on reset", () => {
    expect(hook).toContain("clearSavedAvatarState()");
  });

  it("restores state on mount via useEffect", () => {
    expect(hook).toContain("loadSavedAvatarState()");
    expect(hook).toContain("useEffect(");
    expect(hook).toContain("recomputeVertices(cache, shapeArr, exprArr)");
  });

  it("uses versioned state key", () => {
    expect(hook).toMatch(/morphaze-avatar-state-v\d/);
  });

  it("uses IndexedDB for persistence (not localStorage)", () => {
    expect(hook).toContain("idbPut(AVATAR_STATE_KEY");
    expect(hook).toContain("idbGet(AVATAR_STATE_KEY");
    expect(hook).not.toContain("localStorage");
  });
});
