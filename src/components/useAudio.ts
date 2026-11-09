"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Un seul élément <audio> pour toute la partie. Les navigateurs bloquent le son
// tant que l'utilisateur n'a pas cliqué : unlock() est appelé par « Je suis prêt ».

/** 0,1 s de silence en WAV (8 kHz, 8 bits, mono). */
function silentWavUrl(): string {
  const samples = 800;
  const buf = new ArrayBuffer(44 + samples);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, 8000, true);
  v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  str(36, "data");
  v.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

const VOLUME_KEY = "qe:volume";

export type AudioEngine = ReturnType<typeof useAudio>;

export function useAudio() {
  const ref = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fade = useRef<number | null>(null);
  const volumeRef = useRef(0.8);
  const [unlocked, setUnlocked] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [volume, setVolumeState] = useState(() => {
    if (typeof window === "undefined") return 0.8;
    try {
      const saved = localStorage.getItem(VOLUME_KEY);
      const v = Number(saved);
      if (saved !== null && v >= 0 && v <= 1) return v;
    } catch {}
    return 0.8;
  });
  const [muted, setMuted] = useState(false);

  const el = useCallback(() => {
    if (!ref.current) {
      ref.current = new Audio();
      ref.current.preload = "auto";
    }
    return ref.current;
  }, []);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
      ref.current?.pause();
    };
  }, []);

  useEffect(() => {
    const a = el();
    volumeRef.current = volume;
    if (fade.current === null) a.volume = volume;
    a.muted = muted;
  }, [volume, muted, el]);

  const cancelFade = useCallback(() => {
    if (fade.current !== null) cancelAnimationFrame(fade.current);
    fade.current = null;
    if (ref.current) ref.current.volume = volumeRef.current;
  }, []);

  const setVolume = useCallback((v: number) => {
    setVolumeState(v);
    try {
      localStorage.setItem(VOLUME_KEY, String(v));
    } catch {}
  }, []);

  /** À appeler dans un clic : débloque la lecture audio pour la suite de la partie. */
  const unlock = useCallback(async () => {
    const a = el();
    try {
      a.src = silentWavUrl();
      await a.play();
      a.pause();
      setUnlocked(true);
      setBlocked(false);
    } catch {
      setUnlocked(false);
    }
  }, [el]);

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    cancelFade();
    const a = el();
    a.pause();
  }, [el, cancelFade]);

  /** Baisse le son progressivement puis coupe (fin de manche, passage au classement). */
  const fadeOut = useCallback(
    (ms = 1500) => {
      const a = el();
      if (a.paused || fade.current !== null) return;
      const from = a.volume;
      const t0 = performance.now();
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / ms);
        a.volume = from * (1 - k);
        if (k < 1) fade.current = requestAnimationFrame(step);
        else {
          fade.current = null;
          a.pause();
          a.volume = volumeRef.current;
        }
      };
      fade.current = requestAnimationFrame(step);
    },
    [el],
  );

  /**
   * Joue `url` en démarrant à l'instant serveur `startsAt`.
   * `serverNow` donne l'heure du serveur vue depuis ce PC.
   */
  const playAt = useCallback(
    (url: string, startsAt: number, serverNow: () => number) => {
      stop();
      const a = el();
      a.volume = volumeRef.current;
      a.src = url;
      a.load();
      const begin = () => {
        const late = (serverNow() - startsAt) / 1000;
        if (late > 29) return; // l'extrait (30 s) est déjà fini
        try {
          if (late > 0.25) a.currentTime = late;
        } catch {}
        a.play().then(
          () => setBlocked(false),
          () => setBlocked(true),
        );
      };
      const delay = startsAt - serverNow();
      if (delay > 0) timer.current = setTimeout(begin, delay);
      else if (a.readyState >= 1) begin();
      else a.addEventListener("loadedmetadata", begin, { once: true });
    },
    [el, stop],
  );

  /** Relance l'extrait depuis le début, sur ce PC seulement. */
  const replay = useCallback(() => {
    const a = el();
    a.currentTime = 0;
    a.play().then(
      () => setBlocked(false),
      () => setBlocked(true),
    );
  }, [el]);

  /** Après un blocage du navigateur : reprend à la bonne position. */
  const resume = useCallback(
    (startsAt: number | null, serverNow: () => number) => {
      const a = el();
      if (startsAt) {
        const late = (serverNow() - startsAt) / 1000;
        if (late > 0 && late < 29) a.currentTime = late;
      }
      a.play().then(
        () => {
          setBlocked(false);
          setUnlocked(true);
        },
        () => setBlocked(true),
      );
    },
    [el],
  );

  return { unlock, unlocked, blocked, playAt, stop, fadeOut, replay, resume, volume, setVolume, muted, setMuted };
}
