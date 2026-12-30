import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { prisma } from "@/lib/data/prisma";
import { bookingMethods, entrySchema } from "@/lib/accounting/ledger";

export async function POST(req: NextRequest) {
  if (!(await requireAdmin(req)))
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  if (
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    (req.headers.has("origin") &&
      req.headers.get("origin") !== req.nextUrl.origin)
  )
    return NextResponse.json({ error: "Requête refusée" }, { status: 403 });

  const result = entrySchema.safeParse(await req.json().catch(() => null));
  if (!result.success)
    return NextResponse.json(
      { error: "Vérifie le montant, la date et le moyen de paiement." },
      { status: 400 },
    );
  const conflict = () =>
    NextResponse.json(
      { error: "Fiche modifiée ou indisponible. Recharge la page." },
      { status: 409 },
    );
  try {
    const { kind, id, version, ...fields } = result.data;
    if (kind === "appointment" && "paidOn" in fields && id) {
      const appointment = await prisma.appointment.findUnique({
        where: { id },
        select: { status: true, accounting: { select: { method: true } } },
      });
      if (
        !appointment ||
        !["CONFIRMED", "CANCELLED", "NO_SHOW"].includes(appointment.status)
      )
        return conflict();
      // Preserve a legacy payment when editing other details, but never assign it anew.
      if (
        fields.method &&
        fields.method !== appointment.accounting?.method &&
        !bookingMethods.some((method) => method === fields.method)
      ) {
        return NextResponse.json(
          { error: "Mode de paiement invalide." },
          { status: 400 },
        );
      }
      const data = {
        ...fields,
        paidOn: fields.paidOn ? new Date(fields.paidOn) : null,
      };
      // Never update Appointment itself, including its timestamps or customer snapshots.
      if (!version)
        await prisma.appointmentAccounting.create({
          data: { ...data, appointmentId: id },
        });
      else {
        const saved = await prisma.appointmentAccounting.updateMany({
          where: { appointmentId: id, version },
          data: { ...data, version: { increment: 1 } },
        });
        if (!saved.count) return conflict();
      }
    } else if (kind === "expense" && "spentOn" in fields) {
      const data = { ...fields, spentOn: new Date(fields.spentOn) };
      if (!id) await prisma.expense.create({ data });
      else {
        const saved = await prisma.expense.updateMany({
          where: { id, version },
          data: { ...data, version: { increment: 1 } },
        });
        if (!saved.count) return conflict();
      }
    } else return conflict();
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002")
      return conflict();
    return NextResponse.json(
      { error: "Enregistrement impossible." },
      { status: 500 },
    );
  }
}
