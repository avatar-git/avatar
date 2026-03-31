# Likeness Validation Specification

## Purpose

Define the quality gates that determine whether a reconstructed identity package or a conformed MetaHuman character faithfully represents the real person.

## Pre-Conform Validation (after reconstruction, before Unreal)

| Metric | Threshold (Approve) | Threshold (Retry) | Threshold (Reject) | Source |
|--------|--------------------|--------------------|---------------------|--------|
| Shape consistency σ | < 0.3 | 0.3-0.6 | > 0.6 | MICA cross-view |
| ArcFace similarity (recon vs input) | > 0.88 | 0.75-0.88 | < 0.75 | InsightFace |
| Landmark stability | < 1.5px mean | 1.5-3px | > 3px | FLAME/MediaPipe |
| Expression neutrality | magnitude < 0.2 | 0.2-0.4 | > 0.4 | DECA expression |
| Texture coverage | > 85% face | 70-85% | < 70% | Projection pipeline |
| View count (usable) | >= 8 | 4-7 | < 4 | Capture session |
| Frontal view quality | sharpness > 0.6 | 0.4-0.6 | < 0.4 | Frame analysis |

### Decision Matrix
- **All APPROVE thresholds met:** → `QA_PRECHECK_PASSED` → submit to MetaHuman conform
- **Any metric in RETRY range, none REJECT:** → `QA_PRECHECK_FAILED` → retry reconstruction with adjusted config
- **Any metric in REJECT range:** → `REJECTED` → request additional capture or manual review
- **Max 2 retries:** after 2 failed retries → `NEEDS_MANUAL_REVIEW`

## Post-Conform Validation (after MetaHuman, before delivery)

| Metric | Threshold (Approve) | Threshold (Flag) | Threshold (Reject) | Source |
|--------|--------------------|--------------------|---------------------|--------|
| ArcFace similarity (input vs conform render) | > 0.80 | 0.70-0.80 | < 0.70 | InsightFace on renders |
| Landmark drift | < 3mm mean | 3-5mm | > 5mm | FLAME landmark comparison |
| Eye region drift | < 1.5mm | 1.5-3mm | > 3mm | Eye landmark subset |
| Lip region drift | < 2mm | 2-4mm | > 4mm | Lip landmark subset |
| Jawline drift | < 3mm | 3-6mm | > 6mm | Jaw landmark subset |
| Nose bridge drift | < 2mm | 2-4mm | > 4mm | Nose landmark subset |
| Asymmetry preservation | delta < 1mm vs input | 1-2mm | > 2mm | L/R landmark comparison |

### Post-Conform Decision Matrix
- **All APPROVE:** → `LIKENESS_CONFIRMED` → approve and deliver
- **Any FLAG, none REJECT:** → `LIKENESS_ACCEPTABLE_WITH_NOTES` → deliver with quality notes
- **Any REJECT:** → `LIKENESS_DRIFT_HIGH` → try different template or manual review

## Developer-Facing Explanation Templates

Mistral generates human-readable summaries from metrics:

### Approval
> "Identity reconstruction completed with high confidence (0.94). The reconstructed face closely matches the input photos across all measured regions. MetaHuman conform preserved 92% identity similarity. Package is ready for delivery."

### Partial Approval
> "Identity reconstruction completed. Overall confidence is good (0.87), but the left profile region has lower texture coverage (72%). The MetaHuman conform shows slight drift in the jawline area (3.2mm). Delivering with quality notes."

### Rejection
> "Identity reconstruction could not achieve sufficient quality. The input photos have inconsistent lighting (exposure variance 0.45) and limited side coverage (no right 45° view). Recommend recapturing with improved lighting and additional angles: right 45°, right 90°."

## Reason Codes

| Code | Stage | Meaning |
|------|-------|---------|
| LIKENESS_CONFIRMED | Post-conform | Identity preserved within all thresholds |
| LIKENESS_ACCEPTABLE_WITH_NOTES | Post-conform | Minor drift, delivered with notes |
| LIKENESS_DRIFT_HIGH | Post-conform | Significant identity loss in conform |
| CAPTURE_INSUFFICIENT | Pre-recon | Not enough quality views |
| CAPTURE_LIGHTING_POOR | Pre-recon | Lighting inconsistency too high |
| CAPTURE_COVERAGE_GAPS | Pre-recon | Missing required angle bins |
| RECONSTRUCTION_UNSTABLE | Pre-conform | Cross-view fusion variance too high |
| RECONSTRUCTION_LOW_IDENTITY | Pre-conform | ArcFace similarity below threshold |
| TEXTURE_INCOMPLETE | Pre-conform | Face texture coverage below 70% |
| EXPRESSION_NOT_NEUTRAL | Pre-conform | Expression magnitude too high |
| CONFORM_MESH_IMPORT_FAILED | Conform | Unreal could not import mesh |
| CONFORM_PLUGIN_ERROR | Conform | MetaHuman plugin failure |
| CONFORM_TIMEOUT | Conform | Exceed time limit |
