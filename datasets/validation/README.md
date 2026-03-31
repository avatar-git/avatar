# Validation Dataset

Golden test cases for QA calibration of the Mistral-driven review pipeline.

## Structure

- `golden_cases.json` — 20 reconstruction review golden cases spanning quality bands (excellent, good, borderline, poor, ambiguous, reject). Each case is a `ReconstructionReviewBundle` with expected decision metadata.
- `post_conform_golden_cases.json` — 10 post-conform review golden cases covering likeness-preserved, minor-drift, significant-drift, ambiguous, and reject scenarios.

## Case Shape

Each golden case includes:

- `id` — Unique identifier (e.g., `golden_001`)
- `label` — Human-readable description of the scenario
- `qualityBand` — Quality tier for grouping (reconstruction only)
- `expectedDecision` — The decision the pipeline should produce
- `expectedConfidenceBand` — Expected confidence level (HIGH, MEDIUM, LOW)
- `expectedReasonCodes` — Expected reason codes in the output
- `bundle` — The structured review bundle matching `ReconstructionReviewBundle` or `PostConformReviewBundle`

## Usage

These files are consumed by:

1. `packages/server/src/mistral/shadow-runner.ts` — Shadow mode validation runner
2. `tests/mistral/prompt-regression.test.ts` — CI regression tests (must pass >= 80% accuracy)

## Maintenance

- Add new cases when edge cases are discovered in production
- Update expected decisions when thresholds are intentionally changed
- Run shadow mode before any prompt template change
