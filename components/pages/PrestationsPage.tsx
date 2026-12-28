"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import BookingStep, { BookingChoice } from "./BookingStep";
import { useBookingStore } from "@/store/booking-store";
import { getPrestationTranslationKey } from "@/lib/services/catalog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Prestation = {
  id: string;
  name: string;
  price: number;
};

type PrestationsPageProps = {
  prestations: Prestation[];
};

export default function PrestationsPage({ prestations }: PrestationsPageProps) {
  const t = useTranslations("prestations");
  const togglePrestation = useBookingStore((state) => state.togglePrestation);
  const selectedPrestations = useBookingStore((state) => state.prestations);
  const [deposeGelDialogOpen, setDeposeGelDialogOpen] = useState(false);

  const deposeGel = prestations.find(
    (prestation) => prestation.name === "Dépose",
  );

  const getLocalizedName = (prestation: Prestation) => {
    const translationKey = getPrestationTranslationKey(prestation.name);

    return translationKey ? t(translationKey) : prestation.name;
  };

  const handleTogglePrestation = (prestation: Prestation) => {
    const localizedPrestation = {
      name: getLocalizedName(prestation),
      price: prestation.price,
    };
    const isSelected = selectedPrestations.some(
      (selected) => selected.name === localizedPrestation.name,
    );

    if (prestation.id === deposeGel?.id && !isSelected) {
      setDeposeGelDialogOpen(true);
      return;
    }

    togglePrestation(localizedPrestation);
  };

  const verifyLengthPresta = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (selectedPrestations.length > 0) return;

    event.preventDefault();
    toast.error(t("select"), {
      style: {
        background: "#fff",
        color: "#000",
        border: "2px solid #C9A96E",
      },
    });
  };

  return (
    <BookingStep title={t("title")} step={1} onNext={verifyLengthPresta}>
      <div className="space-y-1 rounded-3xl border border-white/50 bg-[#faf6f2] p-2 shadow-[0_18px_45px_rgba(90,65,55,0.12)]">
        {prestations.length === 0 ? (
          <p className="rounded-2xl bg-white/70 px-4 py-5 text-center text-sm text-text">
            {t("empty")}
          </p>
        ) : (
          prestations.map((prestation) => {
            const localizedName = getLocalizedName(prestation);
            const isSelected = selectedPrestations.some(
              (selected) => selected.name === localizedName,
            );

            return (
              <BookingChoice
                name={localizedName}
                price={prestation.price}
                selected={isSelected}
                onClick={() => handleTogglePrestation(prestation)}
                key={prestation.id}
              />
            );
          })
        )}
      </div>
      <p className="mt-3 px-2 text-center text-xs leading-relaxed">
        {t("depose")}
      </p>
      <AlertDialog
        open={deposeGelDialogOpen}
        onOpenChange={setDeposeGelDialogOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("depose_confirm_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("depose_confirm_description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("depose_confirm_cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                deposeGel &&
                togglePrestation({
                  name: getLocalizedName(deposeGel),
                  price: deposeGel.price,
                })
              }
            >
              {t("depose_confirm_ok")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </BookingStep>
  );
}
