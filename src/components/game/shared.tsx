"use client";

import confetti from "canvas-confetti";
import { ChevronRight } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";

/** Heure serveur, rafraîchie régulièrement (pour les comptes à rebours). */
export function useServerNow(serverNow: () => number, every = 100) {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), every);
    return () => clearInterval(t);
  }, [serverNow, every]);
  return now;
}

/** 2400 → « 2,4 s » */
export function formatSeconds(ms: number) {
  return `${(ms / 1000).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}

/** Petit égaliseur animé : indique que la musique joue. */
export function Equalizer({ playing = true, bars = 5, className = "" }: { playing?: boolean; bars?: number; className?: string }) {
  return (
    <span className={`inline-flex h-5 items-end gap-[3px] ${className}`} aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <motion.span
          key={i}
          className="w-[3px] rounded-full bg-accent"
          animate={playing ? { height: ["20%", "100%", "35%", "80%", "20%"] } : { height: "20%" }}
          transition={playing ? { duration: 0.9 + i * 0.13, repeat: Infinity, ease: "easeInOut", delay: i * 0.08 } : { duration: 0.3 }}
        />
      ))}
    </span>
  );
}

/** Minuteur circulaire. `fraction` = temps restant entre 0 et 1. */
export function TimerRing({ fraction, label, size = 88, urgent = false }: { fraction: number; label: string; size?: number; urgent?: boolean }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--color-surface-2)" strokeWidth="8" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={urgent ? "var(--color-accent-hover)" : "var(--color-accent)"}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(1, fraction)))}
          style={{ transition: "stroke-dashoffset 120ms linear" }}
        />
      </svg>
      <motion.span
        key={label}
        initial={{ scale: urgent ? 1.35 : 1.1, opacity: 0.6 }}
        animate={{ scale: 1, opacity: 1 }}
        className={`absolute inset-0 flex items-center justify-center text-2xl font-bold tabular-nums ${urgent ? "text-accent-hover" : ""}`}
      >
        {label}
      </motion.span>
    </div>
  );
}

/** Bas d'écran entre deux phases : barre de temps (enchaînement auto) et bouton de l'hôte. */
export function PhaseFooter({
  now,
  endsAt,
  startedAt,
  label,
  hostLabel,
  onHost,
}: {
  now: number;
  endsAt: number | null;
  startedAt: number | null;
  label: string;
  hostLabel: string;
  onHost?: () => void;
}) {
  const total = endsAt && startedAt ? endsAt - startedAt : 0;
  const left = endsAt ? Math.max(0, endsAt - now) : 0;
  return (
    <div className="space-y-3">
      {endsAt && total > 0 && (
        <div className="space-y-1.5">
          <div className="h-1 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full bg-accent" style={{ width: `${(1 - left / total) * 100}%`, transition: "width 120ms linear" }} />
          </div>
          <p className="text-center text-xs text-muted">
            {label} dans {Math.ceil(left / 1000)} s
          </p>
        </div>
      )}
      {onHost ? (
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          className="btn btn-primary w-full py-3 text-base"
          onClick={onHost}
        >
          {hostLabel} <ChevronRight size={18} />
        </motion.button>
      ) : (
        !endsAt && <p className="text-center text-sm text-muted">En attente de l&apos;hôte…</p>
      )}
    </div>
  );
}

const COLORS = ["#dc2626", "#ef4444", "#f2f2f4", "#a3a3ad"];

export function fireConfetti(kind: "small" | "big" = "small") {
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (kind === "small") {
    void confetti({ particleCount: 70, spread: 70, startVelocity: 38, origin: { y: 0.65 }, colors: COLORS, scalar: 0.9 });
    return;
  }
  const end = Date.now() + 1600;
  const frame = () => {
    void confetti({ particleCount: 6, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors: COLORS });
    void confetti({ particleCount: 6, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors: COLORS });
    if (Date.now() < end) requestAnimationFrame(frame);
  };
  frame();
}

export const screen = {
  initial: { opacity: 0, y: 24, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const } },
  exit: { opacity: 0, y: -16, scale: 0.98, transition: { duration: 0.2 } },
};
