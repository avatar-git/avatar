/**
 * Mistral QA — Video Quality Assessment Tools
 *
 * These tools evaluate video capture quality and temporal consistency
 * for avatar reconstruction from video sources.
 *
 * Called by Mistral during the video reconstruction quality review stage:
 *   1. assess_video_quality — overall video capture quality for reconstruction
 *   2. check_temporal_consistency — tracked face parameters stability across frames
 */

import type { ToolDefinition } from '../tools.js';

// ─── Types ────────────────────────────────────────────────────────

export type VideoQualityGrade = 'excellent' | 'good' | 'fair' | 'poor';

export interface VideoQualityAssessment {
  quality: VideoQualityGrade;
  issues: string[];
  recommendations: string[];
}

export interface TemporalConsistencyResult {
  stable: boolean;
  overallScore: number;
  issues: string[];
  recommendations: string[];
}

// ─── Tool Definitions ─────────────────────────────────────────────

export const assessVideoQuality: ToolDefinition = {
  type: 'function',
  function: {
    name: 'assess_video_quality',
    description:
      'Evaluate video capture quality for avatar reconstruction. Analyzes frame count, ' +
      'face detection rate, pose variety, sharpness, lighting consistency, and identity ' +
      'consistency to produce an overall quality grade with actionable recommendations.',
    parameters: {
      type: 'object',
      properties: {
        frameCount: {
          type: 'number',
          description: 'Total frames extracted from video',
        },
        faceDetectionRate: {
          type: 'number',
          description: 'Percentage of frames with detected face (0-100)',
        },
        poseVariety: {
          type: 'object',
          description: 'Count of detected poses by direction: { frontal, left, right, up, down }',
        },
        averageSharpness: {
          type: 'number',
          description: 'Average image sharpness score (0-1)',
        },
        lightingConsistency: {
          type: 'number',
          description: 'Standard deviation of brightness across frames (lower is more consistent)',
        },
        identityConsistency: {
          type: 'number',
          description: 'Average pairwise ArcFace cosine similarity across frames (0-1)',
        },
      },
      required: [
        'frameCount',
        'faceDetectionRate',
        'poseVariety',
        'averageSharpness',
        'lightingConsistency',
        'identityConsistency',
      ],
    },
  },
};

export const checkTemporalConsistency: ToolDefinition = {
  type: 'function',
  function: {
    name: 'check_temporal_consistency',
    description:
      'Check temporal consistency of tracked face parameters across video frames. ' +
      'Evaluates shape parameter stability, expression variation range, tracking dropouts, ' +
      'and frame-to-frame jitter to determine if the video produces stable reconstruction input.',
    parameters: {
      type: 'object',
      properties: {
        shapeStdDev: {
          type: 'number',
          description: 'Standard deviation of shape parameters across frames (lower is more stable)',
        },
        expressionRange: {
          type: 'number',
          description: 'Range of expression variation magnitude across frames',
        },
        trackingDropouts: {
          type: 'number',
          description: 'Number of frames where face tracking was lost',
        },
        jitterScore: {
          type: 'number',
          description: 'Frame-to-frame parameter jitter score (lower is smoother)',
        },
      },
      required: ['shapeStdDev', 'expressionRange', 'trackingDropouts', 'jitterScore'],
    },
  },
};

// ─── Execution Logic ──────────────────────────────────────────────

/**
 * Execute the assess_video_quality tool.
 * Returns a quality grade with issues and recommendations.
 */
