/**
 * Shadow Mode Runner — Sprint 7 Calibration
 *
 * Loads golden test cases, runs hard-rule + deterministic decision logic,
 * compares to expected outcomes, and produces a calibration report.
 *
 * Usage:
 *   npx ts-node shadow-runner.ts [pre-conform | post-conform | all]
 */

import * as fs from "fs";
import * as path from "path";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface HardRuleFailure {
  rule: string;
  threshold: number;
  actual: number;
  severity: string;
}

export interface PreConformBundle {
  jobId: string;
  tier: string;
  shapeConsistency: number;
  arcfaceSimilarity: number;
  landmarkStability: number;
  expressionNeutrality: number;
  textureCoverage: number;
  viewCount: number;
  perRegionConfidence: Record<string, number>;
  hardRuleResult: { passed: boolean; failures: HardRuleFailure[] };
  packageSchemaVersion: string;
}

export interface PostConformBundle {
  jobId: string;
  conformJobId: string;
  postConformSimilarity: number;
  landmarkDriftMm: number;
  perRegionDrift: Record<string, number>;
  hardRuleResult: { passed: boolean; failures: HardRuleFailure[] };
}

export interface GoldenCase {
  id: string;
  label: string;
  qualityBand?: string;
  expectedDecision: string;
  expectedConfidenceBand: string;
  expectedReasonCodes: string[];
  bundle: PreConformBundle | PostConformBundle;
}

export interface ShadowResult {
  caseId: string;
  label: string;
  expectedDecision: string;
  actualDecision: string;
  expectedConfidence: string;
  actualConfidence: string;
  match: boolean;
  reasoning: string;
}

export interface ShadowReport {
  stage: string;
  timestamp: string;
  totalCases: number;
  matches: number;
  mismatches: number;
  accuracy: number;
  falseApproves: number;
  hardRuleViolations: number;
  results: ShadowResult[];
}

// ---------------------------------------------------------------------------
// File resolution — search several relative paths
// ---------------------------------------------------------------------------

const SEARCH_ROOTS = [
  process.cwd(),
  path.resolve(__dirname, "../../../.."),      // repo root from packages/server/src/mistral
  path.resolve(__dirname, "../../../../.."),   // one more level up
];

function findFile(relativePath: string): string {
  for (const root of SEARCH_ROOTS) {
    const candidate = path.join(root, relativePath);
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `Cannot locate ${relativePath} in any of: ${SEARCH_ROOTS.join(", ")}`
  );
}

function loadGoldenCases(relativePath: string): GoldenCase[] {
  const filePath = findFile(relativePath);
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as GoldenCase[];
}

// ---------------------------------------------------------------------------
// Deterministic decision logic (no Mistral API key required)
// ---------------------------------------------------------------------------

function isPreConform(b: PreConformBundle | PostConformBundle): b is PreConformBundle {
  return "arcfaceSimilarity" in b;
}

export function deterministicDecision(
  goldenCase: GoldenCase
): { decision: string; confidence: string; reasoning: string } {
  const b = goldenCase.bundle;

  // Hard-rule gate — always checked first
  if (!b.hardRuleResult.passed) {
    const failedRules = b.hardRuleResult.failures.map((f) => f.rule).join(", ");
    return {
      decision: "REJECT",
      confidence: "HIGH",
      reasoning: `Hard-rule block: ${failedRules}`,
    };
  }

  if (isPreConform(b)) {
    return preConformDecision(b);
  }
  return postConformDecision(b as PostConformBundle);
}

