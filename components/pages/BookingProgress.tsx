"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";

export const bookingRoutes = [
  "/prestations",
  "/options",
  "/reservation",
  "/confirmation",
] as const;

// Keep the marker mounted across steps so it follows forward and back navigation.
export function BookingProgress() {
  const pathname = usePathname();
  const t = useTranslations("booking");
  const current = bookingRoutes.findIndex((path) => path === pathname);
  if (current < 0) return null;

  return (
    <div className="mx-auto w-full max-w-md shrink-0 px-3 pt-14 sm:px-6">
      <ol className="grid grid-cols-4 text-center font-sans text-[clamp(0.6875rem,3.2vw,0.8125rem)] leading-5 text-[#554138]">
        {bookingRoutes.map((route, index) => (
          <li
            key={route}
            aria-current={index === current ? "step" : undefined}
            className="motion-safe:transition-colors aria-[current=step]:font-semibold aria-[current=step]:text-[#33211b]"
          >
            {t(`step${index + 1}`)}
          </li>
        ))}
      </ol>
      <div aria-hidden className="mt-2 h-0.5 rounded-full bg-white/45">
        <div
          className="h-full w-1/4 origin-left rounded-full bg-[#61483e] motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out rtl:origin-right"
          style={{ transform: `scaleX(${current + 1})` }}
        />
      </div>
    </div>
  );
}
