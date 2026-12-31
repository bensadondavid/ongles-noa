"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";

export default function DashboardError({ retry }: { retry: () => void }) {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <section className="w-full max-w-md rounded-2xl bg-border/40 p-6 text-center text-stone-900 sm:p-8">
        <TriangleAlert aria-hidden="true" className="mx-auto size-8" />
        <h1 role="alert" className="mt-4 text-xl font-semibold">
          Impossible d’afficher cette page
        </h1>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => retry()}
            className="rounded-lg bg-white px-4 py-3 font-semibold text-stone-700 hover:bg-white/85"
          >
            Réessayer
          </button>
          <Link
            href="/dashboard"
            className="rounded-lg border border-stone-700/60 px-4 py-3 font-semibold hover:bg-white/10"
          >
            Voir le planning
          </Link>
        </div>
      </section>
    </div>
  );
}
