export const money = new Intl.NumberFormat("fr-FR", {
  style: "currency", currency: "ILS", minimumFractionDigits: 0, maximumFractionDigits: 2,
});

type RevenueRow = {
  date: string;
  status: string;
  amount: number;
  missingPrices: number;
};

// The daily estimate includes upcoming bookings, like the monthly chart.
export function dailyRevenue(rows: RevenueRow[], date: string) {
  let total = 0;
  let missing = false;
  for (const row of rows) {
    if (row.date !== date || row.status !== "CONFIRMED") continue;
    total += row.amount;
    if (row.missingPrices > 0) missing = true;
  }
  return { total, missing };
}
