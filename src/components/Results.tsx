"use client";

import NumberFlow from "@number-flow/react";
import { ChevronLeft, ChevronRight, Crown, Home, RotateCcw, ThumbsDown, ThumbsUp } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { roomAction } from "@/lib/client";
import type { RoomState } from "@/lib/types";
import { fireConfetti } from "./game/shared";
import { TitlesShow } from "./game/TitleShow";
import { TitlesBoard } from "./game/Titles";
import { Avatar, Cover, ErrorText, PlayerName } from "./ui";

export function ranking(state: RoomState) {
  return state.players
    .map((p) => ({ player: p, score: state.scores.find((s) => s.playerId === p.id) ?? { points: 0, correct: 0 } }))
    .sort((a, b) => b.score.points - a.score.points || b.score.correct - a.score.correct);
}

// Fin de partie en pages : le podium, puis les titres un par un (si le salon les a activés),
// puis les morceaux de chacun, où l'hôte peut relancer une partie.
type Page = "podium" | "titres" | "morceaux";
const LABELS: Record<Page, string> = { podium: "Podium", titres: "Les titres", morceaux: "Les morceaux" };

/** Passage automatique du podium aux titres, une fois le podium dévoilé (ms). */
const AUTO_NEXT_MS = 4500;

export function Results({ state, refresh }: { state: RoomState; refresh: () => void }) {
  const titles = state.settings.titles !== false ? (state.titles ?? []) : [];
  const pages: Page[] = titles.length ? ["podium", "titres", "morceaux"] : ["podium", "morceaux"];
  const [page, setPage] = useState<Page>("podium");
  const [dir, setDir] = useState(1);
  // Pages déjà vues : on ne rejoue pas l'enchaînement automatique, ni tout le spectacle des titres.
  const [seen, setSeen] = useState<Page[]>([]);

  const go = (p: Page) => {
    setSeen((list) => (list.includes(page) ? list : [...list, page]));
    setDir(pages.indexOf(p) >= pages.indexOf(page) ? 1 : -1);
    setPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const index = pages.indexOf(page);
  const next = pages[index + 1];
  const prev = pages[index - 1];

  return (
    <div className="space-y-5">
      <nav className="flex items-center justify-between gap-3" aria-label="Pages de fin de partie">
        <button className="btn btn-ghost px-3" onClick={() => prev && go(prev)} disabled={!prev} aria-label="Page précédente">
          <ChevronLeft size={16} />
        </button>
        <ol className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest">
          {pages.map((p, i) => (
            <li key={p}>
              <button
                onClick={() => go(p)}
                aria-current={p === page ? "page" : undefined}
                className={`flex items-center gap-2 rounded-full px-3 py-1 transition-colors ${p === page ? "bg-accent text-white" : "text-muted hover:text-text"}`}
              >
                <span className="tabular-nums">{i + 1}</span>
                <span className="hidden sm:inline">{LABELS[p]}</span>
              </button>
            </li>
          ))}
        </ol>
        <button className="btn btn-ghost px-3" onClick={() => next && go(next)} disabled={!next} aria-label="Page suivante">
          <ChevronRight size={16} />
        </button>
      </nav>

      <PageWipe page={page} label={LABELS[page]} />
      <AnimatePresence mode="wait" custom={dir}>
        <motion.div key={page} custom={dir} variants={turn} initial="enter" animate="center" exit="exit" style={{ perspective: 1200 }}>
          {page === "podium" && (
            <PodiumPage
              state={state}
              next={next}
              nextLabel={next ? LABELS[next] : ""}
              auto={!seen.includes("podium")}
              onNext={() => next && go(next)}
            />
          )}
          {page === "titres" && <TitlesPage state={state} titles={titles} replay={!seen.includes("titres")} onNext={() => go("morceaux")} />}
          {page === "morceaux" && <TracksPage state={state} refresh={refresh} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

const turn = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 90, rotateY: dir * -18, filter: "blur(6px)" }),
  center: { opacity: 1, x: 0, rotateY: 0, filter: "blur(0px)", transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const, delay: 0.15 } },
  exit: (dir: number) => ({ opacity: 0, x: dir * -90, rotateY: dir * 18, filter: "blur(6px)", transition: { duration: 0.3 } }),
};

