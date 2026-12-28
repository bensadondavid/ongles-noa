"use client";

import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useBookingStore } from "@/store/booking-store";

export function BookingChoice({
  name,
  price,
  selected,
  onClick,
}: {
  name: string;
  price: number;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className="group flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl border border-transparent px-3 py-3 text-start text-sm transition-colors hover:bg-white aria-pressed:border-[#806b61] aria-pressed:bg-[#eadbd0] sm:px-4 sm:text-base"
    >
      <span className="grid size-5 shrink-0 place-items-center rounded-full border border-[#99857a] group-aria-pressed:border-[#49352d] group-aria-pressed:bg-[#49352d]">
        {selected && (
          <Check aria-hidden className="size-3.5 text-white" strokeWidth={3} />
        )}
      </span>
      <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
      <bdi dir="ltr" className="tabular-nums">
        {price} ₪
      </bdi>
    </button>
  );
}

const routes = [
  "/prestations",
  "/options",
  "/reservation",
  "/confirmation",
] as const;

type StepProps = {
  title: string;
  children: React.ReactNode;
} & (
  | {
      step: 1 | 2 | 3;
      onNext?: React.MouseEventHandler<HTMLAnchorElement>;
    }
  | { step: 4; onSubmit: () => void; disabled: boolean }
);

export default function BookingStep(props: StepProps) {
  const t = useTranslations("booking");
  const { step, title, children } = props;
  const previous = routes[step - 2];
  // Per-nail options count once because the booking does not collect quantities.
  const total = useBookingStore(({ prestations, options }) =>
    [...prestations, ...options].reduce((sum, item) => sum + item.price, 0),
  );
  const primary =
    "flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#49352d] px-3 text-white transition-colors hover:bg-[#61483e] disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="mx-auto w-full min-w-0 max-w-xl px-3 pt-12 pb-8 font-bold text-[#49352d] sm:px-6">
      <header className="mb-5 text-center">
        <p className="text-xs uppercase tracking-[0.15em]">
          {t("step", { step })}
        </p>
        <h1 className="mt-2 font-third text-[clamp(2rem,10vw,3.5rem)] leading-tight font-normal text-white text-shadow-[0_3px_8px_rgba(60,35,25,0.35)] first-letter:uppercase">
          {title}
        </h1>
        <div aria-hidden className="mx-auto mt-3 flex max-w-44 gap-1.5">
          {[1, 2, 3, 4].map((n) => (
            <span
              key={n}
              className={`h-1 flex-1 rounded-full ${n <= step ? "bg-[#60483d]" : "bg-white/50"}`}
            />
          ))}
        </div>
      </header>
      {children}
      <div
        className="mt-4 flex items-center justify-between gap-2 px-2 text-sm"
        aria-live="polite"
        aria-atomic="true"
      >
        {t("estimate")}{" "}
        <bdi dir="ltr" className="text-lg tabular-nums">
          {total} ₪
        </bdi>
      </div>
      <div className="mt-3 flex gap-2 text-sm sm:text-base">
        {previous && (
          <Link
            href={previous}
            className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white/75 px-2 hover:bg-white"
          >
            <ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />
            {t("back")}
          </Link>
        )}
        {props.step === 4 ? (
          <button
            type="button"
            onClick={props.onSubmit}
            disabled={props.disabled}
            className={primary}
          >
            {t("confirm")}
          </button>
        ) : (
          <Link
            href={routes[props.step]}
            onClick={props.onNext}
            className={primary}
          >
            {t("next")}
            <ArrowRight aria-hidden className="size-4 rtl:rotate-180" />
          </Link>
        )}
      </div>
    </div>
  );
}
