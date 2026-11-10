"use client";

import { UserPlus } from "lucide-react";
import Link from "next/link";
import { useAccountSession } from "@/lib/client";
import type { PublicPerson } from "@/lib/types";
import { Avatar } from "../ui";

/** Lien « Mon profil » (avec ma photo) ou « Créer mon profil ». */
export function ProfileLink({ persons }: { persons: PublicPerson[] }) {
  const session = useAccountSession();
  const me = session ? persons.find((p) => p.id === session.id) : undefined;
  if (session) {
    return (
      <Link href="/profil" className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3 text-sm font-semibold hover:border-muted">
        <Avatar person={me} size={28} />
        Mon profil
      </Link>
    );
  }
  return (
    <Link href="/profil" className="btn btn-ghost text-sm">
      <UserPlus size={16} /> Créer mon profil
    </Link>
  );
}
