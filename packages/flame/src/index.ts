export { FLAMEModel, type FLAMEParams, type FLAMEMesh } from "./flame-model";
export { FLAMELoader } from "./flame-loader";
export { lbs, batchMatMul, rodrigues } from "./flame-ops";
export { mapToARKit52, mapToVisemes15, getProvisionalARKitMapping } from "./flame-blendshape";
export {
  stabilizeParams,
  softClamp,
  normCap,
  computeStats,
  DEFAULT_STABILIZATION_CONFIG,
  type StabilizationConfig,
  type StabilizationDiagnostics,
  type StabilizedParams,
} from "./stabilization";
export {
  buildAdjacency,
  computeLaplacian,
  laplacianEnergy,
  type SymmetryMap,
  buildFLAMESymmetryMap,
  symmetryEnergy,
  normalConsistencyEnergy,
  estimateMeanCurvature,
  curvaturePlausibilityEnergy,
  pseudoHuber,
} from "./geometry-regularizers";
export {
  applyRefinement,
  clampDisplacements,
  DEFAULT_REFINEMENT_CONFIG,
  type RefinementConfig,
  type RefinementResult,
} from "./residual-refinement";
export {
  computeEffectiveConfig,
  mapCaptureModeToMethod,
  METHOD_TRUST_TABLE,
  DEFAULT_METHOD_INPUT,
  type CaptureMethod,
  type MethodTrustConfig,
  type MethodAwareStabilizationInput,
  type MethodAwareConfig,
} from "./method-policy";
export {
  ExpressionRecordingBuffer,
  findBestNeutralFrame,
  computeExpressionConfidence,
  summarizeRecording,
  type ExpressionFrame,
  type ExpressionRecording,
  type ExpressionRecordingSummary,
} from "./expression-recording";
export {
  generateProceduralBody,
  DEFAULT_BODY_PARAMS,
  type BodyParams,
  type FullBodyMesh,
} from "./body-model";
export {
  solveSingleStep,
  DEFAULT_SOLVER_CONFIG,
  type ISPPRMSolverConfig,
  type SolverResult,
  type EnergyBreakdown,
  type FLAMEForwardFn,
  type FLAMETopology,
} from "./isp-prm-solver";
