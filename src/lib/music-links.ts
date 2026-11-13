// Ajout d'un morceau par lien : reconnaître le service et l'identifiant du morceau.
// Sans dépendance serveur : testé dans music-links.test.ts.

export type MusicLink =
  | { kind: "deezer"; id: number }
  /** Lien court Deezer (link.deezer.com, deezer.page.link) : il faut suivre la redirection. */
  | { kind: "deezer-short"; url: string }
  | { kind: "spotify"; id: string }
  | { kind: "youtube"; id: string }
  | { kind: "apple"; id: string }
  /** Pas un lien reconnu : une recherche (titre, artiste…). */
  | { kind: "search"; query: string };

function toUrl(input: string): URL | null {
  const s = input.trim();
  if (!/^(https?:\/\/)?[\w-]+(\.[\w-]+)+\//i.test(s)) return null;
  try {
    return new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
}

/** Lien de morceau Deezer, Spotify, YouTube (Music) ou Apple Music. Sinon : une recherche. */
export function parseMusicLink(input: string): MusicLink {
  const query = input.replace(/\s+/g, " ").trim().slice(0, 200);
  const url = toUrl(query);
  if (!url) return { kind: "search", query };
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const path = url.pathname;

  if (host === "deezer.com" || host.endsWith(".deezer.com")) {
    const m = path.match(/\/track\/(\d+)/);
    if (m) return { kind: "deezer", id: Number(m[1]) };
    if (host === "link.deezer.com") return { kind: "deezer-short", url: url.toString() };
  }
  if (host === "deezer.page.link") return { kind: "deezer-short", url: url.toString() };

  if (host === "open.spotify.com") {
    const m = path.match(/\/track\/([A-Za-z0-9]{22})/);
    if (m) return { kind: "spotify", id: m[1] };
  }

  if (host === "youtu.be") {
    const id = path.split("/")[1];
    if (/^[\w-]{11}$/.test(id ?? "")) return { kind: "youtube", id };
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
    const id = url.searchParams.get("v") ?? path.match(/\/(?:shorts|embed)\/([\w-]{11})/)?.[1];
    if (id && /^[\w-]{11}$/.test(id)) return { kind: "youtube", id };
  }

  if (host === "music.apple.com" || host === "itunes.apple.com") {
    // Morceau dans un album : ?i=<id du morceau>. Page d'un morceau : /song/<nom>/<id>.
    const id = url.searchParams.get("i") ?? path.match(/\/song\/(?:[^/]+\/)?(\d+)/)?.[1];
    if (id && /^\d+$/.test(id)) return { kind: "apple", id };
  }

  return { kind: "search", query };
}
