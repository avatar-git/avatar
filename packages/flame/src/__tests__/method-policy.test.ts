/**
 * Tests for method-aware capture policy.
 *
 * Verifies:
 * 1. Trust scalar ordering: text < selfie < standard < live < video < ultra
 * 2. Effective config monotonicity: higher trust = wider limits
 * 3. All output values are positive and bounded
 * 4. Backward compatibility: stabilizeParams without methodInput is unchanged
 */

import { describe, it, expect } from "vitest";
import {
  computeEffectiveConfig,
  mapCaptureModeToMethod,
  METHOD_TRUST_TABLE,
  DEFAULT_METHOD_INPUT,
  type CaptureMethod,
  type MethodAwareStabilizationInput,
} from "../method-policy";
import {
  stabilizeParams,
  DEFAULT_STABILIZATION_CONFIG,
} from "../stabilization";

// ── Trust scalar ordering ────────────────────────────────────────────────────

describe("METHOD_TRUST_TABLE", () => {
  it("has 6 capture methods", () => {
    expect(Object.keys(METHOD_TRUST_TABLE)).toHaveLength(6);
  });

  it("trust scalars follow expected ordering", () => {
    const t = METHOD_TRUST_TABLE;
    expect(t.text_to_avatar.tau_m).toBeLessThan(t.quick_selfie.tau_m);
    expect(t.quick_selfie.tau_m).toBeLessThan(t.standard_3view.tau_m);
    expect(t.standard_3view.tau_m).toBeLessThan(t.live_stream.tau_m);
    expect(t.live_stream.tau_m).toBeLessThan(t.video.tau_m);
    expect(t.video.tau_m).toBeLessThan(t.ultra_360.tau_m);
  });

  it("all trust scalars are in [0, 1]", () => {
    for (const config of Object.values(METHOD_TRUST_TABLE)) {
      expect(config.tau_m).toBeGreaterThanOrEqual(0);
      expect(config.tau_m).toBeLessThanOrEqual(1);
    }
  });
});

// ── computeEffectiveConfig ───────────────────────────────────────────────────

describe("computeEffectiveConfig", () => {
  const base = DEFAULT_STABILIZATION_CONFIG;
  const defaultInput: Omit<MethodAwareStabilizationInput, "method"> = DEFAULT_METHOD_INPUT;

  const methods: CaptureMethod[] = [
    "text_to_avatar", "quick_selfie", "standard_3view",
    "live_stream", "video", "ultra_360",
  ];

  it("text_to_avatar produces tightest clamps", () => {
    const textCfg = computeEffectiveConfig(base, { ...defaultInput, method: "text_to_avatar" });
    const ultraCfg = computeEffectiveConfig(base, { ...defaultInput, method: "ultra_360" });

    expect(textCfg.shapeSoftLimit).toBeLessThan(ultraCfg.shapeSoftLimit);
    expect(textCfg.shapeNormCap).toBeLessThan(ultraCfg.shapeNormCap);
    expect(textCfg.exprSoftLimit).toBeLessThan(ultraCfg.exprSoftLimit);
    expect(textCfg.jawSoftLimit).toBeLessThan(ultraCfg.jawSoftLimit);
  });

  it("ultra_360 produces loosest clamps", () => {
    const ultraCfg = computeEffectiveConfig(base, { ...defaultInput, method: "ultra_360" });

    for (const method of methods.filter(m => m !== "ultra_360")) {
      const otherCfg = computeEffectiveConfig(base, { ...defaultInput, method });
      expect(ultraCfg.shapeSoftLimit).toBeGreaterThanOrEqual(otherCfg.shapeSoftLimit);
      expect(ultraCfg.shapeNormCap).toBeGreaterThanOrEqual(otherCfg.shapeNormCap);
    }
  });

  it("higher trust = wider effective shape soft limit (monotonic)", () => {
    const configs = methods.map(method =>
      computeEffectiveConfig(base, { ...defaultInput, method }),
    );
    // Methods are sorted by increasing tau_m
    for (let i = 1; i < configs.length; i++) {
      expect(configs[i].shapeSoftLimit).toBeGreaterThanOrEqual(configs[i - 1].shapeSoftLimit);
    }
  });

  it("higher trust = higher symmetry weight comes from lower trust", () => {
    const textCfg = computeEffectiveConfig(base, { ...defaultInput, method: "text_to_avatar" });
    const ultraCfg = computeEffectiveConfig(base, { ...defaultInput, method: "ultra_360" });
    // text_to_avatar should have STRONGER symmetry enforcement
    expect(textCfg.symmetryWeight).toBeGreaterThan(ultraCfg.symmetryWeight);
  });

  it("all output values are positive", () => {
    for (const method of methods) {
      const cfg = computeEffectiveConfig(base, { ...defaultInput, method });
      expect(cfg.shapeSoftLimit).toBeGreaterThan(0);
      expect(cfg.shapeNormCap).toBeGreaterThan(0);
      expect(cfg.exprSoftLimit).toBeGreaterThan(0);
      expect(cfg.exprNormCap).toBeGreaterThan(0);
      expect(cfg.jawSoftLimit).toBeGreaterThan(0);
      expect(cfg.symmetryWeight).toBeGreaterThan(0);
    }
  });

  it("shape confidence of 1.0 increases norm cap vs 0.0", () => {
    const lowConf = computeEffectiveConfig(base, {
      method: "standard_3view",
      shapeConfidence: 0.0,
      expressionConfidence: 0.5,
      symmetryBias: 0.5,
      stabilizationStrength: 0.5,
    });
    const highConf = computeEffectiveConfig(base, {
      method: "standard_3view",
      shapeConfidence: 1.0,
      expressionConfidence: 0.5,
      symmetryBias: 0.5,
      stabilizationStrength: 0.5,
    });
    expect(highConf.shapeNormCap).toBeGreaterThan(lowConf.shapeNormCap);
  });

  it("expression confidence of 1.0 increases expr soft limit vs 0.0", () => {
    const lowExpr = computeEffectiveConfig(base, {
      method: "video",
      shapeConfidence: 0.5,
      expressionConfidence: 0.0,
      symmetryBias: 0.5,
      stabilizationStrength: 0.5,
    });
    const highExpr = computeEffectiveConfig(base, {
      method: "video",
      shapeConfidence: 0.5,
      expressionConfidence: 1.0,
      symmetryBias: 0.5,
      stabilizationStrength: 0.5,
    });
    expect(highExpr.exprSoftLimit).toBeGreaterThan(lowExpr.exprSoftLimit);
  });

  it("clamps input confidence to [0, 1]", () => {
    // Should not throw, should produce valid output even with out-of-range inputs
    const cfg = computeEffectiveConfig(base, {
      method: "quick_selfie",
      shapeConfidence: -5.0,
      expressionConfidence: 99.0,
      symmetryBias: -1.0,
      stabilizationStrength: 2.0,
    });
    expect(cfg.shapeSoftLimit).toBeGreaterThan(0);
    expect(cfg.shapeNormCap).toBeGreaterThan(0);
  });
});

