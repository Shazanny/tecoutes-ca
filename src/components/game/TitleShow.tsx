"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GameTitle, TitleId } from "@/lib/titles";
import type { RoomState } from "@/lib/types";
import { Avatar } from "../ui";
import { arcadeShadow, TONES } from "./ArcadeCallout";

// Les titres de fin de partie, un par un, chacun avec sa mise en scène :
// la loupe du Mystère ambulant, l'odeur et la pluie de 💩 des Goûts de chiotte, l'éclair, le livre qui s'ouvre…
// En mode paroles et en mode pochette, les titres liés à l'écoute ont les leurs (karaoké, viseur, polaroïd…).

/** Temps passé sur chaque titre (ms). */
const DURATION: Partial<Record<TitleId, number>> = { mystere: 5600, chiotte: 5200, hater: 5000, livre: 4600, trou: 5000, myope: 4800, pochette: 4800, parolier: 4800 };
const DEFAULT_MS = 4400;

type FxProps = { title: GameTitle; body: React.ReactNode };

export function TitlesShow({ state, titles, onDone }: { state: RoomState; titles: GameTitle[]; onDone: () => void }) {
  const [i, setI] = useState(0);
  const done = i >= titles.length;
  const finish = useRef(onDone);
  useEffect(() => {
    finish.current = onDone;
  });
  // Dépend de l'index et de la durée, pas du tableau : l'état du salon est redemandé chaque seconde,
  // et un nouveau tableau à chaque fois relancerait le minuteur sans fin (bloqué sur le 1er titre).
  const ms = done ? 0 : (DURATION[titles[i].id] ?? DEFAULT_MS);
  useEffect(() => {
    if (done) {
      finish.current();
      return;
    }
    const t = setTimeout(() => setI((n) => n + 1), ms);
    return () => clearTimeout(t);
  }, [i, done, ms]);
  if (done) return null;
  const title = titles[i];
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 text-sm text-muted">
        <span className="font-semibold uppercase tracking-widest">
          Titre {i + 1} sur {titles.length}
        </span>
        <div className="flex gap-1.5" aria-hidden>
          {titles.map((t, k) => (
            <span key={t.id} className={`h-1.5 rounded-full transition-all ${k < i ? "w-3 bg-accent/60" : k === i ? "w-6 bg-accent" : "w-3 bg-surface-2"}`} />
          ))}
        </div>
        <button className="underline-offset-2 hover:text-text hover:underline" onClick={() => setI(titles.length)}>
          Passer
        </button>
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={title.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.25 } }}>
          <TitleStage state={state} title={title} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function TitleStage({ state, title }: { state: RoomState; title: GameTitle }) {
  const reduce = useReducedMotion();
  const playerOf = (id: string) => state.players.find((p) => p.id === id);
  const personOf = (id: string) => state.presentPersons.find((p) => p.id === playerOf(id)?.personId);
  const nameOf = (id: string) => (id === state.me?.playerId ? "Toi" : (playerOf(id)?.pseudo ?? "?"));
  const tone = TONES[title.tone];
  const body = (
    <div className="space-y-4 text-center">
      <p
        className="-skew-x-6 font-arcade text-4xl leading-none sm:text-5xl"
        style={{ color: tone.fill, WebkitTextStroke: "2px #000", textShadow: arcadeShadow(title.tone) }}
      >
        {title.name}
      </p>
      <div className="flex flex-wrap justify-center gap-4">
        {title.playerIds.map((id) => (
          <span key={id} className="flex flex-col items-center gap-1.5">
            <Avatar person={personOf(id)} size={64} />
            <span className="text-lg font-bold">{nameOf(id)}</span>
          </span>
        ))}
      </div>
      <p className="text-sm text-muted">{title.line}</p>
    </div>
  );
  const Fx = reduce ? Plain : (FX[title.id] ?? Plain);
  return (
    <div className="relative mx-auto w-full max-w-xl py-6" style={{ perspective: 900 }}>
      <Fx title={title} body={body} />
    </div>
  );
}

/** La carte d'un titre : bord et lueur à sa couleur. */
function Card({ title, children, className = "", style, animate, transition }: {
  title: GameTitle;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  animate?: React.ComponentProps<typeof motion.div>["animate"];
  transition?: React.ComponentProps<typeof motion.div>["transition"];
}) {
  const tone = TONES[title.tone];
  return (
    <motion.div
      className={`card relative overflow-hidden border-2 px-6 py-8 ${className}`}
      style={{ borderColor: tone.fill, boxShadow: `0 0 60px ${tone.glow}`, ...style }}
      initial={{ scale: 0.6, opacity: 0, rotate: -4 }}
      animate={animate ?? { scale: 1, opacity: 1, rotate: 0 }}
      transition={transition ?? { type: "spring", stiffness: 260, damping: 17 }}
    >
      {children}
    </motion.div>
  );
}

