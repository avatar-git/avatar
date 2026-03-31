"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "@/lib/i18n";
import { FaceLandmarkDetector, type FaceDetectionResult } from "@morphaze/ml-core";
import CaptureQualityIndicator from "./CaptureQualityIndicator";
import VerificationBadge from "./VerificationBadge";

interface Props {
  onCapture: (imageData: ImageData) => void;
}

/** Convert head rotation (radians) to an angle quality score [0,1]. */
function angleQualityScore(headRotation: FaceDetectionResult["headRotation"]): number {
  // Ideal: pitch=0, yaw=0, roll=0 (facing camera directly)
  // Penalize proportionally to deviation; max tolerable ~45 deg (0.78 rad)
  const maxRad = 0.78;
  const avgDeviation =
    (Math.abs(headRotation.pitch) + Math.abs(headRotation.yaw) + Math.abs(headRotation.roll)) / 3;
  return Math.max(0, 1 - avgDeviation / maxRad);
}

/** Estimate a rough "sharpness" score from bounding box size (larger face = likely sharper). */
function sharpnessEstimate(boundingBox: FaceDetectionResult["boundingBox"]): number {
  // Face covers at least 20% of image width → good; <5% → poor
  const faceCoverage = Math.max(boundingBox.width, boundingBox.height);
  return Math.min(1, Math.max(0, (faceCoverage - 0.05) / 0.35));
}

/** Estimate lighting quality from bounding box position (centered = likely better lit). */
function lightingEstimate(boundingBox: FaceDetectionResult["boundingBox"]): number {
  // Center bias heuristic — faces near center tend to be better lit
  const cx = boundingBox.x + boundingBox.width / 2;
  const cy = boundingBox.y + boundingBox.height / 2;
  const distFromCenter = Math.sqrt((cx - 0.5) ** 2 + (cy - 0.5) ** 2);
  // Max dist from center is ~0.7; score 1.0 at center, ~0.3 at edges
  return Math.max(0.3, 1 - distFromCenter);
}

