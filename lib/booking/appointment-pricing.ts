import { OPTION_CATALOG, PRESTATION_CATALOG } from "@/lib/services/catalog";
import fr from "@/messages/fr.json";
import he from "@/messages/he.json";
import en from "@/messages/en.json";

type PricedItem = { name: string; price: number };
type CatalogItem = PricedItem & { isActive?: boolean };

const messages = { fr, he, en };

function localizedNames(kind: "prestations" | "options") {
  const catalog = kind === "prestations" ? PRESTATION_CATALOG : OPTION_CATALOG;
  return new Map(
    catalog.flatMap((item) =>
      Object.values(messages).map((locale) => [
        (locale[kind] as Record<string, string>)[item.translationKey],
        item.name,
      ] as const),
    ),
  );
}

const prestationNames = localizedNames("prestations");
const optionNames = localizedNames("options");

export function priceAppointmentItems(
  value: unknown,
  catalog: CatalogItem[],
  kind: "prestations" | "options",
) {
  const translatedNames = kind === "prestations" ? prestationNames : optionNames;
  const prices = new Map(catalog.map((item) => [item.name, item.price]));
  if (!Array.isArray(value)) return { items: [] as PricedItem[], missing: 0, currentPrices: 0 };

  const items: PricedItem[] = [];
  let missing = 0;
  let currentPrices = 0;

  for (const item of value) {
    if (!item || typeof item !== "object" || typeof item.name !== "string") {
      missing++;
      continue;
    }
    const canonicalName = translatedNames.get(item.name) ?? item.name;
    const savedPrice = typeof item.price === "number" && Number.isFinite(item.price) && item.price >= 0
      ? item.price
      : null;
    const price = savedPrice ?? prices.get(canonicalName);
    if (price === undefined) {
      missing++;
      continue;
    }
    if (savedPrice === null) currentPrices++;
    items.push({ name: item.name, price });
  }

  return { items, missing, currentPrices };
}

export function snapshotAppointmentItems(
  items: { name: string }[],
  catalog: CatalogItem[],
  kind: "prestations" | "options",
) {
  const translatedNames = kind === "prestations" ? prestationNames : optionNames;
  const prices = new Map(catalog.map((item) => [item.name, item.price]));
  return items.map(({ name }) => {
    const price = prices.get(translatedNames.get(name) ?? name);
    return price === undefined ? { name } : { name, price };
  });
}
