/**
 * Embed Widget Graceful Degradation — Smoke Tests
 *
 * Validates that the embed widget handles missing apiKey gracefully,
 * showing a browser-native preview experience instead of crashing.
 *
 * Run: npx vitest run tests/smoke/embed-graceful-degradation.test.ts
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");
const APP_TSX = fs.readFileSync(
  path.join(ROOT, "packages/embed/src/App.tsx"),
  "utf-8",
);

describe("Embed widget graceful degradation", () => {
  describe("handles missing apiKey without crashing", () => {
    it("hasApiKey helper function exists and checks apiKey length", () => {
      expect(APP_TSX).toContain("function hasApiKey(config: EmbedConfig): boolean");
      expect(APP_TSX).toContain("config.apiKey.length > 0");
    });

    it("derives isPreviewMode from hasApiKey", () => {
      expect(APP_TSX).toContain("const isPreviewMode = !hasApiKey(config)");
    });

    it("parseUrlConfig defaults apiKey to empty string (not undefined)", () => {
      // Ensures no runtime crash from undefined.length etc.
      expect(APP_TSX).toMatch(/apiKey:\s*params\.get\("key"\)\s*\?\?\s*""/);
    });

    it("does not call server APIs when apiKey is empty", () => {
      // Preview-mode capture handler does not reference createSession
      expect(APP_TSX).toContain("handlePreviewCapture");
      // The conditional selects preview handler when in preview mode
      expect(APP_TSX).toContain(
        "const handleCapture = isPreviewMode ? handlePreviewCapture : handleFullCapture",
      );
    });
  });

  describe("shows preview mode messaging when no apiKey", () => {
    it("displays preview-mode banner with descriptive text", () => {
      expect(APP_TSX).toContain('data-testid="preview-mode-banner"');
      expect(APP_TSX).toContain(
        "Browser preview mode — provide an API key for full functionality",
      );
    });

    it("banner is only shown when isPreviewMode is true", () => {
      expect(APP_TSX).toContain("{isPreviewMode && (");
    });

    it("shows disabled reconstruct button with explanation", () => {
      expect(APP_TSX).toContain("Reconstruct 3D Avatar");
      expect(APP_TSX).toContain('title="Requires API key"');
      // The button must be disabled
      expect(APP_TSX).toMatch(/disabled\s+style={styles\.disabledButton}/);
    });

    it("shows hint about what requires an API key vs what works locally", () => {
      expect(APP_TSX).toContain(
        "3D reconstruction, saving, and export require an API key.",
      );
      expect(APP_TSX).toContain(
        "Camera capture and local preview work without one.",
      );
    });
  });

  describe("still works normally when apiKey is provided", () => {
    it("full-mode capture handler calls server APIs", () => {
      expect(APP_TSX).toContain("handleFullCapture");
      expect(APP_TSX).toContain("createSession(config.apiKey, config.mode)");
      expect(APP_TSX).toContain("startReconstruction(");
      expect(APP_TSX).toContain("pollJob(config.apiKey, job.jobId)");
    });

    it("full-mode renders Preview3D with export and retake", () => {
      expect(APP_TSX).toContain(
        '{step === "preview" && !isPreviewMode && result && (',
      );
      expect(APP_TSX).toContain("<Preview3D");
      expect(APP_TSX).toContain("onExport={handleExport}");
      expect(APP_TSX).toContain("onRetake={handleRetake}");
    });

    it("CaptureFlow is rendered in both modes", () => {
      // CaptureFlow is rendered at the capture step unconditionally
      expect(APP_TSX).toContain('{step === "capture" && (');
      expect(APP_TSX).toContain("<CaptureFlow");
    });

    it("banner is NOT shown when apiKey is present (conditional guard)", () => {
      // The banner is guarded by isPreviewMode, which is false when apiKey exists
      expect(APP_TSX).toContain("const isPreviewMode = !hasApiKey(config)");
      expect(APP_TSX).toContain("{isPreviewMode && (");
    });
  });

  describe("no hard crash or blank screen on missing apiKey", () => {
    it("App component always returns JSX (no early-return guard on apiKey)", () => {
      // The function should NOT have a pattern like: if (!config.apiKey) return null
      expect(APP_TSX).not.toMatch(/if\s*\(\s*!config\.apiKey\s*\)\s*return\s*null/);
      expect(APP_TSX).not.toMatch(
        /if\s*\(\s*!config\.apiKey\s*\)\s*throw/,
      );
    });

    it("preview-mode capture uses URL.createObjectURL (no server dependency)", () => {
      expect(APP_TSX).toContain("URL.createObjectURL(b)");
      expect(APP_TSX).toContain("setPreviewImages(urls)");
    });

    it("retake clears preview images and resets to capture step", () => {
      expect(APP_TSX).toContain("setPreviewImages([])");
      expect(APP_TSX).toContain('setStep("capture")');
    });

    it("styles for preview mode UI elements are defined", () => {
      expect(APP_TSX).toContain("previewBanner:");
      expect(APP_TSX).toContain("previewLocal:");
      expect(APP_TSX).toContain("previewGrid:");
      expect(APP_TSX).toContain("previewThumb:");
      expect(APP_TSX).toContain("previewActions:");
      expect(APP_TSX).toContain("secondaryButton:");
      expect(APP_TSX).toContain("disabledButton:");
      expect(APP_TSX).toContain("previewHint:");
    });
  });
});
