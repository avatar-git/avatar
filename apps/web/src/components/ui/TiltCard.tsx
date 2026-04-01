"use client";

import { useRef, useState, useCallback, type ReactNode } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";

type TiltCardVariant = "white" | "charcoal" | "diamond";

interface TiltCardProps {
  variant: TiltCardVariant;
  children: ReactNode;
  className?: string;
  tiltIntensity?: number;
}

const VARIANT_STYLES: Record<TiltCardVariant, string> = {
  white: "bg-white shadow-[var(--shadow-card)]",
  charcoal: "bg-[#1D1D1F] text-white shadow-[var(--shadow-card)]",
  diamond:
    "bg-[rgba(255,255,255,0.85)] backdrop-blur-[30px] border-[0.5px] border-[rgba(0,0,0,0.08)] shadow-[var(--shadow-card)] prismatic-border",
};

const springConfig = { stiffness: 300, damping: 20, mass: 0.5 };

export default function TiltCard({
  variant,
  children,
  className = "",
  tiltIntensity = 15,
}: TiltCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [isHovering, setIsHovering] = useState(false);

  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const springRotateX = useSpring(rotateX, springConfig);
  const springRotateY = useSpring(rotateY, springConfig);

  // For diamond prismatic gradient shift
  const mouseX = useMotionValue(0.5);
  const prismaticBackground = useTransform(mouseX, (mx) => {
    const angle = Math.round(mx * 360);
    return `linear-gradient(${angle}deg, rgba(255,255,255,0) 0%, rgba(200,200,255,0.06) 25%, rgba(255,200,255,0.06) 50%, rgba(200,255,200,0.06) 75%, rgba(255,255,255,0) 100%)`;
  });

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;

      const tiltX = (0.5 - y) * tiltIntensity;
      const tiltY = (x - 0.5) * tiltIntensity;

      rotateX.set(tiltX);
      rotateY.set(tiltY);
      mouseX.set(x);
    },
    [tiltIntensity, rotateX, rotateY, mouseX]
  );

  const handleMouseEnter = useCallback(() => {
    setIsHovering(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsHovering(false);
    rotateX.set(0);
    rotateY.set(0);
    mouseX.set(0.5);
  }, [rotateX, rotateY, mouseX]);

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{
        rotateX: springRotateX,
        rotateY: springRotateY,
        transformPerspective: 1000,
        transformStyle: "preserve-3d",
      }}
      whileHover={{
        y: -4,
        boxShadow: "0 20px 60px rgba(0,0,0,0.08)",
      }}
      transition={{ duration: 0.3 }}
      className={`rounded-[28px] overflow-hidden relative ${VARIANT_STYLES[variant]} ${className}`}
    >
      {/* Diamond variant: prismatic overlay that shifts with mouse */}
      {variant === "diamond" && isHovering && (
        <motion.div
          className="pointer-events-none absolute inset-0 rounded-[28px] z-0"
          style={{ background: prismaticBackground }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </motion.div>
  );
}
