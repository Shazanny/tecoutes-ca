import { Suspense } from "react";
import { RoomClient } from "@/components/RoomClient";

export default function RoomPage({ params }: PageProps<"/salon/[code]">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-muted">Chargement du salon…</p>}>
      {params.then(({ code }) => (
        <RoomClient code={code.toUpperCase()} />
      ))}
    </Suspense>
  );
}
