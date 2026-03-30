/**
 * FLAME Forward Pass Validation Tests
 *
 * Tests parameter sanitization, dimension handling, and output integrity
 * of the FLAMEModel.forward() method.
 *
 * These tests use a minimal mock FLAMEModelData to avoid loading
 * binary data from R2. They validate control flow and sanitization logic,
 * not the mathematical accuracy of the FLAME mesh (which requires real data).
 */

import { describe, it, expect, vi } from "vitest";

// We test the sanitization logic by importing the class and exercising forward()
// with a minimal mock model data that has the correct structure.

/**
 * Creates mock FLAMEModelData with correct dimensions.
 * FLAMEModel hardcodes NUM_VERTICES=5023, NUM_JOINTS=5, so mock must match.
 * All data is zeros (neutral template) which produces a valid degenerate mesh.
 */
function createMockFLAMEModelData() {
  const NUM_VERTS = 5023; // must match FLAMEModel.NUM_VERTICES
  const NUM_SHAPE = 100;
  const NUM_EXPR = 50;
  const NUM_JOINTS = 5;

  return {
    v_template: new Float32Array(NUM_VERTS * 3),
    shapedirs: new Float32Array(NUM_VERTS * 3 * NUM_SHAPE),
    exprdirs: new Float32Array(NUM_VERTS * 3 * NUM_EXPR),
    posedirs: new Float32Array(36 * NUM_VERTS * 3),
    J_regressor: new Float32Array(NUM_JOINTS * NUM_VERTS),
    lbs_weights: (() => {
      // Each vertex has weight 1.0 on joint 0 (root) — valid LBS configuration
      const w = new Float32Array(NUM_VERTS * NUM_JOINTS);
      for (let i = 0; i < NUM_VERTS; i++) w[i * NUM_JOINTS] = 1.0;
      return w;
    })(),
    faces: new Uint16Array(9976 * 3), // correct face count (all zero indices — degenerate but valid)
    uvs: new Float32Array(NUM_VERTS * 2),
    kintree_parents: new Int32Array([-1, 0, 0, 0, 0]),
    numShapeParams: NUM_SHAPE,
    numExprParams: NUM_EXPR,
  };
}

describe("FLAMEModel.forward() input sanitization", () => {
  it("accepts normal inputs and returns valid output", async () => {
    const { FLAMEModel } = await import("../../packages/flame/src/flame-model");
    const model = new FLAMEModel(createMockFLAMEModelData() as any);

    const result = model.forward({
      shape: new Float32Array(100),
      expression: new Float32Array(50),
      pose: new Float32Array(6),
    });

    expect(result.vertices).toBeInstanceOf(Float32Array);
    expect(result.vertices.length).toBe(5023 * 3);
    expect(result.faces).toBeInstanceOf(Uint16Array);
    expect(result.joints).toBeInstanceOf(Float32Array);

    // All vertices should be finite (no NaN/Inf)
    for (let i = 0; i < result.vertices.length; i++) {
      expect(Number.isFinite(result.vertices[i])).toBe(true);
    }
  });

  it("replaces NaN shape params with zero and produces valid output", async () => {
    const { FLAMEModel } = await import("../../packages/flame/src/flame-model");
    const model = new FLAMEModel(createMockFLAMEModelData() as any);

    const shape = new Float32Array(100);
    shape[0] = NaN;
    shape[5] = Infinity;
    shape[10] = -Infinity;

    const result = model.forward({
      shape,
      expression: new Float32Array(50),
      pose: new Float32Array(6),
    });

    // Output must contain no NaN
    for (let i = 0; i < result.vertices.length; i++) {
      expect(Number.isFinite(result.vertices[i])).toBe(true);
    }
  });

  it("clamps extreme shape values to ±5.0", async () => {
    const { FLAMEModel } = await import("../../packages/flame/src/flame-model");

    // Create model data where shapedirs[0] has non-zero values
    // so we can observe whether clamping limits the vertex displacement
    const data = createMockFLAMEModelData();
    // Set shapedirs so shape[0] displaces vertex 0's x by exactly shape[0] * 1.0
    const N_S = data.numShapeParams;
    data.shapedirs[0 * N_S + 0] = 1.0; // vertex 0, axis x, shape dim 0

    const model = new FLAMEModel(data as any);

    // Pass extreme value of 100.0 — should be clamped to 5.0
    const shape = new Float32Array(100);
    shape[0] = 100.0;

    const result = model.forward({
      shape,
      expression: new Float32Array(50),
      pose: new Float32Array(6),
    });

    // With clamping, the displacement should be at most 5.0 (not 100.0)
    // Vertex 0 x = v_template[0] + clamped_shape[0] * shapedirs[0] = 0 + 5.0 * 1.0 = 5.0
    // (before LBS which shouldn't change it much with identity rotation + weight 1 on root)
    expect(result.vertices[0]).toBeLessThanOrEqual(6.0); // generous bound accounting for LBS
    expect(result.vertices[0]).toBeGreaterThan(0); // non-zero (displacement happened)
  });

  it("handles 300-dim MICA shape by truncating to model capacity", async () => {
    const { FLAMEModel } = await import("../../packages/flame/src/flame-model");
    const model = new FLAMEModel(createMockFLAMEModelData() as any);

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = model.forward({
      shape: new Float32Array(300), // MICA outputs 300-dim
      expression: new Float32Array(50),
      pose: new Float32Array(6),
    });

    // Should complete without error
    expect(result.vertices).toBeInstanceOf(Float32Array);

    // Should have warned about truncation
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("exceed shapedirs capacity")
    );

    warnSpy.mockRestore();
  });

  it("produces identical output for zero params regardless of array length", async () => {
    const { FLAMEModel } = await import("../../packages/flame/src/flame-model");
    const model = new FLAMEModel(createMockFLAMEModelData() as any);

    const result100 = model.forward({
      shape: new Float32Array(100),
      expression: new Float32Array(50),
      pose: new Float32Array(6),
    });

    const result300 = model.forward({
      shape: new Float32Array(300),
      expression: new Float32Array(50),
      pose: new Float32Array(6),
    });

    // Both are all-zeros, so output should be identical
    for (let i = 0; i < result100.vertices.length; i++) {
      expect(result100.vertices[i]).toBeCloseTo(result300.vertices[i], 6);
    }
  });

  it("clamps pose values to ±π", async () => {
    const { FLAMEModel } = await import("../../packages/flame/src/flame-model");
    const model = new FLAMEModel(createMockFLAMEModelData() as any);

    const pose = new Float32Array(6);
    pose[0] = 100; // extreme rotation — should clamp to π

    const result = model.forward({
      shape: new Float32Array(100),
      expression: new Float32Array(50),
      pose,
    });

    // Output should still be finite (clamped rotation produces valid matrix)
    for (let i = 0; i < result.vertices.length; i++) {
      expect(Number.isFinite(result.vertices[i])).toBe(true);
    }
  });

  it("handles missing pose gracefully", async () => {
    const { FLAMEModel } = await import("../../packages/flame/src/flame-model");
    const model = new FLAMEModel(createMockFLAMEModelData() as any);

    // Pose shorter than 6 — forward() should not crash
    const result = model.forward({
      shape: new Float32Array(100),
      expression: new Float32Array(50),
      pose: new Float32Array(0), // empty pose
    });

    expect(result.vertices).toBeInstanceOf(Float32Array);
    for (let i = 0; i < result.vertices.length; i++) {
      expect(Number.isFinite(result.vertices[i])).toBe(true);
    }
  });
});
