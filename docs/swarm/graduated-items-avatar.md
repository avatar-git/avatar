# Graduated Items — Avatar

Items that have passed all checks and are now protected from regression.

| CHK ID | Description | Graduated At | Protected Files | Regression Test |
|--------|-------------|-------------|-----------------|-----------------|
| P0-14 | Durable job persistence (reconstruction) | 2026-03-30 | `reconstruction-store.ts`, `reconstruct.ts` | Prisma write-through with fallback |
| P0-16 | Real health probes + metrics export | 2026-03-30 | `health.ts`, `metrics.ts`, `api/health.ts` | Probe timeout, Prometheus format |
| P0-19 | Model integrity verification | 2026-03-30 | `manifest-loader.ts`, `pipeline.ts`, `ml.worker.ts`, `r2-loader.ts` | SHA256 from manifest |
| P0-01 | CI browser-first boundary enforcement | 2026-03-30 | `check-browser-boundary.sh` | 26 patterns, 8 deps, 7 env vars |
| P0-13 | Schema versioning + Zod validation | 2026-03-30 | `schemas/index.ts`, `middleware/validate.ts` | Zod on reconstruct routes |
| W0-2 | .gitignore hardening for .env patterns | 2026-03-30 | `.gitignore` | .env* catch-all patterns |
| W1-1 | False claim removal from landing page | 2026-03-30 | `page.tsx`, `useAvatarPipeline.ts` | grep: zero matches for "669 Blendshapes" etc |
| W1-2 | Export dialog honesty | 2026-03-30 | `ExportDialog.tsx`, `export-modal.html` | VRM/FBX "Coming Soon", skeleton disabled |
| W2-1 | Real MediaPipe face detection wired | 2026-03-30 | `SinglePhotoCapture.tsx` | detector.detect() at L91, fallbacks at L103/109 |
| W3-2 | Three.js material memory leak fix | 2026-03-30 | `AvatarViewport.tsx` | Material disposal in useEffect cleanup |
| W4-2 | Honest export metadata | 2026-03-30 | `page.tsx` | 6 new GLB userData fields |
| W0R-1 | Face detection fallbacks honestly report failure | 2026-03-30 | `SinglePhotoCapture.tsx` | setFaceDetected(false) on all 3 failure paths |
| W0R-2 | Gaussian Splatting ghost toggle removed from editor | 2026-03-30 | `ViewportOverlay.tsx`, `ExportDialog.tsx` | No gaussianSplatting refs in production UI |
| W0R-3 | DECA confidence tracking + provisional verification | 2026-03-30 | `useAvatarPipeline.ts` | shapeParamsAreReal flag, verificationProvisional flag |
| W0R-4 | ml-core typecheck clean via workspace symlink restore | 2026-03-30 | `packages/ml-core/src/**` | tsc --noEmit passes with 0 errors |
