/**
 * Server Job Store Migration — Complete Validation
 *
 * Verifies that ALL server API files that previously used in-memory Map
 * for job storage have been migrated to the persistent jobStore.
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");
const API_DIR = path.join(ROOT, "packages/server/src/api");

describe("No in-memory Map job stores remain in server API", () => {
  const apiFiles = [
    "deep-stack.ts",
    "generate.ts",
    "from-embeddings.ts",
  ];

  for (const file of apiFiles) {
    describe(file, () => {
      const content = fs.readFileSync(path.join(API_DIR, file), "utf-8");

      it(`does not contain 'const jobs = new Map'`, () => {
        expect(content).not.toMatch(/const jobs = new Map/);
      });

      it(`does not mutate job.status directly`, () => {
        expect(content).not.toMatch(/\bjob\.status\s*=/);
      });

      it(`imports jobStore`, () => {
        expect(content).toContain("jobStore");
      });
    });
  }
});

describe("generate.ts uses jobStore correctly", () => {
  const content = fs.readFileSync(path.join(API_DIR, "generate.ts"), "utf-8");

  it("creates jobs via jobStore.create()", () => {
    expect(content).toContain("await jobStore.create(");
    expect(content).toContain("type: 'generate'");
  });

  it("reads parent job via jobStore.get() for refine", () => {
    expect(content).toContain("await jobStore.get(body.jobId)");
  });

  it("updates status via jobStore.update()", () => {
    expect(content).toContain("await jobStore.update(jobId,");
  });

  it("reads job in status endpoint via jobStore.get()", () => {
    expect(content).toContain("await jobStore.get(String(req.params.jobId))");
  });
});

describe("from-embeddings.ts uses jobStore correctly", () => {
  const content = fs.readFileSync(path.join(API_DIR, "from-embeddings.ts"), "utf-8");

  it("creates jobs via jobStore.create()", () => {
    expect(content).toContain("await jobStore.create(");
    expect(content).toContain("type: 'embeddings'");
  });

  it("updates completion via jobStore.update()", () => {
    expect(content).toContain("status: 'COMPLETED'");
    expect(content).toContain("progress: 100");
  });

  it("updates failure via jobStore.update()", () => {
    expect(content).toContain("status: 'FAILED'");
  });
});