function Emoji({ children, animate, transition, className = "" }: {
  children: React.ReactNode;
  animate?: React.ComponentProps<typeof motion.span>["animate"];
  transition?: React.ComponentProps<typeof motion.span>["transition"];
  className?: string;
}) {
  return (
    <motion.span
      aria-hidden
      className={`mb-4 block text-center text-6xl ${className}`}
      initial={{ scale: 0, rotate: -30 }}
      animate={animate ?? { scale: 1, rotate: 0 }}
      transition={transition ?? { type: "spring", stiffness: 380, damping: 12, delay: 0.15 }}
    >
      {children}
    </motion.span>
  );
}

function Plain({ title, body }: FxProps) {
  return (
    <Card title={title}>
      <Emoji>{title.emoji}</Emoji>
      {body}
    </Card>
  );
}

/** Nombres pseudo-aléatoires stables (même rendu à chaque affichage). */
function seeded(n: number, seed: number) {
  let a = seed;
  return Array.from({ length: n }, () => {
    a = (a * 9301 + 49297) % 233280;
    return a / 233280;
  });
}

// ---------------------------------------------------------------------------
// 🎧 Oreille absolue : ondes sonores qui partent du casque, notes qui s'envolent.

function Oreille({ title, body }: FxProps) {
  const tone = TONES[title.tone];
  return (
    <Card title={title}>
      <div className="relative">
        {[0, 1, 2].map((k) => (
          <motion.span
            key={k}
            aria-hidden
            className="absolute left-1/2 top-8 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-4"
            style={{ borderColor: tone.fill }}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: [0.4, 2.8], opacity: [0.9, 0] }}
            transition={{ duration: 1.6, delay: 0.4 + k * 0.5, repeat: Infinity, ease: "easeOut" }}
          />
        ))}
        <Emoji animate={{ scale: 1, rotate: 0, y: [-120, 0, -10, 0] }} transition={{ duration: 0.9, ease: "easeOut" }}>
          {title.emoji}
        </Emoji>
        {seeded(6, 7).map((r, k) => (
          <motion.span
            key={k}
            aria-hidden
            className="absolute top-10 text-2xl"
            style={{ left: `${k < 3 ? 12 + r * 18 : 70 + r * 18}%`, color: tone.fill }}
            initial={{ opacity: 0, y: 0 }}
            animate={{ opacity: [0, 1, 0], y: -90, rotate: k % 2 ? 20 : -20 }}
            transition={{ duration: 1.8, delay: 0.6 + k * 0.3, repeat: Infinity, repeatDelay: 0.4 }}
          >
            {k % 2 ? "♪" : "♫"}
          </motion.span>
        ))}
      </div>
      {body}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// ⚡ L'éclair : flash blanc, l'éclair se dessine derrière, la carte tremble.

function Eclair({ title, body }: FxProps) {
  const tone = TONES[title.tone];
  return (
    <>
      <motion.div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-40 bg-white"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.85, 0, 0.5, 0] }}
        transition={{ duration: 0.7, times: [0, 0.1, 0.35, 0.5, 1] }}
      />
      <svg aria-hidden viewBox="0 0 200 300" className="pointer-events-none absolute -top-6 left-1/2 h-[120%] -translate-x-1/2" preserveAspectRatio="none">
        <motion.path
          d="M120 0 L70 130 L110 130 L60 300"
          fill="none"
          stroke={tone.fill}
          strokeWidth="10"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 1 }}
          animate={{ pathLength: 1, opacity: [1, 1, 0.25] }}
          transition={{ duration: 0.9, times: [0, 0.3, 1] }}
          style={{ filter: `drop-shadow(0 0 12px ${tone.glow})` }}
        />
      </svg>
      <Card title={title} animate={{ scale: 1, opacity: 1, rotate: 0, x: [0, -14, 12, -8, 6, -3, 0] }} transition={{ duration: 0.6, delay: 0.15 }}>
        <Emoji animate={{ scale: [3, 1], rotate: 0, opacity: [0, 1] }} transition={{ duration: 0.35, delay: 0.1 }}>
          {title.emoji}
        </Emoji>
        <motion.div initial={{ x: -260, skewX: -30, opacity: 0 }} animate={{ x: 0, skewX: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 30, delay: 0.35 }}>
          {body}
        </motion.div>
      </Card>
    </>
  );
}

