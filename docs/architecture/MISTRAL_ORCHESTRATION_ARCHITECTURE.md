# Mistral AI Orchestration Architecture

## Position in Platform

Mistral AI sits between the identity reconstruction layer and the Unreal MetaHuman conform layer as an evidence-driven orchestration and QA agent.

```
Identity Reconstruction (deterministic ML)
    ↓ structured outputs
Mistral AI Orchestration / QA Layer
    ↓ approved packages + decisions
Unreal MetaHuman Conform Worker
    ↓ conformed assets
Mistral AI Post-Conform Review
    ↓ approved or flagged
Asset Delivery to Developer
```

## What Mistral AI Does

| Responsibility | Input | Output | When |
|---------------|-------|--------|------|
| Evaluate capture quality | Capture session report (JSON) | approve / request-more-photos / reject | After upload |
| Evaluate reconstruction package | Identity package + confidence metrics | approve / retry / escalate | After reconstruction |
| Pre-conform QA review | Package quality scores, ArcFace similarity, landmarks | PASSED / FAILED + reason code | Before Unreal submit |
| Submit MetaHuman conform | Approved package reference | Conform job ID | On approval |
| Post-conform validation review | Conform diagnostics, renders, similarity scores | CONFIRMED / DRIFT_HIGH / MANUAL_REVIEW | After conform |
| Generate developer explanations | Internal metrics + reason codes | Human-readable summary | On every decision |
| Dispatch webhooks | Decision + artifacts | Webhook event payload | On state transitions |
| Branching and retry | Failure context | Retry with config change OR escalate | On failure |

## What Mistral AI Does NOT Do

- Does NOT reconstruct meshes or compute geometry
- Does NOT compute FLAME parameters directly
- Does NOT replace MICA, DECA, or any reconstruction model
- Does NOT replace MetaHuman conform
- Does NOT approve likeness without metric evidence (ArcFace similarity, landmark drift, confidence scores)
- Does NOT hallucinate quality assessments — all decisions trace to structured metrics

## Why Mistral AI (Direct) Instead of Mastra

Mistral is used directly via API (not through Mastra framework) because:
1. Tool-calling with structured I/O is Mistral's native capability
2. The orchestration is evidence-review, not open-ended generation
3. Direct integration avoids framework abstraction overhead
4. Mistral's function-calling supports typed tool schemas natively
5. The decision space is bounded: approve / retry / reject / escalate

## Integration Pattern

```typescript
// Mistral reviews structured evidence, not raw images
const review = await mistral.chat({
  model: 'mistral-large-latest',
  messages: [
    { role: 'system', content: QA_SYSTEM_PROMPT },
    { role: 'user', content: JSON.stringify(packageMetrics) }
  ],
  tools: [
    { function: { name: 'approve_asset', parameters: {...} } },
    { function: { name: 'reject_asset', parameters: {...} } },
    { function: { name: 'request_additional_capture', parameters: {...} } },
    { function: { name: 'submit_metahuman_conform', parameters: {...} } },
    { function: { name: 'queue_manual_review', parameters: {...} } },
  ]
});
```

## Evidence Requirements

Mistral must receive structured metrics before making decisions:

| Metric | Source | Required |
|--------|--------|----------|
| Shape consistency (σ) | MICA fusion | Yes |
| ArcFace similarity (input vs recon) | InsightFace | Yes |
| Landmark stability (px) | FLAME/MediaPipe | Yes |
| Expression neutrality (magnitude) | DECA | Yes |
| Texture coverage (%) | Projection pipeline | Yes |
| View coverage map | Capture session | Yes |
| Per-region confidence | Reconstruction pipeline | Yes |
| Post-conform ArcFace similarity | InsightFace on renders | Yes (post-conform) |
| Landmark drift (mm) | FLAME comparison | Yes (post-conform) |

## Deployment

Mistral AI is called via API — it runs externally, not on platform GPU.
- Works in all deployment modes (demo, sandbox, production)
- Requires `MISTRAL_API_KEY` environment variable
- Latency: ~1-3s per review call (acceptable for async pipeline)
- Cost: per-token, metered as platform operational cost (not billed to developer)
