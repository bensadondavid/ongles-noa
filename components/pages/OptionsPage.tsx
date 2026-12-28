"use client";

import { useTranslations } from "next-intl";

import BookingStep, { BookingChoice } from "./BookingStep";
import { useBookingStore } from "@/store/booking-store";
import { getOptionTranslationKey } from "@/lib/services/catalog";

type Option = {
  id: string;
  name: string;
  price: number;
};

type OptionsPageProps = {
  options: Option[];
};

export default function OptionsPage({ options }: OptionsPageProps) {
  const booking = useTranslations("booking");
  const t = useTranslations("options");
  const selectedOptions = useBookingStore((state) => state.options);
  const toggleOption = useBookingStore((state) => state.toggleOption);

  const getLocalizedName = (option: Option) => {
    const translationKey = getOptionTranslationKey(option.name);

    return translationKey ? t(translationKey) : option.name;
  };

  return (
    <BookingStep title={t("title")} step={2}>
      <p className="mb-3 text-center text-sm">{booking("optional")}</p>
      <div className="space-y-1 rounded-3xl border border-white/50 bg-[#faf6f2] p-2 shadow-[0_18px_45px_rgba(90,65,55,0.12)]">
        {options.length === 0 ? (
          <p className="rounded-2xl bg-white/70 px-4 py-5 text-center text-sm text-text">
            {t("empty")}
          </p>
        ) : (
          options.map((option) => {
            const localizedName = getLocalizedName(option);
            const isSelected = selectedOptions.some(
              (selected) => selected.name === localizedName,
            );

            return (
              <BookingChoice
                name={localizedName}
                price={option.price}
                selected={isSelected}
                onClick={() =>
                  toggleOption({ name: localizedName, price: option.price })
                }
                key={option.id}
              />
            );
          })
        )}
      </div>
    </BookingStep>
  );
}
