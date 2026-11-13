/* eslint-disable @next/next/no-img-element -- captures d'écran locales, déjà réduites (WebP) */
import { ArrowLeft, ExternalLink, FileSpreadsheet, Lightbulb, Lock, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui";

export const metadata: Metadata = {
  title: "Importer tes musiques · Qui écoute ça ?",
  description: "Exporter ses titres likés et ses playlists en CSV avec TuneMyMusic, puis les importer dans le jeu.",
};

const TMM = "https://www.tunemymusic.com/fr";

type Step = { title: string; body: React.ReactNode; image?: { src: string; alt: string; width: number; height: number } };

const STEPS: Step[] = [
  {
    title: "Ouvre TuneMyMusic et choisis ta plateforme",
    body: (
      <>
        Va sur{" "}
        <a href={TMM} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-text underline underline-offset-2">
          tunemymusic.com <ExternalLink size={13} />
        </a>{" "}
        (gratuit, sans créer de compte) et clique sur ton service : Spotify, Apple Music, YouTube Music, YouTube, Deezer…
      </>
    ),
    image: { src: "/tuto/1-plateforme.webp", alt: "Accueil de TuneMyMusic : la grille des plateformes, Spotify, Apple Music, YouTube Music, YouTube et Deezer", width: 880, height: 536 },
  },
  {
    title: "Connecte ton compte musical",
    body: (
      <>
        TuneMyMusic t&apos;envoie sur la page de connexion de ton service (Spotify, Deezer…) : c&apos;est elle qui demande ton mot de passe, ni
        TuneMyMusic ni le jeu ne le voient. Tu pourras retirer l&apos;accès ensuite dans les réglages de ton compte.
      </>
    ),
  },
  {
    title: "Coche ce que tu écoutes vraiment",
    body: (
      <>
        Tes <b>titres likés</b> (« Titres likés » sur Spotify, « Coups de cœur » sur Deezer, « J&apos;aime » sur YouTube Music…) et les
        playlists qui te ressemblent. Le but du jeu, c&apos;est qu&apos;on te reconnaisse : évite les playlists de soirée que tout le monde a.
        Puis <b>Choisissez la destination</b>.
      </>
    ),
    image: { src: "/tuto/2-selection.webp", alt: "Étape 2 sur 4 : sélection des playlists et favoris à transférer, puis le bouton Choisissez la destination", width: 880, height: 640 },
  },
  {
    title: "Destination : « Exporter vers le dossier »",
    body: <>Tout en bas de la grille des destinations : on ne transfère vers aucun service, on veut un fichier.</>,
    image: { src: "/tuto/3-destination.webp", alt: "Grille des destinations : la tuile Exporter vers le dossier", width: 880, height: 360 },
  },
  {
    title: "Format CSV, puis Exporter",
    body: <>Choisis bien <b>CSV</b> (pas TXT), puis <b>Exporter</b> et <b>Démarrer le transfert</b>.</>,
    image: { src: "/tuto/4-format-csv.webp", alt: "Fenêtre Fichier : le format CSV coché et le bouton Exporter", width: 620, height: 440 },
  },
  {
    title: "Télécharge le fichier",
    body: <>Quand le transfert est terminé, <b>Télécharger</b> : tu obtiens un fichier <code className="rounded bg-surface-2 px-1">.csv</code>, inutile de l&apos;ouvrir.</>,
    image: { src: "/tuto/5-telecharger.webp", alt: "Transfert terminé : le bouton Télécharger", width: 880, height: 505 },
  },
  {
    title: "Importe-le dans le jeu",
    body: (
      <>
        <Link href="/profil" className="font-semibold text-text underline underline-offset-2">
          Mon profil
        </Link>{" "}
        → <b>Ajouter des musiques</b>, ou glisse le fichier dans le cadre. Le jeu te dit combien de titres il a lus et combien sont nouveaux.
        C&apos;est tout : tes morceaux peuvent tomber dès la prochaine partie.
      </>
    ),
    image: { src: "/tuto/6-import-jeu.webp", alt: "Mon profil, Mes musiques : le fichier importé, 3 titres lus sur 3 lignes, 3 nouveaux dans ta liste", width: 640, height: 340 },
  },
];

export default function TutoPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <div className="flex items-center justify-between">
        <Link href="/" className="w-fit">
          <Logo />
        </Link>
        <Link href="/" className="flex items-center gap-1 text-sm text-muted hover:text-text">
          <ArrowLeft size={16} /> Accueil
        </Link>
      </div>

      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">Tuto · 2 minutes</p>
        <h1 className="text-3xl font-bold tracking-tight">Importer tes musiques</h1>
        <p className="text-muted">
          Le jeu a besoin de la liste de tes titres pour en tirer pendant les parties. Le plus simple : <b className="text-text">TuneMyMusic</b>,
          qui exporte tes titres likés et tes playlists en CSV, depuis à peu près n&apos;importe quel service. C&apos;est ce qu&apos;on a utilisé
          pour nos propres bibliothèques.
        </p>
        <p className="flex items-center gap-2 text-sm text-muted">
          <UserRound size={15} className="text-accent" /> Pas encore de profil ?{" "}
          <Link href="/profil" className="font-semibold text-text underline underline-offset-2">
            Crée-le d&apos;abord
          </Link>{" "}
          (un prénom et un mot de passe).
        </p>
      </header>

      <ol className="space-y-4">
        {STEPS.map((step, i) => (
          <li key={step.title} className="card space-y-3">
            <div className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent font-arcade text-sm text-white">{i + 1}</span>
              <div className="space-y-1">
                <h2 className="font-semibold leading-8">{step.title}</h2>
                <p className="text-sm text-muted">{step.body}</p>
              </div>
            </div>
            {step.image && (
              <img
                src={step.image.src}
                alt={step.image.alt}
                width={step.image.width}
                height={step.image.height}
                loading="lazy"
                className="mx-auto h-auto w-full rounded-lg border border-line"
                style={{ maxWidth: step.image.width }}
              />
            )}
          </li>
        ))}
      </ol>

      <section className="card space-y-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Lightbulb size={18} className="text-accent" /> Bon à savoir
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-muted">
          <li>
            <b className="text-text">Plusieurs fichiers</b> : importe-les tous (titres likés, playlists, plusieurs services). Le jeu les fusionne
            sans doublons. Si TuneMyMusic limite le nombre de titres par transfert, exporte en plusieurs fois.
          </li>
          <li>
            <b className="text-text">Mettre à jour</b> : refais un export et importe-le. Seuls les nouveaux titres s&apos;ajoutent. Le bouton ↻ à côté
            d&apos;un fichier le <i>remplace</i> par la nouvelle version.
          </li>
          <li>
            <b className="text-text">Un ou deux sons</b> : pas besoin de tout réexporter, un CSV de quelques lignes suffit.
          </li>
          <li>
            <b className="text-text">Sans TuneMyMusic</b> : les exports Spotify, Deezer et YouTube marchent aussi, comme l&apos;export texte
            d&apos;une playlist depuis l&apos;app Apple Music ou iTunes (menu Fichier → Bibliothèque), et n&apos;importe quel CSV avec une colonne
            titre et une colonne artiste :
          </li>
        </ul>
        <pre className="overflow-x-auto rounded-lg border border-line bg-surface-2 px-4 py-3 font-mono text-xs leading-relaxed">
          {`Titre,Artiste
Basique,Orelsan
Heathens,Twenty One Pilots
HUMBLE.,Kendrick Lamar`}
        </pre>
      </section>

      <section className="card flex items-start gap-3">
        <Lock size={18} className="mt-0.5 shrink-0 text-accent" />
        <div className="space-y-1 text-sm text-muted">
          <h2 className="font-semibold text-text">Ce que le jeu garde</h2>
          <p>
            Le fichier est lu tout de suite, puis oublié : le jeu garde seulement le titre et l&apos;artiste de chaque morceau (et son code ISRC ou
            son ID Deezer quand l&apos;export les donne). Ta liste n&apos;est visible que par toi : les autres voient juste ton nombre de titres.
          </p>
        </div>
      </section>

      <Link href="/profil" className="btn btn-primary w-full py-3 text-base">
        <FileSpreadsheet size={18} /> J&apos;ai mon fichier : aller à mon profil
      </Link>
    </main>
  );
}
