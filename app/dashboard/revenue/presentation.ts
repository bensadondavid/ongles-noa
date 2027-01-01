// Keep the row label aligned with the forecast and outstanding totals.
export function paymentStatus(paid: boolean, past: boolean, recorded: boolean) {
  if (paid) return "Encaissé";
  if (!past) return "À venir";
  return recorded ? "En attente" : "À vérifier";
}

// Group appointments by local appointment date, independently of cash movements.
export function bookingDays<T extends { customerName: string; date: string }>(
  entries: T[],
  filter: string,
  limit: number,
) {
  const query = filter.trim().toLocaleLowerCase("fr");
  const matches = entries.filter((e) =>
    e.customerName.toLocaleLowerCase("fr").includes(query),
  );
  const groups = new Map<string, T[]>();
  for (const entry of matches.slice(0, limit)) {
    const group = groups.get(entry.date);
    if (group) group.push(entry);
    else groups.set(entry.date, [entry]);
  }
  return { groups: [...groups], count: matches.length };
}

// Receipt dates can differ from appointment dates. Keep cash totals independent of the booking search.
export function receiptDays<T extends { date: string; amountMinor: number }>(
  receipts: T[],
) {
  const days = new Map<
    string,
    { date: string; total: number; receipts: T[] }
  >();
  for (const receipt of receipts) {
    const day = days.get(receipt.date) ?? {
      date: receipt.date,
      total: 0,
      receipts: [] as T[],
    };
    day.total += receipt.amountMinor;
    day.receipts.push(receipt);
    days.set(receipt.date, day);
  }
  return [...days.values()];
}