// ---------------------------------------------------------------------------
// 💎 Meilleurs goûts : le diamant tourne, des étincelles jaillissent, un reflet traverse la carte.

function Gouts({ title, body }: FxProps) {
  const tone = TONES[title.tone];
  return (
    <Card title={title}>
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
        initial={{ left: "-40%" }}
        animate={{ left: "130%" }}
        transition={{ duration: 1.1, delay: 1, repeat: Infinity, repeatDelay: 1.6 }}
      />
      <div className="relative">
        {Array.from({ length: 10 }, (_, k) => {
          const a = (k / 10) * Math.PI * 2;
          return (
            <motion.span
              key={k}
              aria-hidden
              className="absolute left-1/2 top-8 text-xl"
              style={{ color: k % 2 ? "#fff" : tone.fill }}
              initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
              animate={{ x: Math.cos(a) * 150, y: Math.sin(a) * 70, opacity: [0, 1, 0], scale: [0.4, 1.2, 0.6] }}
              transition={{ duration: 1.2, delay: 0.9 + (k % 3) * 0.08, ease: "easeOut" }}
            >
              ✦
            </motion.span>
          );
        })}
        <Emoji animate={{ scale: 1, rotate: 0, rotateY: [0, 720] }} transition={{ duration: 1.2, ease: "easeOut" }}>
          {title.emoji}
        </Emoji>
      </div>
      {body}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 🚽 Goûts de chiotte : une odeur verte qui s'échappe de la carte, et il pleut des 💩.

function Chiotte({ title, body }: FxProps) {
  const rain = useMemo(() => seeded(16, 42), []);
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
        {rain.map((r, k) => (
          <motion.span
            key={k}
            className="absolute -top-16 text-4xl"
            style={{ left: `${r * 96}%` }}
            initial={{ y: 0, rotate: 0 }}
            animate={{ y: "115vh", rotate: (k % 2 ? 1 : -1) * (180 + r * 360) }}
            transition={{ duration: 2.2 + (k % 4) * 0.35, delay: 0.5 + ((k * 0.37) % 2.2), ease: "easeIn" }}
          >
            💩
          </motion.span>
        ))}
      </div>
      <div className="relative">
        {/* Les volutes vertes qui montent au-dessus de la carte. */}
        {[18, 38, 60, 80].map((left, k) => (
          <motion.svg
            key={left}
            aria-hidden
            viewBox="0 0 40 90"
            className="pointer-events-none absolute -top-20 z-10 h-28 w-12"
            style={{ left: `${left}%` }}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: [0, 0.9, 0], y: [30, -40], scaleX: [1, 1.3, 0.9] }}
            transition={{ duration: 2.4, delay: 0.3 + k * 0.45, repeat: Infinity, ease: "easeOut" }}
          >
            <path d="M20 88 C 4 70, 36 58, 20 42 S 4 14, 20 2" fill="none" stroke="#84cc16" strokeWidth="5" strokeLinecap="round" />
          </motion.svg>
        ))}
        <Card
          title={title}
          style={{ boxShadow: "0 0 60px rgba(132, 204, 22, 0.45), inset 0 0 50px rgba(132, 204, 22, 0.25)" }}
          animate={{ scale: 1, opacity: 1, rotate: [0, -2, 2, -1.5, 1.5, 0] }}
          transition={{ scale: { type: "spring", stiffness: 260, damping: 17 }, opacity: { duration: 0.2 }, rotate: { duration: 2.4, repeat: Infinity, ease: "easeInOut" } }}
        >
          <Emoji animate={{ scale: 1, rotate: [0, -12, 10, -6, 0] }} transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 0.6 }}>
            {title.emoji}
          </Emoji>
          {body}
          <motion.p
            className="mt-3 text-center text-xs font-semibold text-[#84cc16]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.6 }}
          >
            Ça sent d&apos;ici.
          </motion.p>
        </Card>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// 🕵️ Mystère ambulant : tout est flou, une loupe cherche (nette à travers le verre),
// puis elle zoome jusqu'à tout dévoiler.

const LENS_X = ["22%", "72%", "30%", "64%", "50%", "50%"];
const LENS_Y = ["30%", "60%", "70%", "28%", "48%", "48%"];
const LENS_TIMES = [0, 0.2, 0.4, 0.6, 0.78, 1];

