"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Check, Minus, Plus, RotateCcw } from "lucide-react";

import { DashboardPage } from "./DashboardPage";
import { Button } from "@/components/ui/button";

type CatalogItem = {
  id: string;
  name: string;
  price: number;
};

type CalculatorProps = {
  services: CatalogItem[];
  options: CatalogItem[];
};

const currencyFormatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "ILS",
  maximumFractionDigits: 0,
});

function formatPrice(price: number) {
  return currencyFormatter.format(price);
}

type SelectableItemProps = {
  item: CatalogItem;
  selected: boolean;
  onToggle: () => void;
};

function SelectableItem({ item, selected, onToggle }: SelectableItemProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onToggle}
      className={`group flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors sm:px-4 ${
        selected
          ? "border-[#b59b8a] bg-[#f4ebe4]"
          : "border-transparent bg-white hover:bg-[#faf5f1]"
      }`}
    >
      <span
        className={`flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
          selected
            ? "border-[#604439] bg-[#604439] text-white"
            : "border-[#cdbdb1] text-transparent group-hover:border-[#604439]"
        }`}
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>
      <span className="min-w-0 flex-1 break-words text-sm font-medium leading-snug wrap-anywhere">
        {item.name}
      </span>
      <span className="shrink-0 text-sm font-semibold tabular-nums">
        {formatPrice(item.price)}
      </span>
    </button>
  );
}

type OptionItemProps = SelectableItemProps & {
  quantity: number;
  onQuantityChange: (quantity: number) => void;
};

