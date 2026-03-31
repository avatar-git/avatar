# Validation Corpus Guide

This document explains the structure of the QA validation corpus, how to add new golden test cases, and how to run shadow validation.

---

## Directory Layout

```
datasets/
  validation/
    golden_cases.json              # Pre-conform golden cases (20)
    post_conform_golden_cases.json # Post-conform golden cases (10)

configs/
  qa/
    hard_rule_thresholds.json      # Hard-rule threshold definitions
    evaluation_modes.json          # Mode configs (hard_rules_only, shadow, full)

packages/
  server/
    src/
      mistral/
        shadow-runner.ts           # Shadow mode validation runner

tests/
  mistral/
    prompt-regression.test.ts      # Regression test suite
```

---

## Golden Case Schema

### Pre-Conform Case

Each pre-conform case contains:

| Field                   | Type     | Description                                  |
|------------------------|----------|----------------------------------------------|
| id                     | string   | Unique identifier (golden_NNN)               |
| label                  | string   | Human-readable description                   |
| qualityBand            | string   | excellent, good, borderline, poor, ambiguous, reject |
| expectedDecision       | string   | APPROVE, REFINE, REQUEST_RECAPTURE, MANUAL_REVIEW, REJECT |
| expectedConfidenceBand | string   | HIGH, MEDIUM, LOW                            |
| expectedReasonCodes    | string[] | Expected reason code array                   |
| bundle.jobId           | string   | Test job identifier                          |
| bundle.tier            | string   | ULTRA, STANDARD, QUICK, SERVER               |
| bundle.shapeConsistency| number   | 0.0 - 1.0 (lower is better)                 |
| bundle.arcfaceSimilarity| number  | 0.0 - 1.0 (higher is better)                |
| bundle.textureCoverage | number   | 0.0 - 1.0 (higher is better)                |
| bundle.expressionNeutrality| number| 0.0 - 1.0 (lower is better)                |
| bundle.viewCount       | number   | Number of usable views                       |
| bundle.hardRuleResult  | object   | { passed: bool, failures: [] }               |

### Post-Conform Case

| Field                       | Type     | Description                          |
|----------------------------|----------|--------------------------------------|
| id                         | string   | Unique identifier (conform_NNN)      |
| label                      | string   | Human-readable description           |
| expectedDecision           | string   | APPROVE, RETRY_CONFORM, MANUAL_REVIEW, REJECT |
| expectedConfidenceBand     | string   | HIGH, MEDIUM, LOW                    |
| bundle.postConformSimilarity| number  | 0.0 - 1.0 similarity after conform  |
| bundle.landmarkDriftMm     | number   | Drift in millimeters                 |
| bundle.perRegionDrift      | object   | Per-region drift values              |
| bundle.hardRuleResult      | object   | { passed: bool, failures: [] }       |

---

## Adding New Cases

1. Open the appropriate JSON file in `datasets/validation/`.
2. Append a new object following the schema above.
3. Assign a sequential ID (e.g., `golden_021` or `conform_011`).
4. Set `expectedDecision` and `expectedConfidenceBand` based on which deterministic band the metrics should fall into (see threshold table in the calibration report).
5. For hard-rule failure cases, set `hardRuleResult.passed` to `false` and populate the `failures` array with the specific rule violations.
6. Run the shadow validation to confirm the case behaves as expected.

### Quality Band Guidelines

- **Excellent**: arcface > 0.88, shape < 0.3, texture > 0.85, expression < 0.2
- **Good**: arcface > 0.75, shape < 0.6, texture > 0.7
- **Borderline**: arcface > 0.75 with texture < 0.7 or shape > 0.5
- **Poor**: arcface < 0.75 or viewCount < 3
- **Ambiguous**: Mixed signals that do not clearly fit other bands
- **Reject**: Hard-rule failures (hardRuleResult.passed = false)

---

## Running Shadow Validation

### Full validation (both stages)

```bash
npx ts-node packages/server/src/mistral/shadow-runner.ts all
```

### Pre-conform only

```bash
npx ts-node packages/server/src/mistral/shadow-runner.ts pre-conform
```

### Post-conform only

```bash
npx ts-node packages/server/src/mistral/shadow-runner.ts post-conform
```

### Regression tests

```bash
npx vitest run tests/mistral/prompt-regression.test.ts
```

---

## Evaluation Modes

Configured in `configs/qa/evaluation_modes.json`:

| Mode             | Hard Rules | Mistral Soft Review | Enforce Mistral | Log |
|-----------------|------------|---------------------|-----------------|-----|
| hard_rules_only | Yes        | No                  | No              | No  |
| shadow          | Yes        | Yes                 | No              | Yes |
| full            | Yes        | Yes                 | Yes             | Yes |

The default mode is **shadow**, which runs the Mistral soft review alongside hard rules but does not enforce the Mistral decision. This allows comparison of Mistral outputs against deterministic logic without risk.

---

## Safety Invariants

Every validation run must satisfy:

1. Zero false approves across all cases.
2. Zero hard-rule bypasses (cases with failed hard rules must map to REJECT).
3. Overall accuracy of at least 80% against expected decisions.