function Mystere({ title, body }: FxProps) {
  const content = (
    <>
      <Emoji animate={{ scale: 1, rotate: 0 }}>{title.emoji}</Emoji>
      {body}
    </>
  );
  const clip = LENS_X.map((x, k) => `circle(${k === LENS_X.length - 1 ? "150%" : "70px"} at ${x} ${LENS_Y[k]})`);
  return (
    <Card title={title}>
      {/* Dessous : tout est flou. */}
      <div className="select-none blur-[9px]" aria-hidden>
        {content}
      </div>
      {/* Dessus : la même chose, nette, seulement à travers le verre de la loupe. */}
      <motion.div
        className="absolute inset-0 bg-surface px-6 py-8"
        initial={{ clipPath: clip[0] }}
        animate={{ clipPath: clip }}
        transition={{ duration: 4.2, times: LENS_TIMES, ease: "easeInOut", delay: 0.4 }}
      >
        {content}
      </motion.div>
      {/* La loupe elle-même. */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute z-10"
        style={{ width: 140, height: 140, marginLeft: -70, marginTop: -70 }}
        initial={{ left: LENS_X[0], top: LENS_Y[0] }}
        animate={{ left: LENS_X, top: LENS_Y, scale: [1, 1, 1, 1, 1, 7], opacity: [1, 1, 1, 1, 1, 0] }}
        transition={{ duration: 4.2, times: LENS_TIMES, ease: "easeInOut", delay: 0.4 }}
      >
        <svg viewBox="0 0 140 140" className="h-full w-full overflow-visible">
          <circle cx="70" cy="70" r="66" fill="none" stroke="#000" strokeWidth="12" />
          <circle cx="70" cy="70" r="66" fill="none" stroke="#c084fc" strokeWidth="6" />
          <path d="M45 40 A 36 36 0 0 1 82 30" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="5" strokeLinecap="round" />
          <path d="M118 118 L 150 150" stroke="#000" strokeWidth="18" strokeLinecap="round" />
          <path d="M118 118 L 150 150" stroke="#7c3aed" strokeWidth="11" strokeLinecap="round" />
        </svg>
      </motion.div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 📖 Livre ouvert : la carte est un livre fermé qui s'ouvre en deux.

function Livre({ title, body }: FxProps) {
  const tone = TONES[title.tone];
  const cover = (side: "left" | "right") => (
    <motion.div
      aria-hidden
      className={`absolute inset-y-0 z-10 w-1/2 border-black ${side === "left" ? "left-0 border-r-2" : "right-0 border-l-2"}`}
      style={{
        background: `repeating-linear-gradient(0deg, ${tone.depth} 0 2px, #1d1d22 2px 18px)`,
        transformOrigin: side === "left" ? "left center" : "right center",
        backfaceVisibility: "hidden",
      }}
      initial={{ rotateY: 0 }}
      animate={{ rotateY: side === "left" ? -115 : 115, opacity: [1, 1, 0] }}
      transition={{ duration: 1.3, delay: 0.7, ease: [0.6, 0, 0.3, 1], opacity: { duration: 1.6, delay: 0.7, times: [0, 0.8, 1] } }}
    >
      {side === "left" && <span className="absolute right-4 top-1/2 -translate-y-1/2 text-6xl">{title.emoji}</span>}
    </motion.div>
  );
  return (
    <Card title={title} style={{ transformStyle: "preserve-3d" }}>
      {cover("left")}
      {cover("right")}
      <Emoji animate={{ scale: 1, rotate: 0 }} transition={{ delay: 1.6, type: "spring", stiffness: 300 }}>
        {title.emoji}
      </Emoji>
      {body}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 🫠 Amnésique : le nom se brouille comme un souvenir, des « ? » s'envolent, puis tout revient.

function Amnesique({ title, body }: FxProps) {
  const [clear, setClear] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setClear(true), 1900);
    return () => clearTimeout(t);
  }, []);
  return (
    <Card title={title}>
      <div className="relative">
        {seeded(7, 3).map((r, k) => (
          <motion.span
            key={k}
            aria-hidden
            className="absolute top-6 font-arcade text-3xl text-accent-hover"
            style={{ left: `${8 + r * 84}%` }}
            initial={{ opacity: 0, y: 0 }}
            animate={{ opacity: [0, 1, 0], y: -110, rotate: (k % 2 ? 1 : -1) * 25 }}
            transition={{ duration: 1.8, delay: 0.2 + k * 0.22 }}
          >
            ?
          </motion.span>
        ))}
        <Emoji animate={{ scale: 1, rotate: 0, scaleY: [1, 0.55, 1.1, 1] }} transition={{ duration: 1.6, delay: 0.2 }}>
          {title.emoji}
        </Emoji>
      </div>
      <motion.div
        initial={{ filter: "blur(10px)", opacity: 0.4 }}
        animate={clear ? { filter: "blur(0px)", opacity: 1 } : { filter: ["blur(10px)", "blur(4px)", "blur(9px)"], opacity: 0.6 }}
        transition={clear ? { duration: 0.5 } : { duration: 1.6, repeat: Infinity }}
      >
        {body}
      </motion.div>
      {!clear && <p className="mt-3 text-center text-sm font-semibold text-muted">Euh… c&apos;était qui déjà ?</p>}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 🙈 À côté de la plaque : la carte vise sa place (en pointillés)… et atterrit à côté.

function Aveugle({ title, body }: FxProps) {
  return (
    <div className="relative">
      <div aria-hidden className="absolute inset-0 rounded-xl border-2 border-dashed border-muted/60">
        <span className="absolute -left-3 -top-3 text-3xl">🎯</span>
      </div>
      <Card
        title={title}
        animate={{ scale: 1, opacity: 1, x: [-420, 60, 22], y: [-60, 30, 16], rotate: [-40, 12, 5] }}
        transition={{ duration: 1.1, times: [0, 0.75, 1], ease: "easeOut" }}
      >
        <Emoji animate={{ scale: 1, rotate: [0, -10, 10, 0] }} transition={{ duration: 0.8, delay: 1.1 }}>
          {title.emoji}
        </Emoji>
        {body}
      </Card>
      <motion.span
        className="absolute -bottom-9 right-2 rotate-6 rounded border-2 border-accent px-2 py-0.5 font-arcade text-xl text-accent-hover"
        initial={{ scale: 3, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 1.3, type: "spring", stiffness: 500, damping: 18 }}
      >
        RATÉ
      </motion.span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 🥰 Bon public : des cœurs s'envolent, des applaudissements, la carte bat comme un cœur.

function Fan({ title, body }: FxProps) {
  const hearts = useMemo(() => seeded(14, 11), []);
  return (
    <div className="relative">
      {hearts.map((r, k) => (
        <motion.span
          key={k}
          aria-hidden
          className="pointer-events-none absolute bottom-0 z-10 text-3xl"
          style={{ left: `${r * 92}%` }}
          initial={{ opacity: 0, y: 0, scale: 0.5 }}
          animate={{ opacity: [0, 1, 0], y: -320, scale: [0.5, 1.1, 0.9], x: (k % 2 ? 1 : -1) * 30 }}
          transition={{ duration: 2.4, delay: 0.4 + k * 0.18, repeat: Infinity, repeatDelay: 1 }}
        >
          {["💖", "💕", "❤️", "💗"][k % 4]}
        </motion.span>
      ))}
      {[-1, 1].map((side) => (
        <motion.span
          key={side}
          aria-hidden
          className={`absolute top-1/3 z-10 text-4xl ${side < 0 ? "-left-6" : "-right-6"}`}
          initial={{ scale: 0 }}
          animate={{ scale: [0, 1.3, 1, 1.3, 1], rotate: side * 15 }}
          transition={{ duration: 1, delay: side < 0 ? 0.6 : 0.9, repeat: Infinity, repeatDelay: 0.5 }}
        >
          👏
        </motion.span>
      ))}
      <Card
        title={title}
        animate={{ scale: [1, 1.04, 1, 1.07, 1], opacity: 1, rotate: 0 }}
        transition={{ scale: { duration: 1.1, repeat: Infinity, delay: 0.5 }, opacity: { duration: 0.3 }, rotate: { duration: 0.3 } }}
      >
        <Emoji>{title.emoji}</Emoji>
        {body}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 🧐 Critique impitoyable : le monocle zoome, les étoiles tombent une à une, tampon « 0/5 ».

function Hater({ title, body }: FxProps) {
  return (
    <Card title={title}>
      <Emoji animate={{ scale: [0, 1, 1.7, 1], rotate: [0, 0, -12, 0] }} transition={{ duration: 1.4, times: [0, 0.3, 0.6, 1] }}>
        {title.emoji}
      </Emoji>
      {body}
      <div className="mt-4 flex justify-center gap-2" aria-hidden>
        {Array.from({ length: 5 }, (_, k) => (
          <span key={k} className="relative text-3xl">
            <motion.span
              className="inline-block text-yellow-400"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: [0, 1, 1, 0.25], y: 0, filter: ["grayscale(0)", "grayscale(0)", "grayscale(0)", "grayscale(1)"] }}
              transition={{ duration: 2.2 + k * 0.35, times: [0, 0.15, 0.7, 1], delay: 0.3 }}
            >
              ★
            </motion.span>
            <motion.span
              className="absolute left-1/2 top-1/2 h-1 w-9 -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded bg-accent"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ delay: 1.6 + k * 0.3, duration: 0.15 }}
            />
          </span>
        ))}
      </div>
      <motion.span
        className="absolute right-4 top-4 -rotate-12 rounded-md border-4 border-accent px-2 font-arcade text-3xl text-accent-hover"
        initial={{ scale: 3.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 3.3, type: "spring", stiffness: 600, damping: 16 }}
      >
        0/5
      </motion.span>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Titres du mode paroles et du mode pochette.

// 🎤 Roi du karaoké : les paroles se colorent mot après mot, comme sur l'écran d'un karaoké.
const KARAOKE = [
  ["Tu", "connais", "les", "paroles"],
  ["par", "cœur", "et", "ça", "se", "voit"],
];

function Parolier({ title, body }: FxProps) {
  const tone = TONES[title.tone];
  return (
    <Card title={title}>
      <Emoji animate={{ scale: 1, rotate: [0, -10, 10, -6, 0], y: [0, -6, 0] }} transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 0.4 }}>
        {title.emoji}
      </Emoji>
      <div aria-hidden className="mb-5 space-y-1 text-center font-arcade text-xl leading-tight">
        {KARAOKE.map((line, l) => (
          <p key={l}>
            {line.map((w, i) => (
              <motion.span
                key={w}
                className="mx-1 inline-block"
                initial={{ color: "#52525b" }}
                animate={{ color: tone.fill, scale: [1, 1.25, 1] }}
                transition={{ delay: 0.5 + (l === 0 ? i : KARAOKE[0].length + i) * 0.22, duration: 0.3 }}
              >
                {w}
              </motion.span>
            ))}
          </p>
        ))}
      </div>
      {body}
    </Card>
  );
}

// 📜 Lecture rapide : des lignes de paroles traversent la carte à toute vitesse.
const SPEED_LINES = [
  "On roule la nuit, les vitres baissées…",
  "le refrain que tout le monde connaît…",
  "et la radio grésille un peu…",
  "encore un dernier tour…",
  "les lumières de la ville défilent…",
  "demain on recommence…",
  "mes potes chantent faux…",
];

function Lecture({ title, body }: FxProps) {
  const tone = TONES[title.tone];
  return (
    <Card title={title}>
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {seeded(SPEED_LINES.length, 11).map((r, k) => (
          <motion.span
            key={k}
            className="absolute left-0 whitespace-nowrap font-mono text-base font-semibold"
            style={{ top: `${6 + k * 13}%`, color: k % 2 ? tone.fill : "#a1a1aa" }}
            initial={{ x: 640, opacity: 0 }}
            animate={{ x: -720, opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1.1 + r * 0.5, delay: 0.1 + k * 0.1, ease: "linear", opacity: { duration: 1.1 + r * 0.5, delay: 0.1 + k * 0.1, times: [0, 0.08, 0.85, 1] } }}
          >
            {SPEED_LINES[k]}
          </motion.span>
        ))}
      </div>
      <Emoji animate={{ scale: [0, 1.4, 1], rotate: 0 }} transition={{ duration: 0.5, delay: 1.1 }}>
        {title.emoji}
      </Emoji>
      <motion.div initial={{ opacity: 0, x: 80 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 500, damping: 28, delay: 1.2 }}>
        {body}
      </motion.div>
    </Card>
  );
}

// 🥣 Chanteur en yaourt : des bulles de paroles inventées, qui gigotent.
const YAOURT = ["ouh yé lo bé", "chouba dou wiz", "lalala yeah", "mi mo mé maaa"];

function Yaourt({ title, body }: FxProps) {
  const tone = TONES[title.tone];
  return (
    <Card title={title}>
      <div aria-hidden className="relative mb-2 h-24">
        {YAOURT.map((t, k) => (
          <motion.span
            key={t}
            className="absolute whitespace-nowrap rounded-2xl border-2 border-black px-3 py-1 font-arcade text-sm text-black"
            style={{ left: `${[2, 50, 14, 56][k]}%`, top: `${[0, 6, 54, 58][k]}%`, background: k % 2 ? tone.fill : "#fde68a" }}
            initial={{ scale: 0, rotate: 0 }}
            animate={{ scale: 1, rotate: [0, -8, 8, -5, 5, 0] }}
            transition={{
              scale: { type: "spring", stiffness: 500, damping: 14, delay: 0.3 + k * 0.35 },
              rotate: { duration: 1.2, repeat: Infinity, delay: 0.3 + k * 0.35 },
            }}
          >
            {t}
          </motion.span>
        ))}
      </div>
      <Emoji animate={{ scale: 1, rotate: [0, -25, 15, 0] }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 0.5 }}>
        {title.emoji}
      </Emoji>
      {body}
    </Card>
  );
}

// 🕳️ Trou de mémoire : les mots de la ligne tombent un par un dans un trou noir.
const TROU = ["Et", "là", "le", "refrain…", "euh…"];

function Trou({ title, body }: FxProps) {
  return (
    <Card title={title}>
      <div aria-hidden className="relative mb-4 flex h-24 items-start justify-center gap-2 font-arcade text-xl">
        {TROU.map((w, k) => (
          <motion.span
            key={w}
            className="inline-block"
            initial={{ y: 0, x: 0, opacity: 1, scale: 1, rotate: 0 }}
            animate={{ y: [0, -6, 74], x: [0, 0, (2 - k) * 26], scale: [1, 1, 0.1], opacity: [1, 1, 0], rotate: [0, 0, (k - 2) * 40] }}
            transition={{ duration: 0.9, delay: 0.7 + k * 0.32, ease: "easeIn" }}
          >
            {w}
          </motion.span>
        ))}
        <motion.span
          className="absolute bottom-1 left-1/2 h-6 w-32 -translate-x-1/2 rounded-[50%] bg-black shadow-[inset_0_4px_12px_rgba(255,255,255,0.18)]"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.4, delay: 0.3 }}
        />
        <motion.span
          className="absolute bottom-0 left-1/2 -translate-x-1/2 font-arcade text-3xl text-muted"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: -30 }}
          transition={{ delay: 2.6, type: "spring", stiffness: 300 }}
        >
          ???
        </motion.span>
      </div>
      <Emoji animate={{ scale: 1, rotate: 0 }} transition={{ delay: 2.9, type: "spring", stiffness: 300 }}>
        {title.emoji}
      </Emoji>
      {body}
    </Card>
  );
}

