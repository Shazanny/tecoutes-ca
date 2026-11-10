"use client";

import { AnimatePresence, MotionConfig, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { api, forgetToken, getAccountSession, roomAction, saveToken, useRoomState } from "@/lib/client";
import type { RoomState } from "@/lib/types";
import { IdentityForm, identityPayload } from "./IdentityForm";
import { Lobby } from "./Lobby";
import { PresencePanel } from "./PresencePanel";
import { Preparing } from "./Preparing";
import { Results } from "./Results";
import { Stage } from "./game/Stage";
import { screen } from "./game/shared";
import { Avatar, ErrorText, Logo, PlayerName } from "./ui";
import { useAudio, type AudioEngine } from "./useAudio";

export function RoomClient({ code }: { code: string }) {
  const { state, error, refresh, serverNow } = useRoomState(code);
  const audio = useAudio();
  const router = useRouter();
  // Panneau de l'hôte pour ajouter / retirer des personnes pendant la partie.
  const [presenceOpen, setPresenceOpen] = useState(false);
  // Page gardée en mémoire par Next quand on la quitte : le panneau ne doit pas être encore ouvert au retour.
  useLayoutEffect(() => () => setPresenceOpen(false), []);

  if (error?.status === 404) {
    return (
      <Shell code={code}>
        <div className="card space-y-3 text-center">
          <p className="font-semibold">Ce salon n&apos;existe pas (ou plus).</p>
          <Link href="/" className="btn btn-primary">
            Retour à l&apos;accueil
          </Link>
        </div>
      </Shell>
    );
  }
  if (!state) {
    return (
      <Shell code={code}>
        <p className="text-center text-muted">{error ? error.message : "Chargement du salon…"}</p>
      </Shell>
    );
  }

  const meInfo = state.me;
  const myPerson = state.presentPersons.find((p) => p.id === meInfo?.personId);

  return (
    <Shell
      code={code}
      right={
        meInfo && (
          <div className="flex items-center gap-2">
            <Avatar person={myPerson} size={32} />
            <PlayerName player={meInfo} person={myPerson} className="text-sm" />
          </div>
        )
      }
    >
      {error && <ErrorText>Connexion au serveur instable… ({error.message})</ErrorText>}
      <MotionConfig reducedMotion="user">
        <AnimatePresence mode="wait">
          <motion.div key={meInfo ? state.status : "join"} {...screen}>
            {!meInfo ? (
              <JoinForm state={state} audio={audio} onJoined={refresh} />
            ) : state.status === "lobby" ? (
              <Lobby state={state} audio={audio} refresh={refresh} />
            ) : state.status === "preparing" ? (
              <Preparing state={state} refresh={refresh} />
            ) : state.status === "playing" ? (
              <Stage state={state} audio={audio} serverNow={serverNow} refresh={refresh} />
            ) : (
              <Results state={state} refresh={refresh} />
            )}
          </motion.div>
        </AnimatePresence>
      </MotionConfig>
      <AnimatePresence>
        {meInfo?.isHost && state.status === "playing" && presenceOpen && (
          <PresencePanel state={state} refresh={refresh} onClose={() => setPresenceOpen(false)} />
        )}
      </AnimatePresence>
      {meInfo?.isHost && state.status === "playing" && !presenceOpen && (
        <button
          className="mx-auto block text-xs text-muted underline-offset-2 hover:text-text hover:underline"
          onClick={() => setPresenceOpen(true)}
        >
          Ajouter ou retirer des personnes
        </button>
      )}
      {meInfo?.isHost && (
        <button
          className="mx-auto block text-xs text-muted underline-offset-2 hover:text-text hover:underline"
          onClick={async () => {
            if (!confirm("Fermer le salon pour tout le monde ?")) return;
            await roomAction(code, "close").catch(() => {});
            forgetToken(code);
            router.push("/");
          }}
        >
          Fermer le salon
        </button>
      )}
      {meInfo && !meInfo.isHost && state.status !== "finished" && (
        <button
          className="mx-auto block text-xs text-muted underline-offset-2 hover:text-text hover:underline"
          onClick={async () => {
            if (!confirm("Quitter le salon ?")) return;
            await roomAction(code, "kick", { playerId: meInfo.playerId }).catch(() => {});
            forgetToken(code);
            router.push("/");
          }}
        >
          Quitter le salon
        </button>
      )}
    </Shell>
  );
}

function Shell({ code, right, children }: { code: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-5">
      <header className="flex items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex items-center gap-3">
          <Link href="/">
            <Logo />
          </Link>
          <span className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-sm tracking-widest" title="Code du salon">
            {code}
          </span>
        </div>
        {right}
      </header>
      {children}
    </div>
  );
}

function JoinForm({ state, audio, onJoined }: { state: RoomState; audio: AudioEngine; onJoined: () => void }) {
  // Connecté à un profil présent dans ce salon : il est choisi d'avance.
  const [identity, setIdentity] = useState(() => {
    const me = getAccountSession();
    const mine = me && state.presentPersons.some((p) => p.id === me.id) && !state.takenPersons.includes(me.id);
    return { personId: mine ? me.id : "", pseudo: "", useName: true };
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const free = state.presentPersons.filter((p) => !state.takenPersons.includes(p.id));
  const resuming = state.resumablePersons.includes(identity.personId);
  const chosenName = state.presentPersons.find((p) => p.id === identity.personId)?.name;

  if (state.status === "finished") {
    return <div className="card text-center text-muted">Cette partie est terminée.</div>;
  }

  return (
    <form
      className="card mx-auto w-full max-w-md space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        // Dans le clic : débloque le son, indispensable si la partie a déjà commencé.
        void audio.unlock();
        setBusy(true);
        setError("");
        try {
          const res = await api<{ token: string }>(`/api/rooms/${state.code}/join`, {
            body: identityPayload(identity, state.presentPersons),
          });
          saveToken(state.code, res.token);
          onJoined();
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        <h1 className="text-xl font-bold">Rejoindre le salon</h1>
        <p className="text-sm text-muted">
          {state.players.length} joueur{state.players.length > 1 ? "s" : ""} déjà là
        </p>
        {resuming ? (
          <p className="mt-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm">
            {chosenName} n&apos;est plus connecté : tu reprends sa place{state.status === "lobby" ? "" : ", avec ses points"}. Son
            ancien onglet ne pourra plus jouer.
          </p>
        ) : (
          state.status !== "lobby" && (
            <p className="mt-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm">
              {state.status === "preparing"
                ? "Le tirage des morceaux est en cours : tu arrives juste avant la première manche."
                : "La partie a déjà commencé : tu la rejoins à la manche en cours, en partant de 0 point."}
            </p>
          )
        )}
      </div>
      {free.length === 0 ? (
        <p className="text-sm text-muted">Toutes les personnes présentes ont déjà un joueur.</p>
      ) : (
        <IdentityForm
          persons={state.presentPersons}
          taken={state.takenPersons}
          resumable={state.resumablePersons}
          value={identity}
          onChange={setIdentity}
        />
      )}
      <ErrorText>{error}</ErrorText>
      <button className="btn btn-primary w-full" disabled={busy || !free.some((p) => p.id === identity.personId)}>
        {busy ? "Connexion…" : resuming ? "Reprendre ma place" : "Entrer dans le salon"}
      </button>
    </form>
  );
}
