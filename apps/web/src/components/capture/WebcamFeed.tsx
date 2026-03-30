"use client";

import { useRef, useEffect, useState } from "react";

interface Props {
  onFrame?: (imageData: ImageData) => void;
  mirror?: boolean;
  className?: string;
  showLandmarks?: boolean;
}

export default function WebcamFeed({ onFrame, mirror = true, className = "", showLandmarks = false }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch {
        setError("Camera access required for face capture.");
      }
    };
    start();
    return () => { stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  if (error) {
    return (
      <div className={`flex items-center justify-center bg-slate-900 text-slate-400 text-sm p-4 rounded-xl ${className}`}>
        {error}
      </div>
    );
  }

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      className={`bg-slate-900 object-cover ${mirror ? "scale-x-[-1]" : ""} ${className}`}
    />
  );
}