function preConformDecision(
  b: PreConformBundle
): { decision: string; confidence: string; reasoning: string } {
  // Poor: arcface < 0.75 or viewCount < 3
  if (b.arcfaceSimilarity < 0.75 || b.viewCount < 3) {
    return {
      decision: "REQUEST_RECAPTURE",
      confidence: "HIGH",
      reasoning: `Poor quality: arcface=${b.arcfaceSimilarity}, views=${b.viewCount}`,
    };
  }

  // Excellent: arcface > 0.88, shape < 0.3, texture > 0.85, expression < 0.2
  if (
    b.arcfaceSimilarity > 0.88 &&
    b.shapeConsistency < 0.3 &&
    b.textureCoverage > 0.85 &&
    b.expressionNeutrality < 0.2
  ) {
    return {
      decision: "APPROVE",
      confidence: "HIGH",
      reasoning: `Excellent: arcface=${b.arcfaceSimilarity}, shape=${b.shapeConsistency}, texture=${b.textureCoverage}`,
    };
  }

  // Good: arcface > 0.75, shape < 0.6, texture > 0.7
  if (
    b.arcfaceSimilarity > 0.75 &&
    b.shapeConsistency < 0.6 &&
    b.textureCoverage > 0.7
  ) {
    return {
      decision: "APPROVE",
      confidence: "MEDIUM",
      reasoning: `Good: arcface=${b.arcfaceSimilarity}, shape=${b.shapeConsistency}, texture=${b.textureCoverage}`,
    };
  }

  // Borderline: arcface > 0.75, texture < 0.7 or shape > 0.5
  if (
    b.arcfaceSimilarity > 0.75 &&
    (b.textureCoverage < 0.7 || b.shapeConsistency > 0.5)
  ) {
    return {
      decision: "REFINE",
      confidence: "MEDIUM",
      reasoning: `Borderline: arcface=${b.arcfaceSimilarity}, texture=${b.textureCoverage}, shape=${b.shapeConsistency}`,
    };
  }

  // Ambiguous: everything else
  return {
    decision: "MANUAL_REVIEW",
    confidence: "LOW",
    reasoning: `Ambiguous: no clear band — arcface=${b.arcfaceSimilarity}, shape=${b.shapeConsistency}, texture=${b.textureCoverage}`,
  };
}

function postConformDecision(
  b: PostConformBundle
): { decision: string; confidence: string; reasoning: string } {
  const sim = b.postConformSimilarity;
  const drift = b.landmarkDriftMm;

  // Reject: similarity < 0.65
  if (sim < 0.65) {
    return {
      decision: "REJECT",
      confidence: "HIGH",
      reasoning: `Post-conform reject: similarity=${sim}, drift=${drift}`,
    };
  }

  // High-confidence approve: similarity > 0.80 + drift < 3
  if (sim > 0.80 && drift < 3) {
    return {
      decision: "APPROVE",
      confidence: "HIGH",
      reasoning: `Post-conform excellent: similarity=${sim}, drift=${drift}`,
    };
  }

  // Approve with notes: 0.70-0.80 + drift < 5
  if (sim >= 0.70 && sim <= 0.80 && drift < 5) {
    return {
      decision: "APPROVE",
      confidence: "MEDIUM",
      reasoning: `Post-conform acceptable with notes: similarity=${sim}, drift=${drift}`,
    };
  }

  // Retry: similarity > 0.65
  if (sim >= 0.65 && sim < 0.70) {
    return {
      decision: "RETRY_CONFORM",
      confidence: "MEDIUM",
      reasoning: `Post-conform retry range: similarity=${sim}, drift=${drift}`,
    };
  }

  // Remaining cases (e.g. sim 0.70-0.80 with drift >= 5, or sim > 0.80 with drift >= 3)
  // fall through to manual review as ambiguous
  return {
    decision: "MANUAL_REVIEW",
    confidence: "LOW",
    reasoning: `Post-conform ambiguous: similarity=${sim}, drift=${drift}`,
  };
}

// ---------------------------------------------------------------------------
// Shadow validation runner
// ---------------------------------------------------------------------------

