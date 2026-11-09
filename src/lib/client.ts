"use client";

// Outils côté navigateur : appels API, jeton du joueur, état du salon en direct.

import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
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
  opts: { method?: string; body?: unknown; code?: string; timeoutMs?: number } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  const token = opts.code ? getToken(opts.code) : null;
  if (token) headers["x-player-token"] = token;
  const res = await fetch(path, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
    // Une requête bloquée ne doit jamais figer l'écran : on abandonne et on réessaie.
    signal: AbortSignal.timeout(opts.timeoutMs ?? 30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? "Erreur réseau.");
  return data as T;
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
      if (channel && client) void client.removeChannel(channel);
    };
  }, [code, refresh, realtime]);

  const serverNow = useCallback(() => Date.now() + offset.current, []);
  return { state, error, refresh, serverNow };
}
