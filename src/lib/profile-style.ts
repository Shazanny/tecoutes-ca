// Personnalisation d'un profil : la couleur du contour de la photo et une phrase d'accroche.
// Sans dépendance serveur : le navigateur affiche la palette, le serveur vérifie les valeurs.

/** Couleurs proposées pour le contour de la photo, lisibles sur le fond noir du jeu. */
export const PROFILE_COLORS = [
  { id: "rouge", hex: "#ef4444", label: "Rouge" },
  { id: "orange", hex: "#f97316", label: "Orange" },
  { id: "or", hex: "#facc15", label: "Or" },
  { id: "vert", hex: "#22c55e", label: "Vert" },
  { id: "turquoise", hex: "#2dd4bf", label: "Turquoise" },
  { id: "bleu", hex: "#3b82f6", label: "Bleu" },
  { id: "violet", hex: "#a855f7", label: "Violet" },
  { id: "rose", hex: "#ec4899", label: "Rose" },
  { id: "blanc", hex: "#e5e7eb", label: "Blanc" },
] as const;

export type ProfileColor = (typeof PROFILE_COLORS)[number]["hex"];

export const TAGLINE_MAX = 60;

/** Couleur de la palette, sinon null (pas de contour). */
export function cleanColor(input: unknown): ProfileColor | null {
  const hex = typeof input === "string" ? input.trim().toLowerCase() : "";
  return PROFILE_COLORS.find((c) => c.hex === hex)?.hex ?? null;
}

/** Phrase d'accroche sur une ligne, 60 caractères maximum, null si vide. */
export function cleanTagline(input: unknown): string | null {
  if (typeof input !== "string") return null;
  // Pas de caractères de contrôle ni de retours à la ligne : une seule ligne, affichée telle quelle.
  const s = input.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  return s ? [...s].slice(0, TAGLINE_MAX).join("") : null;
}
