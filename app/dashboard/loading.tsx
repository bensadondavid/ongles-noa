import { Loader2 } from "lucide-react";

export default function DashboardLoading() {
  return (
    <div
      role="status"
      className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center text-stone-800"
    >
      <Loader2 aria-hidden="true" className="size-8 motion-safe:animate-spin" />
      <p className="font-semibold">Chargement du tableau de bord…</p>
    </div>
  );
}