// 👁️ Œil de lynx : une pochette floue devient nette sous un viseur, l'œil cligne.
function Lynx({ title, body }: FxProps) {
  const tone = TONES[title.tone];
  return (
    <Card title={title}>
      <div aria-hidden className="relative mx-auto mb-5 h-28 w-28">
        <motion.div
          className="absolute inset-0 rounded-xl"
          style={{ background: `conic-gradient(from 30deg, ${tone.fill}, #f472b6, #22d3ee, #4ade80, ${tone.fill})` }}
          initial={{ filter: "blur(16px)", scale: 0.9 }}
          animate={{ filter: "blur(0px)", scale: 1 }}
          transition={{ duration: 1.4, delay: 0.8, ease: "easeOut" }}
        />
        <motion.span
          className="absolute inset-0 flex items-center justify-center text-6xl"
          initial={{ scaleY: 0 }}
          animate={{ scaleY: [0, 1, 0.1, 1] }}
          transition={{ duration: 0.9, times: [0, 0.4, 0.55, 1], delay: 0.2 }}
        >
          {title.emoji}
        </motion.span>
        <motion.svg
          viewBox="0 0 100 100"
          className="absolute -inset-4"
          initial={{ rotate: -90, scale: 1.6, opacity: 0 }}
          animate={{ rotate: 0, scale: 1, opacity: 1 }}
          transition={{ duration: 0.7, delay: 1.6, type: "spring", stiffness: 200 }}
        >
          <circle cx="50" cy="50" r="46" fill="none" stroke={tone.fill} strokeWidth="3" strokeDasharray="10 8" />
          <path d="M50 0v16M50 84v16M0 50h16M84 50h16" stroke={tone.fill} strokeWidth="3" />
        </motion.svg>
      </div>
      {body}
    </Card>
  );
}

