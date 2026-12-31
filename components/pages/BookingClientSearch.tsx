"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import type { BookingClient } from "@/lib/booking/client-search";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Props = { onSelect: (client: BookingClient) => void };

export function BookingClientSearch({ onSelect }: Props) {
  const [value, setValue] = useState("");
  const query = value.trim();
  return (
    <div>
      <Label htmlFor="booking-search" className="mb-2 text-current">
        Rechercher par nom, e-mail ou téléphone
      </Label>
      <div className="relative">
        <Search
          aria-hidden
          className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text"
        />
        <Input
          id="booking-search"
          value={value}
          maxLength={120}
          autoComplete="off"
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
          placeholder="Nom, e-mail ou téléphone"
          className="h-11 rounded-2xl border-[#cdbbb2] bg-white/80 pl-9 placeholder:text-text"
        />
      </div>
      {query && <Results key={query} query={query} onSelect={onSelect} />}
    </div>
  );
}

// A new query immediately removes the old choices, even if a request is still in flight.
function Results({ query, onSelect }: Props & { query: string }) {
  const [results, setResults] = useState<BookingClient[] | "error" | null>(
    null,
  );
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/dashboard/client-search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const clients = await response.json();
        if (!controller.signal.aborted) setResults(clients);
      } catch {
        if (!controller.signal.aborted) setResults("error");
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, attempt]);

  return (
    <div
      aria-live="polite"
      className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-border/60 bg-white p-1 text-sm"
    >
      {results === null ? (
        <p className="p-3">Recherche…</p>
      ) : results === "error" ? (
        <button
          type="button"
          className="p-3 underline"
          onClick={() => {
            setResults(null);
            setAttempt(attempt + 1);
          }}
        >
          Recherche impossible. Réessayer
        </button>
      ) : !results.length ? (
        <p className="p-3">Aucune cliente trouvée.</p>
      ) : (
        results.map((client) => (
          <button
            key={client.id}
            type="button"
            onClick={() => onSelect(client)}
            className="block w-full rounded-lg px-3 py-2 text-left wrap-anywhere hover:bg-background/25"
          >
            <span className="block font-semibold">{client.name}</span>
            {client.email}
          </button>
        ))
      )}
    </div>
  );
}