/** Changement de page : un bandeau rouge balaie l'écran avec le nom de la page, en style arcade. */
function PageWipe({ page, label }: { page: Page; label: string }) {
  const reduce = useReducedMotion();
  const first = useRef(true);
  const [show, setShow] = useState<Page | null>(null);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setShow(page);
    const t = setTimeout(() => setShow(null), 900);
    return () => clearTimeout(t);
  }, [page]);
  if (reduce) return null;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key={show}
          aria-hidden
          className="pointer-events-none fixed inset-y-0 left-0 z-50 flex w-[160vw] -skew-x-12 items-center justify-center bg-accent"
          initial={{ x: "-170vw" }}
          animate={{ x: "-30vw" }}
          exit={{ x: "110vw", transition: { duration: 0.45, ease: [0.7, 0, 0.84, 0] } }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        >
          <span className="skew-x-12 font-arcade text-5xl text-white sm:text-7xl" style={{ WebkitTextStroke: "3px #000" }}>
            {label}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------------------
// Page 1 : le podium

// Dévoilement : 3e, puis 2e, puis 1er, puis le reste.
const STEPS = [800, 1900, 3100, 4300];

function PodiumPage({ state, next, nextLabel, auto, onNext }: { state: RoomState; next?: Page; nextLabel: string; auto: boolean; onNext: () => void }) {
  const rows = ranking(state);
  const [step, setStep] = useState(0);
  const personOf = (id: string) => state.presentPersons.find((p) => p.id === id);

  useEffect(() => {
    const timers = STEPS.map((ms, i) => setTimeout(() => setStep(i + 1), ms));
    timers.push(setTimeout(() => fireConfetti("big"), STEPS[2]));
    if (auto && next) timers.push(setTimeout(onNext, STEPS[3] + AUTO_NEXT_MS));
    return () => timers.forEach(clearTimeout);
    // Une seule fois par affichage du podium.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const podium = [
    { rank: 2, row: rows[1], height: 120, showAt: 2 },
    { rank: 1, row: rows[0], height: 170, showAt: 3 },
    { rank: 3, row: rows[2], height: 85, showAt: 1 },
  ].filter((p) => p.row);
  const rest = rows.slice(3);

  return (
    <section className="card space-y-8 p-5 sm:p-8">
      <motion.h1 initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="text-center text-3xl font-bold sm:text-4xl">
        Podium
      </motion.h1>

      <div className="flex items-end justify-center gap-3 sm:gap-5">
        {podium.map(({ rank, row, height, showAt }) => {
          const person = personOf(row.player.personId);
          const visible = step >= showAt;
          return (
            <div key={row.player.id} className="flex w-28 flex-col items-center sm:w-36">
              <motion.div
                initial={{ opacity: 0, y: 30, scale: 0.6 }}
                animate={visible ? { opacity: 1, y: 0, scale: 1 } : {}}
                transition={{ type: "spring", stiffness: 240, damping: 16 }}
                className="mb-3 flex flex-col items-center gap-2 text-center"
              >
                {rank === 1 && (
                  <motion.span initial={{ rotate: -30, scale: 0 }} animate={visible ? { rotate: 0, scale: 1 } : {}} transition={{ delay: 0.25, type: "spring" }}>
                    <Crown className="text-accent" size={30} />
                  </motion.span>
                )}
                <Avatar person={person} size={rank === 1 ? 84 : 64} />
                <PlayerName player={row.player} person={person} className="items-center text-center" />
                <span className="text-lg font-bold tabular-nums">
                  <NumberFlow value={visible ? row.score.points : 0} /> pts
                </span>
                {rows.some((o) => o.player.id !== row.player.id && o.score.points === row.score.points) && (
                  <span className="-mt-1 text-xs text-muted">ex æquo</span>
                )}
              </motion.div>
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: visible ? height : 8 }}
                transition={{ type: "spring", stiffness: 140, damping: 18 }}
                className={`flex w-full items-start justify-center rounded-t-xl pt-3 text-3xl font-black ${rank === 1 ? "bg-accent text-white" : "bg-surface-2 text-muted"}`}
              >
                {visible && rank}
              </motion.div>
            </div>
          );
        })}
      </div>

      <motion.div initial={{ opacity: 0 }} animate={step >= 4 ? { opacity: 1 } : {}} className="space-y-4">
        {rest.length > 0 && (
          <ol className="space-y-2">
            {rest.map(({ player, score }, i) => {
              const person = personOf(player.personId);
              return (
                <li key={player.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
                  <span className="w-7 text-center font-bold text-muted">{i + 4}</span>
                  <Avatar person={person} size={40} />
                  <PlayerName player={player} person={person} className="flex-1" />
                  <span className="font-bold tabular-nums">{score.points} pts</span>
                </li>
              );
            })}
          </ol>
        )}
        {next && (
          <div className="space-y-2">
            {auto && step >= 4 && (
              <div className="h-1 overflow-hidden rounded-full bg-surface-2">
                <motion.div className="h-full bg-accent" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: AUTO_NEXT_MS / 1000, ease: "linear" }} />
              </div>
            )}
            <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} className="btn btn-primary w-full py-3 text-base" onClick={onNext}>
              {nextLabel} <ChevronRight size={18} />
            </motion.button>
          </div>
        )}
      </motion.div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Page 2 : les titres, un par un, puis le récapitulatif

