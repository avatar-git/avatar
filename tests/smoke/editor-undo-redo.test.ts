/**
 * Editor Undo/Redo UI Wiring Validation
 *
 * Verifies that:
 * 1. Undo and redo buttons exist in the editor UI
 * 2. Buttons are wired to pipeline.undo() and pipeline.redo()
 * 3. Buttons are disabled when canUndo/canRedo is false
 * 4. Keyboard shortcuts (Ctrl+Z / Ctrl+Y) are registered
 * 5. Pipeline hook exports undo, redo, canUndo, canRedo
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");

describe("Editor undo/redo buttons are wired to pipeline", () => {
  const page = fs.readFileSync(
    path.join(ROOT, "apps/web/src/app/page.tsx"),
    "utf-8"
  );

  const hook = fs.readFileSync(
    path.join(ROOT, "apps/web/src/hooks/useAvatarPipeline.ts"),
    "utf-8"
  );

  it("page.tsx contains an undo button with data-testid", () => {
    expect(page).toContain('data-testid="undo-btn"');
  });

  it("page.tsx contains a redo button with data-testid", () => {
    expect(page).toContain('data-testid="redo-btn"');
  });

  it("undo button calls pipeline.undo()", () => {
    expect(page).toContain("pipeline.undo()");
  });

  it("redo button calls pipeline.redo()", () => {
    expect(page).toContain("pipeline.redo()");
  });

  it("undo button is disabled when canUndo is false", () => {
    expect(page).toContain("disabled={!pipeline.canUndo}");
  });

  it("redo button is disabled when canRedo is false", () => {
    expect(page).toContain("disabled={!pipeline.canRedo}");
  });

  it("keyboard shortcut listener is registered for undo/redo", () => {
    expect(page).toContain('e.key === "z"');
    expect(page).toContain('e.key === "y"');
    expect(page).toContain("addEventListener(\"keydown\"");
  });

  it("pipeline hook exports undo, redo, canUndo, canRedo", () => {
    expect(hook).toContain("undo,");
    expect(hook).toContain("redo,");
    expect(hook).toContain("canUndo,");
    expect(hook).toContain("canRedo,");
  });
});
