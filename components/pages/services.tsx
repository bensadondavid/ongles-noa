"use client";

import { useState, type FormEvent } from "react";
import { DashboardPage } from "./DashboardPage";
import { Edit3 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

type ServiceItem = {
  id: string;
  name: string;
  price: number;
  isActive: boolean;
};

type ItemKind = "service" | "option";
type EditableItem = ServiceItem & { kind: ItemKind };

type ServicesProps = {
  services: ServiceItem[];
  options: ServiceItem[];
};

type ServiceListProps = {
  title: string;
  description: string;
  items: ServiceItem[];
  kind: ItemKind;
  onEdit: (item: EditableItem) => void;
};

function ServiceList({
  title,
  description,
  items,
  kind,
  onEdit,
}: ServiceListProps) {
  return (
    <section className="min-w-0">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        <span className="text-xs font-medium text-[#74594d]">
          {description}
        </span>
      </header>
      {!items.length ? (
        <p className="rounded-2xl bg-white p-5 text-sm">Aucun élément.</p>
      ) : (
        <ul className="divide-y divide-[#eee6e0] rounded-2xl bg-white px-3 sm:px-5">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onEdit({ ...item, kind })}
                className="group flex w-full items-center gap-3 py-4 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold wrap-anywhere">
                    {item.name}
                  </span>
                  <span
                    className={`mt-1 flex items-center gap-1.5 text-xs ${item.isActive ? "text-emerald-800" : "text-stone-600"}`}
                  >
                    <span className="size-1.5 rounded-full bg-current" />
                    {item.isActive ? "Visible" : "Masqué"}
                  </span>
                </span>
                <span className="text-sm font-semibold tabular-nums">
                  {item.price} ₪
                </span>
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f8f3ef] text-[#604439] group-hover:bg-[#ede1d7]">
                  <span className="sr-only">Modifier {item.name}</span>
                  <Edit3 size={16} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function Services({ services, options }: ServicesProps) {
  const [serviceItems, setServiceItems] = useState(services);
  const [optionItems, setOptionItems] = useState(options);
  const [selectedItem, setSelectedItem] = useState<EditableItem | null>(null);
  const [price, setPrice] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const openEditor = (item: EditableItem) => {
    setSelectedItem(item);
    setPrice(String(item.price));
    setIsActive(item.isActive);
  };

  const closeEditor = () => {
    if (saving) return;
    setSelectedItem(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedItem) return;

    const numericPrice = Number(price);
    if (!Number.isInteger(numericPrice) || numericPrice < 0) {
      toast.error("Le prix doit être un nombre entier positif ou nul");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        `/api/dashboard/services/${selectedItem.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: selectedItem.kind,
            price: numericPrice,
            isActive,
          }),
        },
      );
      const data = (await response.json()) as {
        item?: ServiceItem;
        error?: string;
      };

      if (!response.ok || !data.item) {
        toast.error(data.error ?? "Impossible d’enregistrer les modifications");
        return;
      }

      const savedItem = data.item;
      const updateItem = (items: ServiceItem[]) =>
        items.map((item) => (item.id === savedItem.id ? savedItem : item));

      if (selectedItem.kind === "service") {
        setServiceItems(updateItem);
      } else {
        setOptionItems(updateItem);
      }

      setSelectedItem(null);
      toast.success("Modifications enregistrées");
    } catch {
      toast.error("Impossible d’enregistrer les modifications");
    } finally {
      setSaving(false);
    }
  };

  const activeServiceCount = serviceItems.filter(
    (item) => item.isActive,
  ).length;
  const activeOptionCount = optionItems.filter((item) => item.isActive).length;

  return (
    <DashboardPage
      title="Services"
      description="Sélectionne une ligne pour modifier le prix ou la visibilité sur le site."
    >
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 md:gap-5">
        <ServiceList
          title="Prestations"
          description={`${activeServiceCount} active${activeServiceCount > 1 ? "s" : ""} sur ${serviceItems.length}`}
          items={serviceItems}
          kind="service"
          onEdit={openEditor}
        />
        <ServiceList
          title="Options"
          description={`${activeOptionCount} active${activeOptionCount > 1 ? "s" : ""} sur ${optionItems.length}`}
          items={optionItems}
          kind="option"
          onEdit={openEditor}
        />
      </div>

      <Dialog
        open={selectedItem !== null}
        onOpenChange={(open) => {
          if (!open) closeEditor();
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl bg-[#faf7f4] p-5 font-sans text-[#392c27] sm:p-6">
          <form onSubmit={handleSubmit} className="grid min-w-0 gap-5">
            <DialogHeader>
              <DialogTitle>
                Modifier{" "}
                {selectedItem?.kind === "service"
                  ? "la prestation"
                  : "l’option"}
              </DialogTitle>
              <DialogDescription className="wrap-anywhere text-[#74594d]">
                {selectedItem?.name}
              </DialogDescription>
            </DialogHeader>

            <div className="grid min-w-0 gap-4">
              <div className="grid min-w-0 gap-2">
                <Label htmlFor="service-price">Prix en shekels</Label>
                <Input
                  id="service-price"
                  className="min-h-12 min-w-0 rounded-xl border-[#dfd4cc] bg-white"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  autoFocus
                  required
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl bg-white px-3 py-3">
                <div className="min-w-0">
                  <Label htmlFor="service-active">Visible sur le site</Label>
                  <p className="mt-1 text-xs text-[#74594d]">
                    Les éléments inactifs ne sont pas proposés aux clientes.
                  </p>
                </div>
                <Switch
                  id="service-active"
                  className="data-[state=checked]:bg-[#604439] data-[state=unchecked]:bg-stone-300 [&_span]:bg-white"
                  checked={isActive}
                  onCheckedChange={setIsActive}
                  disabled={saving}
                  aria-label="Rendre cet élément visible sur le site"
                />
              </div>
            </div>

            <DialogFooter>
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 w-full rounded-xl border-[#dfd4cc] bg-white sm:w-auto"
                  disabled={saving}
                >
                  Annuler
                </Button>
              </DialogClose>
              <Button
                type="submit"
                className="min-h-11 w-full rounded-xl bg-[#604439] text-white hover:bg-[#49352d] sm:w-auto"
                disabled={saving}
              >
                {saving ? "Enregistrement…" : "Enregistrer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardPage>
  );
}
