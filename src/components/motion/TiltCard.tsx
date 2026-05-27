import { motion, useMotionValue, useSpring, useTransform, useReducedMotion } from "framer-motion";
import { ReactNode, useRef, MouseEvent, useState } from "react";
import { cn } from "@/lib/utils";

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  glow?: boolean;
}

/**
 * 3D tilt on hover + a soft cursor-following glow trail.
 * Wrap any card or panel.
 */
export const TiltCard = ({
  children,
  className,
  maxTilt = 8,
  glow = true,
}: TiltCardProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();

  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const rx = useTransform(py, [0, 1], [maxTilt, -maxTilt]);
  const ry = useTransform(px, [0, 1], [-maxTilt, maxTilt]);

  const srx = useSpring(rx, { stiffness: 150, damping: 15 });
  const sry = useSpring(ry, { stiffness: 150, damping: 15 });

  const [glowPos, setGlowPos] = useState({ x: 50, y: 50, active: false });

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    if (!prefersReduced) {
      px.set(nx);
      py.set(ny);
    }
    setGlowPos({ x: nx * 100, y: ny * 100, active: true });
  };

  const onLeave = () => {
    px.set(0.5);
    py.set(0.5);
    setGlowPos((p) => ({ ...p, active: false }));
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={{
        rotateX: prefersReduced ? 0 : srx,
        rotateY: prefersReduced ? 0 : sry,
        transformStyle: "preserve-3d",
        perspective: 1000,
      }}
      className={cn("relative will-change-transform", className)}
    >
      {glow && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
          style={{
            opacity: glowPos.active ? 1 : 0,
            background: `radial-gradient(420px circle at ${glowPos.x}% ${glowPos.y}%, hsl(var(--primary) / 0.18), transparent 45%)`,
          }}
        />
      )}
      <div style={{ transform: "translateZ(0)" }} className="relative">
        {children}
      </div>
    </motion.div>
  );
};