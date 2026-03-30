# Audit Method — Morphaze

> **Mode:** TARGETED (Iteration 1) | **Teams:** 12 | **Items:** ~320

---

## Method

1. **Canary Phase:** Leverages Iteration 0 findings as canary data (20 teams, 42 findings)
2. **Domain Agents:** 12 domain agents spawned with formal CHK-[DOMAIN]-xxxx items
3. **Inspection Standard:** Every item has falsifiable inspection statement with evidence requirement
4. **Verdicts:** PASS / FAIL / PARTIAL / BLOCKED / N/A with severity and confidence
5. **Cross-Pollination:** Dedicated agent finds cross-domain patterns after all domains complete
6. **Graduation:** Items that PASS with COMPLETE rating are graduated for future iterations

## Severity Calibration

| Severity | Definition |
|----------|-----------|
| CRITICAL | Blocks production. Data loss, security hole, billing error, tenant leak. |
| HIGH | Degrades core journey. Product lies, broken export, stale docs. |
| MEDIUM | Reduces quality. Slow rendering, UI inconsistency, missing edge cases. |
| LOW | Polish. Code style, minor logs, config cleanup. |

## Evidence Standard

Every verdict requires:
- File path(s) with line numbers
- What was inspected
- What was found
- Why it matters
- Confidence level (HIGH/MEDIUM/LOW)