function OptionItem({
  item,
  selected,
  onToggle,
  quantity,
  onQuantityChange,
}: OptionItemProps) {
  return (
    <div
      className={`rounded-xl border transition-colors ${
        selected
          ? "border-[#b59b8a] bg-[#f4ebe4]"
          : "border-transparent bg-white hover:bg-[#faf5f1]"
      }`}
    >
      <button
        type="button"
        aria-pressed={selected}
        onClick={onToggle}
        className="group flex min-h-14 w-full items-center gap-3 px-3 py-3 text-left sm:px-4"
      >
        <span
          className={`flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
            selected
              ? "border-[#604439] bg-[#604439] text-white"
              : "border-[#cdbdb1] text-transparent group-hover:border-[#604439]"
          }`}
        >
          <Check className="size-3.5" strokeWidth={3} />
        </span>
        <span className="min-w-0 flex-1 break-words text-sm font-medium leading-snug wrap-anywhere">
          {item.name}
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">
          {formatPrice(item.price)}
        </span>
      </button>

      {selected && (
        <div className="flex items-center justify-between border-t border-[#e8dcd3] px-3 py-2.5 sm:px-4">
          <span className="text-xs text-[#74594d]">Quantité</span>
          <div
            className="flex items-center gap-1"
            role="group"
            aria-label={`Quantité pour ${item.name}`}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="size-11 rounded-full bg-white text-[#604439] hover:bg-[#ede0d6]"
              onClick={() => onQuantityChange(Math.max(1, quantity - 1))}
              disabled={quantity === 1}
              aria-label={`Diminuer la quantité de ${item.name}`}
            >
              <Minus />
            </Button>
            <span className="w-7 text-center text-sm font-semibold">
              {quantity}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="size-11 rounded-full bg-white text-[#604439] hover:bg-[#ede0d6]"
              onClick={() => onQuantityChange(Math.min(10, quantity + 1))}
              disabled={quantity === 10}
              aria-label={`Augmenter la quantité de ${item.name}`}
            >
              <Plus />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Calculator({ services, options }: CalculatorProps) {
  const [selectedServices, setSelectedServices] = useState<Set<string>>(
    () => new Set(),
  );
  const [selectedOptions, setSelectedOptions] = useState<Map<string, number>>(
    () => new Map(),
  );

  const toggleService = (id: string) => {
    setSelectedServices((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleOption = (id: string) => {
    setSelectedOptions((current) => {
      const next = new Map(current);
      if (next.has(id)) next.delete(id);
      else next.set(id, 1);
      return next;
    });
  };

  const changeOptionQuantity = (id: string, quantity: number) => {
    setSelectedOptions((current) => {
      const next = new Map(current);
      next.set(id, quantity);
      return next;
    });
  };

  const summary = useMemo(() => {
    const serviceLines = services
      .filter((item) => selectedServices.has(item.id))
      .map((item) => ({ ...item, quantity: 1, total: item.price }));
    const optionLines = options
      .filter((item) => selectedOptions.has(item.id))
      .map((item) => {
        const quantity = selectedOptions.get(item.id) ?? 1;
        return { ...item, quantity, total: item.price * quantity };
      });
    const servicesTotal = serviceLines.reduce(
      (total, item) => total + item.total,
      0,
    );
    const optionsTotal = optionLines.reduce(
      (total, item) => total + item.total,
      0,
    );

    return {
      serviceLines,
      optionLines,
      servicesTotal,
      optionsTotal,
      total: servicesTotal + optionsTotal,
    };
  }, [options, selectedOptions, selectedServices, services]);

  const hasSelection =
    summary.serviceLines.length + summary.optionLines.length > 0;

  const reset = () => {
    setSelectedServices(new Set());
    setSelectedOptions(new Map());
  };

  return (
    <DashboardPage
      title="Calculateur"
      description="Choisis les prestations et ajuste la quantité des options."
    >
      <div className="flex min-w-0 flex-col gap-5 xl:grid xl:grid-cols-[minmax(0,1fr)_18rem] xl:items-start">
        <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
          <section className="min-w-0">
            <h2 className="mb-3 text-lg font-semibold">Prestations</h2>
            {services.length > 0 ? (
              <div className="space-y-1 rounded-2xl bg-white p-1">
                {services.map((item) => (
                  <SelectableItem
                    key={item.id}
                    item={item}
                    selected={selectedServices.has(item.id)}
                    onToggle={() => toggleService(item.id)}
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-2xl bg-white p-5 text-center text-sm text-[#74594d]">
                Aucune prestation active.
              </p>
            )}
          </section>

          <section className="min-w-0">
            <h2 className="mb-3 text-lg font-semibold">Options</h2>
            {options.length > 0 ? (
              <div className="space-y-1 rounded-2xl bg-white p-1">
                {options.map((item) => (
                  <OptionItem
                    key={item.id}
                    item={item}
                    selected={selectedOptions.has(item.id)}
                    quantity={selectedOptions.get(item.id) ?? 1}
                    onToggle={() => toggleOption(item.id)}
                    onQuantityChange={(quantity) =>
                      changeOptionQuantity(item.id, quantity)
                    }
                  />
                ))}
              </div>
            ) : (
              <p className="rounded-2xl bg-white p-5 text-center text-sm text-[#74594d]">
                Aucune option active.
              </p>
            )}
          </section>
        </div>

        <aside className="sticky bottom-2 z-10 w-full min-w-0 self-start rounded-2xl bg-[#604439] text-white shadow-lg xl:top-4 xl:bottom-auto">
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0">
              <h2 className="text-sm text-[#f4e6dc]">Total</h2>
              <output
                aria-live="polite"
                className="block text-2xl font-semibold tabular-nums wrap-anywhere"
              >
                {formatPrice(summary.total)}
              </output>
            </div>
            <Button
              type="button"
              variant="ghost"
              disabled={!hasSelection}
              onClick={reset}
              className="min-h-11 rounded-xl bg-white/10 hover:bg-white/20 hover:text-white"
            >
              <RotateCcw />
              Effacer
            </Button>
          </div>
          {hasSelection && (
            <details className="group border-t border-white/20">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
                Détail du tarif
                <ChevronDown className="size-4 group-open:rotate-180" />
              </summary>
              <div className="max-h-[40dvh] space-y-4 overflow-y-auto overscroll-contain rounded-b-2xl bg-white p-4 text-sm text-[#392c27]">
                {[
                  {
                    title: "Prestations",
                    lines: summary.serviceLines,
                    subtotal: summary.servicesTotal,
                  },
                  {
                    title: "Options",
                    lines: summary.optionLines,
                    subtotal: summary.optionsTotal,
                  },
                ].map(
                  ({ title, lines, subtotal }) =>
                    lines.length > 0 && (
                      <section key={title}>
                        <h3 className="mb-2 flex justify-between gap-2 font-semibold">
                          <span>{title}</span>
                          <span>{formatPrice(subtotal)}</span>
                        </h3>
                        <ul className="space-y-2 text-[#74594d]">
                          {lines.map((item) => (
                            <li
                              key={item.id}
                              className="flex justify-between gap-2"
                            >
                              <span className="min-w-0 wrap-anywhere">
                                {item.name}
                                {item.quantity > 1 && " × " + item.quantity}
                              </span>
                              <span className="shrink-0 tabular-nums">
                                {formatPrice(item.total)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ),
                )}
              </div>
            </details>
          )}
        </aside>
      </div>
    </DashboardPage>
  );
}
