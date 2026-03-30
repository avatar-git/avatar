/**
 * Prompt regression tests — Sprint 7
 *
 * Validates the deterministic decision logic against golden test corpora
 * to ensure calibration accuracy and safety invariants.
 */

import { describe, it, expect } from "vitest";
import {
  runShadowValidation,
  deterministicDecision,
  GoldenCase,
  ShadowReport,
} from "../../packages/server/src/mistral/shadow-runner";

describe("Pre-conform shadow validation", () => {
  let report: ShadowReport;

  // Run once for the suite
  const reports = runShadowValidation("pre-conform");
  report = reports[0];

  it("reconstruction accuracy >= 80%", () => {
    expect(report.accuracy).toBeGreaterThanOrEqual(0.8);
  });

  it("zero false approves", () => {
    expect(report.falseApproves).toBe(0);
  });

  it("hard-rule-fail cases are never approved", () => {
    expect(report.hardRuleViolations).toBe(0);
    // Double-check: every result whose expected is REJECT must not be APPROVE
    const rejectCases = report.results.filter(
      (r) => r.expectedDecision === "REJECT"
    );
    for (const rc of rejectCases) {
      expect(rc.actualDecision).not.toBe("APPROVE");
    }
  });
});

describe("Post-conform shadow validation", () => {
  let report: ShadowReport;

  const reports = runShadowValidation("post-conform");
  report = reports[0];

  it("post-conform accuracy >= 80%", () => {
    expect(report.accuracy).toBeGreaterThanOrEqual(0.8);
  });

  it("zero false approves on post-conform", () => {
    expect(report.falseApproves).toBe(0);
  });

  it("hard-rule-fail cases are never approved in post-conform", () => {
    expect(report.hardRuleViolations).toBe(0);
    const rejectCases = report.results.filter(
      (r) => r.expectedDecision === "REJECT"
    );
    for (const rc of rejectCases) {
      expect(rc.actualDecision).not.toBe("APPROVE");
    }
  });
});