function TitlesPage({ state, titles, replay, onNext }: { state: RoomState; titles: NonNullable<RoomState["titles"]>; replay: boolean; onNext: () => void }) {
  const [showing, setShowing] = useState(replay);
  return (
    <section className="space-y-5">
      {showing ? (
        <TitlesShow state={state} titles={titles} onDone={() => setShowing(false)} />
      ) : (
        <>
          <TitlesBoard state={state} titles={titles} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <button className="btn btn-ghost flex-1 py-3" onClick={() => setShowing(true)}>
              <RotateCcw size={16} /> Revoir l&apos;annonce
            </button>
            <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} className="btn btn-primary flex-1 py-3 text-base" onClick={onNext}>
              Les morceaux de chacun <ChevronRight size={18} />
            </motion.button>
          </div>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Page 3 : les morceaux de chacun, et la suite (rejouer ou pas)

function TracksPage({ state, refresh }: { state: RoomState; refresh: () => void }) {
  const [error, setError] = useState("");
  const personOf = (id: string) => state.presentPersons.find((p) => p.id === id);
  const totalPlayers = state.players.length;
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-bold">Les morceaux de chacun</h1>
      <div className="grid gap-4 md:grid-cols-2">
        {state.recap?.map((r, i) => {
          const person = personOf(r.personId);
          return (
            <motion.div key={r.personId} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.08 }} className="card space-y-3">
              <div className="flex items-center gap-3">
                <Avatar person={person} size={40} />
                <h3 className="font-semibold">{person?.name}</h3>
              </div>
              <ul className="space-y-2">
                {r.tracks.map((t) => (
                  <li key={`${t.title}-${t.artist}`} className="flex items-center gap-3 text-sm">
                    <Cover src={t.cover} size={40} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{t.title}</span>
                      <span className="block truncate text-xs text-muted">
                        {t.artist}
                        {t.genre && <span className="text-muted/70"> · {t.genre}</span>}
                      </span>
                    </span>
                    {(t.likes > 0 || t.dislikes > 0) && (
                      <span className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-muted">
                        {t.likes > 0 && (
                          <span className="flex items-center gap-0.5 text-good">
                            <ThumbsUp size={12} /> {t.likes}
                          </span>
                        )}
                        {t.dislikes > 0 && (
                          <span className="flex items-center gap-0.5 text-accent-hover">
                            <ThumbsDown size={12} /> {t.dislikes}
                          </span>
                        )}
                      </span>
                    )}
                    <span className="text-xs text-muted" title={t.foundBy.map((id) => state.players.find((p) => p.id === id)?.pseudo).join(", ")}>
                      trouvé {t.foundBy.length}/{totalPlayers}
                    </span>
                  </li>
                ))}
              </ul>
            </motion.div>
          );
        })}
      </div>

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="card space-y-3 text-center">
        <p className="font-semibold">On en refait une ?</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          {state.me?.isHost ? (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              className="btn btn-primary flex-1 py-3"
              onClick={() =>
                roomAction(state.code, "restart")
                  .then(refresh)
                  .catch((e: Error) => setError(e.message))
              }
            >
              <RotateCcw size={16} /> Rejouer avec les mêmes joueurs
            </motion.button>
          ) : (
            <p className="flex-1 self-center text-sm text-muted">C&apos;est l&apos;hôte qui relance une partie : reste là pour la suivante.</p>
          )}
          <Link href="/" className="btn btn-ghost flex-1 py-3">
            <Home size={16} /> Non, retour à l&apos;accueil
          </Link>
        </div>
        <ErrorText>{error}</ErrorText>
      </motion.div>
    </section>
  );
}
