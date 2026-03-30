/**
 * Deep Stack Job Store Wiring Validation
 *
 * Verifies that deep-stack.ts uses the persistent jobStore
 * instead of an in-memory Map for job state.
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");

describe("Deep Stack uses persistent jobStore, not in-memory Map", () => {
  const deepStack = fs.readFileSync(
    path.join(ROOT, "packages/server/src/api/deep-stack.ts"),
    "utf-8"
  );

  it("imports jobStore from lib/job-store", () => {
    expect(deepStack).toContain("import { jobStore");
    expect(deepStack).toContain("from '../lib/job-store.js'");
  });

  it("does NOT have in-memory Map<string, DeepStackJob>", () => {
    expect(deepStack).not.toContain("new Map<string, DeepStackJob>");
  });

  it("POST /avatar/generate creates job via jobStore.create()", () => {
    expect(deepStack).toContain("await jobStore.create(");
    expect(deepStack).toContain("type: 'deep_stack'");
  });

  it("GET /avatar/status reads via jobStore.get()", () => {
    expect(deepStack).toContain("await jobStore.get(req.params.id)");
  });

  it("GET /avatar/delivery reads via jobStore.get()", () => {
    expect(deepStack).toContain("await jobStore.get(req.params.id)");
  });

  it("pipeline updates via jobStore.update(), not direct mutation", () => {
    expect(deepStack).toContain("await jobStore.update(jobId,");
    // Should NOT have direct job.status mutations
    expect(deepStack).not.toMatch(/\bjob\.status\s*=/);
    expect(deepStack).not.toMatch(/\bjob\.progress\s*=/);
    expect(deepStack).not.toMatch(/\bjob\.stage\s*=/);
  });

  it("uses deliveryBuffers Map only for binary GLB data (not job state)", () => {
    expect(deepStack).toContain("const deliveryBuffers = new Map<string, Buffer>()");
    expect(deepStack).toContain("deliveryBuffers.set(jobId, glbBuffer)");
  });

  it("updateStage function uses jobStore.update()", () => {
    expect(deepStack).toContain("async function updateStage(jobId: string");
    expect(deepStack).toContain("await jobStore.update(jobId,");
  });

  it("pipeline completion uses jobStore.update with COMPLETED status", () => {
    expect(deepStack).toContain("status: 'COMPLETED'");
    expect(deepStack).toContain("progress: 100");
  });

  it("pipeline failure uses jobStore.update with FAILED status", () => {
    expect(deepStack).toContain("status: 'FAILED'");
  });
});

describe("jobStore library exists and is exported", () => {
  it("job-store.ts exists with correct interface", () => {
    const store = fs.readFileSync(
      path.join(ROOT, "packages/server/src/lib/job-store.ts"),
      "utf-8"
    );
    expect(store).toContain("export const jobStore");
    expect(store).toContain("async create(");
    expect(store).toContain("async get(");
    expect(store).toContain("async update(");
  });

  it("job-store exported from server index", () => {
    const index = fs.readFileSync(
      path.join(ROOT, "packages/server/src/index.ts"),
      "utf-8"
    );
    expect(index).toContain("export { jobStore }");
  });

  it("jobStore supports Prisma with in-memory fallback", () => {
    const store = fs.readFileSync(
      path.join(ROOT, "packages/server/src/lib/job-store.ts"),
      "utf-8"
    );
    expect(store).toContain("getPrisma()");
    expect(store).toContain("memoryFallback");
    expect(store).toContain("usingFallback");
  });
});
