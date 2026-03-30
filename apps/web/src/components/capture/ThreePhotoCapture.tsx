"use client";

import { useState, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { useTranslation } from "@/lib/i18n";

interface Props {
  onCapture: (images: ImageData[]) => void;
}

type Slot = "front" | "left" | "right";

interface SlotState {
  preview: string | null;
  validated: boolean;
}

export default function ThreePhotoCapture({ onCapture }: Props) {
  const t = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [slots, setSlots] = useState<Record<Slot, SlotState>>({
    front: { preview: null, validated: false },
    left: { preview: null, validated: false },
    right: { preview: null, validated: false },
  });
  const [processing, setProcessing] = useState(false);

  const SLOT_CONFIG: { id: Slot; label: string; icon: string }[] = [
    { id: "front", label: t("capture.front"), icon: "👤" },
    { id: "left", label: t("capture.left"), icon: "👤" },
    { id: "right", label: t("capture.right"), icon: "👤" },
  ];

  const handleFile = useCallback((slot: Slot, file: File) => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (!dataUrl) return;

      // Validate the image has non-zero dimensions and non-blank content
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth === 0 || img.naturalHeight === 0) return;

        // Sample a small canvas to check for non-blank content
        const testCanvas = document.createElement("canvas");
        const testSize = 32;
        testCanvas.width = testSize;
        testCanvas.height = testSize;
        const testCtx = testCanvas.getContext("2d");
        if (!testCtx) return;
        testCtx.drawImage(img, 0, 0, testSize, testSize);
        const sample = testCtx.getImageData(0, 0, testSize, testSize);
        let hasContent = false;
        // Check that at least some pixels have non-zero alpha
        for (let i = 3; i < sample.data.length; i += 16) {
          if (sample.data[i] > 0) {
            hasContent = true;
            break;
          }
        }
        if (!hasContent) return;

        setSlots((prev) => ({
          ...prev,
          [slot]: { preview: dataUrl, validated: true },
        }));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }, []);

  const allFilled = Object.values(slots).every((s) => s.validated);
  const filledCount = Object.values(slots).filter((s) => s.validated).length;

  const handleSubmit = useCallback(() => {
    setProcessing(true);

    const canvas = canvasRef.current;
    if (!canvas) {
      setProcessing(false);
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setProcessing(false);
      return;
    }

    const slotOrder: Slot[] = ["front", "left", "right"];
    const imagePromises = slotOrder.map((slotId) => {
      const dataUrl = slots[slotId].preview;
      if (!dataUrl) return Promise.resolve(null);

      return new Promise<ImageData | null>((resolve) => {
        const img = new Image();
        img.onload = () => {
          canvas.width = 224;
          canvas.height = 224;
          ctx.clearRect(0, 0, 224, 224);
          ctx.drawImage(img, 0, 0, 224, 224);
          resolve(ctx.getImageData(0, 0, 224, 224));
        };
        img.onerror = () => resolve(null);
        img.src = dataUrl;
      });
    });

    Promise.all(imagePromises).then((results) => {
      const images = results.filter((r): r is ImageData => r !== null);
      if (images.length === 3) {
        onCapture(images);
      } else {
        // One or more images failed to load — reset processing state
        setProcessing(false);
      }
    });
  }, [onCapture, slots]);

  return (
    <div className="flex flex-col items-center gap-6 py-8">
      <canvas ref={canvasRef} className="hidden" />

      {/* Progress indicator */}
      <div className="flex items-center gap-2">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={`w-3 h-3 rounded-full transition-colors duration-300 ${
              i < filledCount ? "bg-green-500" : "bg-white/20"
            }`}
          />
        ))}
        <span className="text-sm text-slate-400 ms-2">
          {filledCount}/3 photos
        </span>
      </div>

      {/* 3 photo slots */}
      <div className="flex gap-4 flex-wrap justify-center">
        {SLOT_CONFIG.map((config) => {
          const slot = slots[config.id];
          return (
            <motion.label
              key={config.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: SLOT_CONFIG.indexOf(config) * 0.1 }}
              className={`
                relative w-44 h-52 rounded-xl border-2 border-dashed cursor-pointer
                flex flex-col items-center justify-center gap-2
                transition-all duration-200 overflow-hidden
                ${slot.validated
                  ? "border-green-500/50 bg-green-500/5"
                  : "border-white/20 bg-white/5 hover:border-indigo-500/50 hover:bg-indigo-500/5"
                }
              `}
            >
              <input
                type="file"
                accept="image/*"
                capture="user"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(config.id, file);
                }}
              />

              {slot.preview ? (
                <>
                  <img
                    src={slot.preview}
                    alt={config.label}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute top-2 end-2 w-6 h-6 rounded-full bg-green-500 flex items-center justify-center text-white text-xs font-bold">
                    ✓
                  </div>
                  <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/70 to-transparent p-3">
                    <span className="text-sm text-white font-medium">{config.label}</span>
                  </div>
                </>
              ) : (
                <>
                  <span className="text-3xl opacity-30">{config.icon}</span>
                  <span className="text-sm text-slate-400">{config.label}</span>
                  <span className="text-xs text-slate-500">Tap to capture</span>
                </>
              )}
            </motion.label>
          );
        })}
      </div>

      {/* Submit */}
      {allFilled && !processing && (
        <motion.button
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={handleSubmit}
          className="px-8 py-3 rounded-full text-sm font-medium text-white
                     bg-indigo-500 hover:bg-indigo-400 transition-all duration-200
                     shadow-lg shadow-indigo-500/25"
        >
          Create Avatar from 3 Photos →
        </motion.button>
      )}

      {processing && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-3 text-indigo-400">
          <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <span>{t("capture.processing")}</span>
        </motion.div>
      )}
    </div>
  );
}