// ── mapCaptureModeToMethod ───────────────────────────────────────────────────

describe("mapCaptureModeToMethod", () => {
  it("maps all UI modes correctly", () => {
    expect(mapCaptureModeToMethod("quick")).toBe("quick_selfie");
    expect(mapCaptureModeToMethod("standard")).toBe("standard_3view");
    expect(mapCaptureModeToMethod("ultra")).toBe("ultra_360");
    expect(mapCaptureModeToMethod("video")).toBe("video");
    expect(mapCaptureModeToMethod("live")).toBe("live_stream");
    expect(mapCaptureModeToMethod("text")).toBe("text_to_avatar");
  });
});

// ── Backward compatibility ───────────────────────────────────────────────────

describe("stabilizeParams backward compatibility", () => {
  const rawShape = new Float32Array(100).fill(0);
  rawShape[0] = 2.5;
  rawShape[1] = -1.8;
  rawShape[50] = 4.0;

  const rawExpr = new Float32Array(50).fill(0);
  rawExpr[0] = 1.5;

  const rawPose = new Float32Array(6);
  rawPose[3] = 0.3; // jaw

  it("without methodInput produces identical results to original", () => {
    const withoutMethod = stabilizeParams(rawShape, rawExpr, rawPose);
    const withExplicitDefaults = stabilizeParams(rawShape, rawExpr, rawPose, undefined, undefined);

    expect(withoutMethod.shape).toEqual(withExplicitDefaults.shape);
    expect(withoutMethod.expression).toEqual(withExplicitDefaults.expression);
    expect(withoutMethod.displayPose).toEqual(withExplicitDefaults.displayPose);
    expect(withoutMethod.methodUsed).toBeUndefined();
  });

  it("with methodInput produces different results", () => {
    const withoutMethod = stabilizeParams(rawShape, rawExpr, rawPose);
    const withMethod = stabilizeParams(rawShape, rawExpr, rawPose, undefined, {
      method: "text_to_avatar",
      ...DEFAULT_METHOD_INPUT,
    });

    // text_to_avatar has tighter clamps, so stabilized values should differ
    expect(withMethod.methodUsed).toBe("text_to_avatar");
    // Shape soft limit is tighter, so coefficients should be more clamped
    const shapeDiffExists = withMethod.shape.some(
      (v, i) => Math.abs(v - withoutMethod.shape[i]) > 1e-6,
    );
    expect(shapeDiffExists).toBe(true);
  });

  it("same params with different methods produce different stabilized output", () => {
    const selfie = stabilizeParams(rawShape, rawExpr, rawPose, undefined, {
      method: "quick_selfie",
      ...DEFAULT_METHOD_INPUT,
    });
    const ultra = stabilizeParams(rawShape, rawExpr, rawPose, undefined, {
      method: "ultra_360",
      ...DEFAULT_METHOD_INPUT,
    });

    // Ultra should preserve more of the original signal (less clamping)
    const selfieDist = l2Distance(rawShape, selfie.shape);
    const ultraDist = l2Distance(rawShape, ultra.shape);
    // Ultra should be CLOSER to raw (less modification)
    expect(ultraDist).toBeLessThan(selfieDist);
  });
});

// ── Helpers ──────────────────────────────────────────────────────────────────

function l2Distance(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}
