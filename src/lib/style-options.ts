import "server-only";
import { getLibraries, getPersons } from "./persons";
import { getStore } from "./store";
import { cachedArtistTags } from "./artist-styles";
import { STYLES, stylesOfGenre, trackStyles, type StyleId } from "./styles";
import { artistCore, trackKey } from "./text";
import { cachedDetails } from "./track-info";
import type { StyleOption } from "./types";

// Styles proposés pour une partie, d'après les morceaux des personnes présentes : ceux dont on connaît
// déjà le style (bibliothèque parcourue, parties précédentes), et à défaut les statistiques de partie.
// On n'envoie que des totaux par style, jamais qui a quoi : les bibliothèques restent privées.

/** En dessous de ce nombre de styles connus dans la bibliothèque, on complète avec les statistiques. */
const FEW_KNOWN = 30;

export async function styleOptions(input: unknown): Promise<StyleOption[]> {
  const known = new Set((await getPersons()).map((p) => p.id));
  const ids = [...new Set((Array.isArray(input) ? input : []).filter((x): x is string => typeof x === "string" && known.has(x)))].slice(0, 20);
  const tracks = new Map<StyleId, number>();
  const persons = new Map<StyleId, number>();
  let total = 0;
  if (ids.length > 0) {
    const [libraries, stats] = await Promise.all([getLibraries(ids), getStore().getPersonStats(ids)]);
    for (const id of ids) {
      const mine = new Map<StyleId, number>();
      let counted = 0;
      const lib = libraries.get(id) ?? [];
      // Style de chaque titre : son artiste sur MusicBrainz, sinon son album sur Deezer (déjà cherchés).
      const [details, tags] = await Promise.all([cachedDetails(lib), cachedArtistTags(lib.map((t) => t.artist))]);
      for (const t of lib) {
        const d = details[trackKey(t.title, t.artist)];
        if (d && !d.found) continue;
        const families = trackStyles(tags.get(artistCore(t.artist)), d?.genres);
        if (families.size === 0) continue;
        counted++;
        for (const s of families) mine.set(s, (mine.get(s) ?? 0) + 1);
      }
      if (counted < FEW_KNOWN) {
        // Bibliothèque pas encore parcourue : les styles de ses morceaux passés en partie.
        for (const [genre, n] of Object.entries(stats.find((s) => s.person_id === id)?.genres ?? {})) {
          counted += n;
          for (const s of stylesOfGenre(genre)) mine.set(s, (mine.get(s) ?? 0) + n);
        }
      }
      total += counted;
      for (const [s, n] of mine) {
        tracks.set(s, (tracks.get(s) ?? 0) + n);
        persons.set(s, (persons.get(s) ?? 0) + 1);
      }
    }
  }
  return STYLES.map((s) => {
    const n = tracks.get(s.id) ?? 0;
    return { id: s.id, tracks: n, percent: total ? Math.round((n / total) * 100) : 0, persons: persons.get(s.id) ?? 0 };
  });
}