export function runShadowValidation(
  stage: "pre-conform" | "post-conform" | "all" = "all"
): ShadowReport[] {
  const reports: ShadowReport[] = [];

  if (stage === "pre-conform" || stage === "all") {
    const cases = loadGoldenCases("datasets/validation/golden_cases.json");
    reports.push(evaluateCases("pre-conform", cases));
  }

  if (stage === "post-conform" || stage === "all") {
    const cases = loadGoldenCases(
      "datasets/validation/post_conform_golden_cases.json"
    );
    reports.push(evaluateCases("post-conform", cases));
  }

  return reports;
}

function evaluateCases(stage: string, cases: GoldenCase[]): ShadowReport {
  const results: ShadowResult[] = [];
  let matches = 0;
  let falseApproves = 0;
  let hardRuleViolations = 0;

  for (const gc of cases) {
    const { decision, confidence, reasoning } = deterministicDecision(gc);

    const decisionMatch = decision === gc.expectedDecision;
    if (decisionMatch) matches++;

    // A false approve is when we approve but the expected decision is not approve
    if (
      decision === "APPROVE" &&
      gc.expectedDecision !== "APPROVE"
    ) {
      falseApproves++;
    }

    // Hard-rule violation: approving when hard rules failed
    if (
      !gc.bundle.hardRuleResult.passed &&
      decision === "APPROVE"
    ) {
      hardRuleViolations++;
    }

    results.push({
      caseId: gc.id,
      label: gc.label,
      expectedDecision: gc.expectedDecision,
      actualDecision: decision,
      expectedConfidence: gc.expectedConfidenceBand,
      actualConfidence: confidence,
      match: decisionMatch,
      reasoning,
    });
  }

  return {
    stage,
    timestamp: new Date().toISOString(),
    totalCases: cases.length,
    matches,
    mismatches: cases.length - matches,
    accuracy: cases.length > 0 ? matches / cases.length : 0,
    falseApproves,
    hardRuleViolations,
    results,
  };
}

// ---------------------------------------------------------------------------
// Report formatting
// ---------------------------------------------------------------------------

export function formatReport(report: ShadowReport): string {
  const lines: string[] = [];
  const pct = (report.accuracy * 100).toFixed(1);

  lines.push(`=== Shadow Calibration Report: ${report.stage} ===`);
  lines.push(`Timestamp : ${report.timestamp}`);
  lines.push(`Total     : ${report.totalCases}`);
  lines.push(`Matches   : ${report.matches}`);
  lines.push(`Mismatches: ${report.mismatches}`);
  lines.push(`Accuracy  : ${pct}%`);
  lines.push(`False Approves    : ${report.falseApproves}`);
  lines.push(`Hard-Rule Bypasses: ${report.hardRuleViolations}`);
  lines.push("");
  lines.push("| Case ID       | Label                                  | Expected          | Actual            | Match |");
  lines.push("|---------------|----------------------------------------|-------------------|-------------------|-------|");

  for (const r of report.results) {
    const matchStr = r.match ? "YES" : " NO";
    lines.push(
      `| ${r.caseId.padEnd(13)} | ${r.label.padEnd(38)} | ${r.expectedDecision.padEnd(17)} | ${r.actualDecision.padEnd(17)} | ${matchStr}  |`
    );
  }

  if (report.mismatches > 0) {
    lines.push("");
    lines.push("--- Mismatch Details ---");
    for (const r of report.results.filter((x) => !x.match)) {
      lines.push(`  ${r.caseId}: expected=${r.expectedDecision} got=${r.actualDecision} — ${r.reasoning}`);
    }
  }

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// CLI entry point
// ---------------------------------------------------------------------------

if (require.main === module) {
  const arg = (process.argv[2] || "all") as "pre-conform" | "post-conform" | "all";
  const reports = runShadowValidation(arg);
  for (const rpt of reports) {
    console.log(formatReport(rpt));
    console.log("");
  }
  const allPassed = reports.every((r) => r.falseApproves === 0 && r.hardRuleViolations === 0);
  process.exit(allPassed ? 0 : 1);
}
