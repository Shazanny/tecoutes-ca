"use client";

// Outils côté navigateur : appels API, jeton du joueur, état du salon en direct.

import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { RoomState } from "./types";

const tokenKey = (code: string) => `qe:token:${code.toUpperCase()}`;

export function getToken(code: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(tokenKey(code));
  } catch {
    return null;
  }
}

export function saveToken(code: string, token: string) {
  try {
    localStorage.setItem(tokenKey(code), token);
  } catch {
    // Navigation privée : le jeton ne survivra pas à un rechargement.
  }
}

export function forgetToken(code: string) {
  try {
    localStorage.removeItem(tokenKey(code));
  } catch {}
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(
  path: string,
  opts: { method?: string; body?: unknown; code?: string; account?: boolean; timeoutMs?: number } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  // Fichiers (CSV, photo) : envoyés tels quels, le navigateur pose le bon type.
  const raw = opts.body instanceof FormData || opts.body instanceof Blob;
  if (opts.body !== undefined && !raw) headers["content-type"] = "application/json";
  if (opts.body instanceof Blob && opts.body.type) headers["content-type"] = opts.body.type;
  const token = opts.code ? getToken(opts.code) : null;
  if (token) headers["x-player-token"] = token;
  const session = opts.account ? getAccountSession() : null;
  if (session) headers["x-account-token"] = session.token;
  const res = await fetch(path, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers,
    body: opts.body === undefined ? undefined : raw ? (opts.body as BodyInit) : JSON.stringify(opts.body),
    cache: "no-store",
    // Une requête bloquée ne doit jamais figer l'écran : on abandonne et on réessaie.
    signal: AbortSignal.timeout(opts.timeoutMs ?? 30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? "Erreur réseau.");
  return data as T;
}

// ---------------------------------------------------------------------------
// Profil connecté sur ce navigateur (jeton `id.secret` donné à la connexion)

const ACCOUNT_KEY = "qe:account";
const ACCOUNT_EVENT = "qe:account";

export type AccountSession = { id: string; token: string };

function readAccountRaw(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(ACCOUNT_KEY);
  } catch {
    return null;
  }
}

function parseSession(raw: string | null): AccountSession | null {
  if (!raw) return null;
  const id = raw.split(".")[0];
  return id ? { id, token: raw } : null;
}

export function getAccountSession(): AccountSession | null {
  return parseSession(readAccountRaw());
}

export function saveAccountSession(token: string) {
  try {
    localStorage.setItem(ACCOUNT_KEY, token);
  } catch {
    // Navigation privée : il faudra se reconnecter au prochain chargement.
  }
  window.dispatchEvent(new Event(ACCOUNT_EVENT));
}

export function forgetAccountSession() {
  try {
    localStorage.removeItem(ACCOUNT_KEY);
  } catch {}
  window.dispatchEvent(new Event(ACCOUNT_EVENT));
}

function subscribeAccount(onChange: () => void) {
  window.addEventListener(ACCOUNT_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(ACCOUNT_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Profil connecté, mis à jour à la connexion, à la déconnexion et depuis les autres onglets. */
export function useAccountSession(): AccountSession | null {
  const raw = useSyncExternalStore(subscribeAccount, readAccountRaw, () => null);
  return useMemo(() => parseSession(raw), [raw]);
}

/** Action d'un joueur dans un salon (vote, lancer, suivant…). */
export function roomAction<T = unknown>(code: string, action: string, body: unknown = {}) {
  return api<T>(`/api/rooms/${code}/${action}`, { body, code });
}

let supabase: ReturnType<typeof createClient> | null = null;

function realtimeClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  supabase ??= createClient(url, key, { auth: { persistSession: false } });
  return supabase;
}

/**
 * État du salon, rafraîchi en continu : temps réel Supabase quand il est configuré,
 * sinon interrogation régulière du serveur (mode local).
 */
export function useRoomState(code: string) {
  const [state, setState] = useState<RoomState | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const offset = useRef(0); // heure serveur - heure locale
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const sent = Date.now();
    try {
      const s = await api<RoomState>(`/api/rooms/${code}/state`, { code, timeoutMs: 8000 });
      const received = Date.now();
      offset.current = s.serverNow - (sent + received) / 2;
      setState(s);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, "Connexion au serveur perdue."));
    } finally {
      inFlight.current = false;
    }
  }, [code]);

  const realtime = state?.realtime ?? false;

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => void refresh(), realtime ? 4000 : 1000);
    // Retour sur l'onglet : le navigateur ralentit les onglets cachés, on redonne signe de vie
    // tout de suite (sinon le joueur peut rester compté absent quelques secondes de trop).
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    let channel: RealtimeChannel | null = null;
    const client = realtime ? realtimeClient() : null;
    if (client) {
      channel = client
        .channel(`room-${code}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "room_signals", filter: `code=eq.${code}` }, () => void refresh())
        .subscribe();
    }
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      if (channel && client) void client.removeChannel(channel);
    };
  }, [code, refresh, realtime]);

  const serverNow = useCallback(() => Date.now() + offset.current, []);
  return { state, error, refresh, serverNow };
}