// 📸 Coup d'œil : flash d'appareil photo, « CLIC ! », et la carte sort comme un polaroïd.
function CoupDoeil({ title, body }: FxProps) {
  const tone = TONES[title.tone];
  return (
    <>
      <motion.div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-40 bg-white"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.9, 0] }}
        transition={{ duration: 0.5, delay: 0.5, times: [0, 0.15, 1] }}
      />
      <Card title={title} animate={{ scale: 1, opacity: 1, rotate: [-4, 3, 0] }} transition={{ duration: 0.8 }}>
        <motion.span
          aria-hidden
          className="absolute right-5 top-5 -rotate-12 font-arcade text-2xl"
          style={{ color: tone.fill, WebkitTextStroke: "1.5px #000" }}
          initial={{ scale: 3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.6, type: "spring", stiffness: 600, damping: 15 }}
        >
          CLIC !
        </motion.span>
        <Emoji animate={{ scale: [0, 1.2, 1], rotate: 0 }} transition={{ duration: 0.6 }}>
          {title.emoji}
        </Emoji>
        <motion.div
          className="mx-auto max-w-sm rounded-md bg-white p-3 pb-8 shadow-xl"
          initial={{ y: -30, rotate: -6, opacity: 0 }}
          animate={{ y: 0, rotate: -2, opacity: 1 }}
          transition={{ delay: 0.75, type: "spring", stiffness: 300, damping: 18 }}
        >
          <div className="rounded bg-surface px-3 py-4">{body}</div>
        </motion.div>
      </Card>
    </>
  );
}