export function executeAssessVideoQuality(input: {
  frameCount: number;
  faceDetectionRate: number;
  poseVariety: { frontal?: number; left?: number; right?: number; up?: number; down?: number };
  averageSharpness: number;
  lightingConsistency: number;
  identityConsistency: number;
}): VideoQualityAssessment {
  const issues: string[] = [];
  const recommendations: string[] = [];
  let score = 100;

  // Frame count check
  if (input.frameCount < 4) {
    issues.push('Too few frames extracted — minimum 4 required');
    recommendations.push('Use a longer video (at least 2 seconds at 2fps)');
    score -= 30;
  } else if (input.frameCount < 8) {
    issues.push('Low frame count may limit reconstruction quality');
    recommendations.push('A 5-10 second video provides better results');
    score -= 10;
  }

  // Face detection rate
  if (input.faceDetectionRate < 50) {
    issues.push(`Low face detection rate: ${input.faceDetectionRate.toFixed(1)}%`);
    recommendations.push('Ensure face is visible and well-lit throughout the video');
    score -= 30;
  } else if (input.faceDetectionRate < 80) {
    issues.push(`Face detection rate below ideal: ${input.faceDetectionRate.toFixed(1)}%`);
    recommendations.push('Reduce face occlusion and maintain camera distance');
    score -= 15;
  }

  // Pose variety
  const poses = input.poseVariety;
  const frontalCount = poses.frontal ?? 0;
  const sideCount = (poses.left ?? 0) + (poses.right ?? 0);

  if (frontalCount < 1) {
    issues.push('No frontal pose detected — required for texture projection');
    recommendations.push('Face the camera directly for at least 1-2 seconds');
    score -= 25;
  }

  if (sideCount < 2) {
    issues.push('Insufficient side-angle coverage for multi-view fusion');
    recommendations.push('Slowly turn head left and right during capture');
    score -= 15;
  }

  // Sharpness
  if (input.averageSharpness < 0.3) {
    issues.push(`Video too blurry: sharpness=${input.averageSharpness.toFixed(2)}`);
    recommendations.push('Ensure good lighting and hold the camera steady');
    score -= 25;
  } else if (input.averageSharpness < 0.5) {
    issues.push(`Below-average sharpness: ${input.averageSharpness.toFixed(2)}`);
    recommendations.push('Better lighting or a higher-resolution camera would help');
    score -= 10;
  }

  // Lighting consistency
  if (input.lightingConsistency > 50) {
    issues.push('Inconsistent lighting across frames');
    recommendations.push('Use consistent, even lighting — avoid moving between light sources');
    score -= 15;
  } else if (input.lightingConsistency > 30) {
    issues.push('Moderate lighting variation detected');
    score -= 5;
  }

  // Identity consistency
  if (input.identityConsistency < 0.75) {
    issues.push(`Low identity consistency: ${input.identityConsistency.toFixed(3)}`);
    recommendations.push('Ensure only one person is visible throughout the video');
    score -= 25;
  } else if (input.identityConsistency < 0.85) {
    issues.push(`Identity consistency below ideal: ${input.identityConsistency.toFixed(3)}`);
    score -= 10;
  }

  // Grade
  let quality: VideoQualityGrade;
  if (score >= 85) quality = 'excellent';
  else if (score >= 65) quality = 'good';
  else if (score >= 40) quality = 'fair';
  else quality = 'poor';

  return { quality, issues, recommendations };
}

/**
 * Execute the check_temporal_consistency tool.
 * Returns stability assessment with issues and recommendations.
 */
export function executeCheckTemporalConsistency(input: {
  shapeStdDev: number;
  expressionRange: number;
  trackingDropouts: number;
  jitterScore: number;
}): TemporalConsistencyResult {
  const issues: string[] = [];
  const recommendations: string[] = [];
  let score = 1.0;

  // Shape stability
  if (input.shapeStdDev > 0.1) {
    issues.push(`High shape parameter variance: stddev=${input.shapeStdDev.toFixed(4)}`);
    recommendations.push('Ensure consistent face orientation — avoid rapid head movements');
    score -= 0.25;
  } else if (input.shapeStdDev > 0.05) {
    issues.push(`Moderate shape variance: stddev=${input.shapeStdDev.toFixed(4)}`);
    score -= 0.1;
  }

  // Expression range
  if (input.expressionRange > 2.0) {
    issues.push(`Excessive expression variation: range=${input.expressionRange.toFixed(2)}`);
    recommendations.push('Maintain a neutral expression for best reconstruction quality');
    score -= 0.2;
  } else if (input.expressionRange > 1.0) {
    issues.push(`Moderate expression variation: range=${input.expressionRange.toFixed(2)}`);
    score -= 0.1;
  }

  // Tracking dropouts
  if (input.trackingDropouts > 10) {
    issues.push(`${input.trackingDropouts} tracking dropouts detected`);
    recommendations.push('Keep face visible to camera — avoid looking away or covering face');
    score -= 0.3;
  } else if (input.trackingDropouts > 3) {
    issues.push(`${input.trackingDropouts} minor tracking dropouts`);
    score -= 0.1;
  }

  // Jitter
  if (input.jitterScore > 0.5) {
    issues.push(`High frame-to-frame jitter: ${input.jitterScore.toFixed(3)}`);
    recommendations.push('Use a tripod or stabilize the camera during capture');
    score -= 0.2;
  } else if (input.jitterScore > 0.2) {
    issues.push(`Moderate jitter detected: ${input.jitterScore.toFixed(3)}`);
    score -= 0.1;
  }

  score = Math.max(0, score);
  const stable = score >= 0.6;

  return {
    stable,
    overallScore: score,
    issues,
    recommendations,
  };
}

/** All video quality tools for Mistral tool registration */
export const videoQualityTools: ToolDefinition[] = [
  assessVideoQuality,
  checkTemporalConsistency,
];