export default function SinglePhotoCapture({ onCapture }: Props) {
  const t = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const detectorRef = useRef<FaceLandmarkDetector | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [faceDetected, setFaceDetected] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [detectorReady, setDetectorReady] = useState(false);
  const [detectionError, setDetectionError] = useState<string | null>(null);
  const [detectionResult, setDetectionResult] = useState<FaceDetectionResult | null>(null);

  useEffect(() => {
    const detector = new FaceLandmarkDetector();
    detectorRef.current = detector;
    detector.initialize().then(() => {
      setDetectorReady(true);
    }).catch((err) => {
      console.warn("[Morphaze] Face detector init failed:", err);
      // Keep detectorReady as false — user will see a message that detection is unavailable
      setDetectorReady(false);
    });
    return () => {
      detector.dispose();
    };
  }, []);

  const processImage = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = async () => {
          setPreview(e.target?.result as string);
          setDetectionResult(null);

          // Draw to canvas for ImageData extraction
          const canvas = canvasRef.current;
          if (!canvas) return;
          canvas.width = 224;
          canvas.height = 224;
          const ctx = canvas.getContext("2d")!;
          const size = Math.min(img.width, img.height);
          const sx = (img.width - size) / 2;
          const sy = (img.height - size) / 2;
          ctx.drawImage(img, sx, sy, size, size, 0, 0, 224, 224);

          // Run real face detection via MediaPipe
          if (detectorRef.current) {
            try {
              const result = await detectorRef.current.detect(img);
              if (result) {
                setFaceDetected(true);
                setDetectionError(null);
                setDetectionResult(result);
              } else {
                setFaceDetected(false);
                // TODO: i18n — t("capture.noFaceDetected")
                setDetectionError(t("capture.noFaceDetected") || "No face detected. Please use a clear photo with your face visible.");
                setDetectionResult(null);
              }
            } catch (err) {
              console.warn("[Morphaze] Face detection failed:", err);
              setFaceDetected(false);
              // TODO: i18n — t("capture.detectionError")
              setDetectionError(t("capture.detectionError") || "Face detection encountered an error. Please try another photo.");
            }
          } else {
            // Detector not available — do not claim detection succeeded
            setFaceDetected(false);
            // TODO: i18n — t("capture.detectorNotReady")
            setDetectionError(t("capture.detectorNotReady") || "Face detector is not ready. Please wait and try again.");
          }
        };
        img.src = e.target?.result as string;
      };
      reader.readAsDataURL(file);
    },
    []
  );

  const handleFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith("image/")) return;
      processImage(file);
    },
    [processImage]
  );

  const handleSubmit = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    setProcessing(true);
    const imageData = ctx.getImageData(0, 0, 224, 224);
    onCapture(imageData);
  }, [onCapture]);

  // Compute quality scores from detection result
  const qualityScores = detectionResult
    ? {
        blurScore: sharpnessEstimate(detectionResult.boundingBox),
        lightingScore: lightingEstimate(detectionResult.boundingBox),
        angleScore: angleQualityScore(detectionResult.headRotation),
      }
    : null;

  return (
    <div className="flex flex-col items-center gap-6 py-8">
      <canvas ref={canvasRef} className="hidden" />

      <AnimatePresence mode="wait">
        {!preview ? (
          <motion.div
            key="dropzone"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className={`
              relative w-80 h-80 rounded-2xl border-2 border-dashed
              flex flex-col items-center justify-center gap-4 cursor-pointer
              transition-all duration-200
              ${isDragging
                ? "border-indigo-500 bg-indigo-500/10 scale-[1.02]"
                : "border-white/20 bg-white/5 hover:border-white/40 hover:bg-white/8"
              }
            `}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files[0];
              if (file) handleFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="user"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
            <div className="text-5xl">📸</div>
            <p className="text-base font-medium text-white">{t("capture.uploadOrTake")}</p>
            <p className="text-sm text-slate-400">{t("capture.dragDrop")}</p>
          </motion.div>
        ) : (
          <motion.div
            key="preview"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative"
          >
            <img
              src={preview}
              alt="Selfie preview"
              className="w-80 h-80 rounded-2xl object-cover border border-white/10"
            />

            {/* Bounding box overlay when face is detected */}
            {detectionResult && (
              <div
                className="absolute border-2 border-green-400/70 rounded-lg pointer-events-none"
                style={{
                  left: `${detectionResult.boundingBox.x * 100}%`,
                  top: `${detectionResult.boundingBox.y * 100}%`,
                  width: `${detectionResult.boundingBox.width * 100}%`,
                  height: `${detectionResult.boundingBox.height * 100}%`,
                }}
              />
            )}

            {/* Error banner */}
            {detectionError && (
              <div className="absolute top-3 start-3 end-3 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/50 text-amber-400 text-xs font-medium text-center">
                {detectionError}
              </div>
            )}

            {/* Success badge with confidence */}
            {faceDetected && !detectionError && (
              <div className="absolute top-3 end-3 px-3 py-1 rounded-full bg-green-500/20 border border-green-500/50 text-green-400 text-xs font-medium">
                {detectionResult
                  ? `Face detected (${Math.round(detectionResult.confidence * 100)}%)`
                  : "Face detected"}
              </div>
            )}

            {/* Verification badge — shown after successful face detection */}
            {faceDetected && detectionResult && !detectionError && (
              <div className="absolute bottom-3 start-3">
                <VerificationBadge
                  score={detectionResult.confidence}
                  tier="quick"
                  loop={1}
                  maxLoops={1}
                />
              </div>
            )}

            {/* Loading indicator while detector initializes */}
            {!faceDetected && !detectionError && !detectorReady && (
              <div className="absolute top-3 end-3 px-3 py-1 rounded-full bg-slate-500/20 border border-slate-500/50 text-slate-400 text-xs font-medium">
                {/* TODO: i18n — t("capture.initializingDetection") */}
                Initializing face detection...
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quality indicator panel — shown when detection result is available */}
      {preview && qualityScores && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
        >
          <CaptureQualityIndicator
            blurScore={qualityScores.blurScore}
            lightingScore={qualityScores.lightingScore}
            angleScore={qualityScores.angleScore}
          />
        </motion.div>
      )}

      {/* Action buttons */}
      {preview && !processing && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex gap-3"
        >
          <button
            onClick={() => {
              setPreview(null);
              setFaceDetected(false);
              setDetectionError(null);
              setDetectionResult(null);
            }}
            className="px-5 py-2.5 rounded-full text-sm text-slate-300
                       bg-white/5 hover:bg-white/10 border border-white/10
                       transition-all duration-200"
          >
            {/* TODO: i18n — t("capture.retake") */}
            Retake
          </button>
          <button
            onClick={handleSubmit}
            disabled={!faceDetected}
            className="px-6 py-2.5 rounded-full text-sm font-medium text-white
                       bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40
                       disabled:cursor-not-allowed transition-all duration-200
                       shadow-lg shadow-indigo-500/25"
          >
            {/* TODO: i18n — t("capture.createAvatar") */}
            Create Avatar →
          </button>
        </motion.div>
      )}

      {processing && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex items-center gap-3 text-indigo-400"
        >
          <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <span>{t("capture.processing")}</span>
        </motion.div>
      )}
    </div>
  );
}