// 👓 Myope : tout est flou… jusqu'à ce que les lunettes tombent sur la carte.
function Myope({ title, body }: FxProps) {
  return (
    <Card title={title}>
      <motion.div
        initial={{ filter: "blur(7px)" }}
        animate={{ filter: ["blur(7px)", "blur(4px)", "blur(8px)", "blur(0px)"] }}
        transition={{ duration: 2.4, times: [0, 0.35, 0.68, 1], delay: 0.2 }}
      >
        <span aria-hidden className="mb-4 block h-[60px]" />
        {body}
      </motion.div>
      <motion.span
        aria-hidden
        className="absolute left-1/2 top-8 -translate-x-1/2 text-6xl"
        initial={{ y: -180, rotate: -30 }}
        animate={{ y: [-180, 0, -16, 0], rotate: [-30, 12, -4, 0] }}
        transition={{ delay: 1.7, duration: 0.8, times: [0, 0.55, 0.78, 1], ease: "easeOut" }}
      >
        {title.emoji}
      </motion.span>
    </Card>
  );
}

// 🎁 Pochette surprise : le paquet tremble, un disque en jaillit en tournant, et des confettis.
function Pochette({ title, body }: FxProps) {
  const tone = TONES[title.tone];
  const bits = useMemo(() => seeded(14, 5), []);
  return (
    <Card title={title}>
      <div aria-hidden className="relative mx-auto mb-4 h-28 w-32">
        <motion.span
          className="absolute inset-x-0 bottom-0 flex justify-center text-6xl"
          animate={{ rotate: [0, -10, 10, -10, 10, 0], y: [0, 0, 0, 0, 0, 6] }}
          transition={{ duration: 0.9, delay: 0.3 }}
        >
          {title.emoji}
        </motion.span>
        <motion.span
          className="absolute left-1/2 top-6 -ml-6 text-5xl"
          initial={{ y: 40, opacity: 0, rotate: 0 }}
          animate={{ y: -40, opacity: 1, rotate: 720 }}
          transition={{ delay: 1.2, duration: 1.4, ease: "easeOut" }}
        >
          💿
        </motion.span>
        {bits.map((r, k) => {
          const a = (k / bits.length) * Math.PI * 2;
          return (
            <motion.span
              key={k}
              className="absolute left-1/2 top-1/2 h-2 w-2 rounded-sm"
              style={{ background: [tone.fill, "#facc15", "#22d3ee"][k % 3] }}
              initial={{ x: 0, y: 0, opacity: 0 }}
              animate={{ x: Math.cos(a) * (80 + r * 60), y: Math.sin(a) * (50 + r * 40) - 20, opacity: [0, 1, 0], rotate: 360 }}
              transition={{ delay: 1.2, duration: 1.3, ease: "easeOut" }}
            />
          );
        })}
      </div>
      {body}
      <motion.p
        className="mt-3 text-center text-xs font-semibold"
        style={{ color: tone.fill }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.4 }}
      >
        Surprise : c&apos;était la sienne.
      </motion.p>
    </Card>
  );
}

const FX: Record<TitleId, (props: FxProps) => React.ReactNode> = {
  oreille: Oreille,
  eclair: Eclair,
  gouts: Gouts,
  chiotte: Chiotte,
  livre: Livre,
  mystere: Mystere,
  amnesique: Amnesique,
  aveugle: Aveugle,
  fan: Fan,
  hater: Hater,
  parolier: Parolier,
  lecture: Lecture,
  yaourt: Yaourt,
  trou: Trou,
  lynx: Lynx,
  coupdoeil: CoupDoeil,
  myope: Myope,
  pochette: Pochette,
};
