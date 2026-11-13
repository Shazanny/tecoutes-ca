// Mode pochette : la pochette de l'album, floutée, à la place du son pendant le vote.
// Le serveur n'envoie qu'une vignette minuscule (quelques pixels de côté : illisible même ouverte à
// part), jamais l'adresse de la vraie pochette. Elle se précise en trois étapes au fil du chrono, et
// la vraie pochette n'arrive qu'à la révélation, avec le son.
// Sans dépendance serveur : testé dans cover-blur.test.ts.

import { trackKey } from "./text";

/** Côté (px) de la vignette envoyée à chaque étape. */
export const COVER_SIZES = [6, 12, 24] as const;
/** Flou ajouté par le navigateur à chaque étape (px), sur la vignette agrandie. */
export const COVER_BLUR = [18, 11, 5] as const;
/** Sans limite de temps pour voter : une étape toutes les 10 s. */
const STEP_WITHOUT_LIMIT = 10_000;

export type CoverStage = 0 | 1 | 2;

function stepMs(startsAt: number, voteEndsAt: number | null): number {
  return voteEndsAt !== null && voteEndsAt > startsAt ? (voteEndsAt - startsAt) / 3 : STEP_WITHOUT_LIMIT;
}

/**
 * Étape de netteté à l'heure `now` : 0 au début du vote, 1 au tiers du chrono, 2 aux deux tiers.
 * C'est le serveur qui la calcule : impossible de demander une vignette plus nette en avance.
 */
export function coverStage(now: number, startsAt: number | null, voteEndsAt: number | null): CoverStage {
  if (startsAt === null || now < startsAt) return 0;
  const step = stepMs(startsAt, voteEndsAt);
  const elapsed = now - startsAt;
  return elapsed >= 2 * step ? 2 : elapsed >= step ? 1 : 0;
}

/** Heure (serveur) où commence l'étape suivante, null si c'est déjà la dernière. */
export function nextCoverStageAt(startsAt: number | null, voteEndsAt: number | null, stage: number): number | null {
  if (startsAt === null || stage >= 2) return null;
  return startsAt + (stage + 1) * stepMs(startsAt, voteEndsAt);
}

/** Pochette Deezer (`…/images/cover/<md5 sur 32 caractères>/500x500-000000-80-0-0.jpg`). */
const DEEZER_COVER = /^(https:\/\/(?:cdn-images|e-cdns-images)\.dzcdn\.net\/images\/cover\/[0-9a-f]{32}\/)\d+x\d+(-[0-9a-z-]+\.jpg)$/i;

/**
 * Le morceau a-t-il une vraie pochette ? Deezer renvoie une adresse sans identifiant
 * (`…/images/cover//500x500…`) quand l'album n'en a pas.
 */
export function hasCover(cover: string | null | undefined): cover is string {
  if (!cover) return false;
  return DEEZER_COVER.test(cover) || cover.startsWith("data:image/");
}

/**
 * Clés de la pochette d'un morceau : deux morceaux qui en partagent une montrent la même image, donc
 * une fois la première reconnue, la seconde est donnée. L'image Deezer (même pochette sous un autre
 * nom : réédition, single tiré de l'album) et le nom de l'album chez le même artiste (deluxe…).
 */
export function coverKeys(track: { cover: string | null | undefined; album: string | null | undefined; artist: string }): string[] {
  const keys: string[] = [];
  const image = track.cover?.match(DEEZER_COVER)?.[1].match(/[0-9a-f]{32}/i)?.[0];
  if (image) keys.push(`img:${image.toLowerCase()}`);
  if (track.album?.trim()) keys.push(`album:${trackKey(track.album, track.artist)}`);
  return keys;
}

/** Adresse de la même pochette Deezer en `size` × `size` px, null si ce n'est pas une pochette Deezer. */
export function tinyCoverUrl(cover: string, size: number): string | null {
  const m = cover.match(DEEZER_COVER);
  return m ? `${m[1]}${size}x${size}${m[2]}` : null;
}

/**
 * Vignette d'une pochette du faux Deezer (un SVG en data:, avec les initiales de l'artiste) :
 * seulement sa couleur de fond, sans le texte.
 */
export function plainCoverSvg(cover: string): string {
  let color = "#555";
  if (cover.startsWith("data:image/svg+xml")) {
    const svg = decodeURIComponent(cover.slice(cover.indexOf(",") + 1));
    color = svg.match(/fill="(#[0-9a-f]{3,8})"/i)?.[1] ?? color;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="${color}"/></svg>`;
}
