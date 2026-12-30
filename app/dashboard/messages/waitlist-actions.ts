"use server";

import { whileWaitlistOpen } from "@/lib/booking/waitlist-switch";
import { verifAdmin } from "@/lib/auth/verif-admin";
import { prisma } from "@/lib/data/prisma";
import { waitlistDay } from "@/lib/booking/waitlist-day";
import { claimWaitlistNotice, waitlistClaim } from "@/lib/booking/waitlist";
import { clockLabel } from "@/lib/booking/waitlist-display";
import { SLOT_MIN } from "@/lib/booking/admin-schedule";
import {
  sendWaitlistTemplate,
  sendWhatsAppText,
  WhatsAppRejected,
  normalizeWhatsAppPhoneNumber,
} from "@/lib/whatsapp/cloud-api";
import { isWhatsAppReplyWindowOpen } from "@/lib/whatsapp/reply-window";
import { getWhatsAppConfig } from "@/lib/whatsapp/config";
import { DateTime } from "luxon";
import { TIME_ZONE } from "@/lib/booking/admin-schedule";
import { z } from "zod";
import { revalidatePath } from "next/cache";

export async function toggleWaitlistDate(date: string, enabled: boolean) {
  await verifAdmin();
  const today = DateTime.now().setZone(TIME_ZONE).toISODate()!;
  if (
    !z.iso.date().safeParse(date).success ||
    date < today ||
    typeof enabled !== "boolean"
  )
    throw new Error("Invalid date setting");
  // Serialize edits on the same row that protects signup and notification claims.
  const settings = await prisma.$transaction(async (tx) => {
    const [current] = await tx.$queryRaw<
      { pausedDates: string[] }[]
    >`SELECT "pausedDates" FROM "WaitlistSettings" WHERE id = 1 FOR UPDATE`;
    const pausedDates = current.pausedDates.filter(
      (day) => day >= today && day !== date,
    );
    if (!enabled) pausedDates.push(date);
    return tx.waitlistSettings.update({
      where: { id: 1 },
      data: { pausedDates },
    });
  });
  revalidatePath("/dashboard/waitlist");
  revalidatePath("/[locale]/reservation", "page");
  return settings;
}

export async function toggleWaitlist(enabled: boolean) {
  await verifAdmin();
  if (typeof enabled !== "boolean") throw new Error("Invalid switch value");
  await prisma.waitlistSettings.update({ where: { id: 1 }, data: { enabled } });
  revalidatePath("/dashboard/messages");
  revalidatePath("/dashboard/waitlist");
  revalidatePath("/[locale]/reservation", "page");
}

export async function removeRequest(id: string, version: string) {
  await verifAdmin();
  if (
    typeof id !== "string" ||
    typeof version !== "string" ||
    !Number.isFinite(Date.parse(version))
  )
    return "Demande invalide.";
  const result = await prisma.waitlistEntry.updateMany({
    where: { id, updatedAt: new Date(version), revokedAt: null },
    data: { revokedAt: new Date() },
  });
  revalidatePath("/dashboard/messages");
  revalidatePath("/dashboard/waitlist");
  return result.count
    ? "Demande retirée."
    : "La demande a changé. Actualise la liste.";
}

export async function prepareNotice(
  id: string,
  version: string,
  confirmedText?: string,
): Promise<{ message: string; preview?: string }> {
  await verifAdmin();
  if (typeof id !== "string" || typeof version !== "string")
    return { message: "Demande invalide." };
  const row = await prisma.waitlistEntry.findUnique({
    where: { id },
    include: { user: { select: { phone: true } } },
  });
  const conflict = {
    message: "La demande a changé ou a déjà été traitée. Actualise la liste.",
  };
  if (!row || row.updatedAt.toISOString() !== version || row.revokedAt)
    return conflict;
  try {
    if (
      row.consentVersion !== "wa-waitlist-v2" &&
      (!row.user.phone ||
        normalizeWhatsAppPhoneNumber(row.user.phone) !== row.phone)
    )
      return { message: "Numéro modifié. Un nouvel accord est nécessaire." };
    getWhatsAppConfig();
  } catch {
    return { message: "Vérifie le numéro et la configuration WhatsApp." };
  }
  const date = row.requestedDate.toISOString().slice(0, 10);
  const [last, day] = await Promise.all([
    prisma.whatsAppInboundMessage.findFirst({
      where: { fromPhone: row.phone },
      orderBy: { receivedAt: "desc" },
      select: { receivedAt: true },
    }),
    waitlistDay(date),
  ]);
  const now = new Date();
  const slots = day.slots.map((slot) => {
    const [h, m] = slot.time.split(":").map(Number);
    return {
      date,
      startMin: h * 60 + m,
      capacityMin: slot.capacity * SLOT_MIN,
    };
  });
  const opening = slots.find((s) => waitlistClaim(row, now, s)) ?? null;
  if (!waitlistClaim(row, now, opening))
    return {
      message:
        "Aucun créneau compatible ni rappel à 48 h à proposer actuellement.",
    };
  const needsTemplate =
    !last || !isWhatsAppReplyWindowOpen(last.receivedAt, now);
  const template = (
    opening
      ? process.env.WHATSAPP_WAITLIST_SLOT_TEMPLATE
      : process.env.WHATSAPP_WAITLIST_WARNING_TEMPLATE
  )?.trim();
  if (needsTemplate && (!template || !/^[a-z0-9_]+$/.test(template)))
    return {
      message:
        "Fenêtre de réponse WhatsApp fermée. Un modèle Meta approuvé est nécessaire.",
    };
  const dayLabel = date.split("-").reverse().join("/");
  const time = clockLabel(opening?.startMin ?? row.earliestMin);
  const text = opening
    ? {
        fr: `Bonjour, un créneau s’est libéré le ${dayLabel} à ${time} sur noa-bensadon.art. Tu peux le réserver sur le site tant qu’il est disponible.`,
        en: `An appointment is available at noa-bensadon.art on ${dayLabel} at ${time}. You can book it on our website while it is available.`,
        he: `התפנה תור ב־noa-bensadon.art בתאריך ${dayLabel} בשעה ${time}. אפשר להזמין באתר כל עוד התור פנוי.`,
      }[row.locale]
    : {
        fr: `Bonjour, à moins de 48 h du créneau souhaité le ${dayLabel}, un désistement est peu probable. Pense à réserver un autre rendez-vous sur noa-bensadon.art.`,
        en: `A cancellation for ${dayLabel} is unlikely with 48 hours or less to go. We recommend booking another appointment on noa-bensadon.art.`,
        he: `נותרו עד 48 שעות לפני התור המבוקש בתאריך ${dayLabel}. הסיכוי לביטול נמוך, מומלץ להזמין תור אחר באתר noa-bensadon.art.`,
      }[row.locale];
  const parameters = opening ? [dayLabel, time] : [dayLabel];
  const preview = needsTemplate
    ? `Modèle Meta · ${template} (${row.locale}) · ${parameters.join(" · ")}`
    : text;
  if (confirmedText !== preview)
    return { message: "Vérifie le message avant l’envoi.", preview };
  if (
    !(await prisma.$transaction((tx) =>
      whileWaitlistOpen(tx, date, () =>
        claimWaitlistNotice(tx.waitlistEntry, row, now, opening),
      ),
    ))
  )
    return conflict;
  try {
    const response = needsTemplate
      ? await sendWaitlistTemplate(row.phone, row.locale, template!, parameters)
      : await sendWhatsAppText({ phone: row.phone, text });
    await prisma.$transaction([
      prisma.whatsAppOutboundMessage.create({
        data: { messageId: response.id, toPhone: row.phone, text: preview },
      }),
      prisma.waitlistEntry.update({
        where: { id },
        data: opening
          ? {
              slotMessageId: response.id,
              notifiedAt: now,
              offeredMin: opening.startMin,
              slotFailedAt: null,
            }
          : {
              warningMessageId: response.id,
              warnedAt: now,
              warningFailedAt: null,
            },
      }),
    ]);
    return { message: "Message accepté par WhatsApp." };
  } catch (error) {
    if (error instanceof WhatsAppRejected) {
      await prisma.waitlistEntry.update({
        where: { id },
        data: opening
          ? { slotClaimedAt: null, slotFailedAt: now }
          : { warningClaimedAt: null, warningFailedAt: now },
      });
      return { message: "Envoi refusé par WhatsApp." };
    }
    return {
      message:
        "Envoi incertain. Vérifie la conversation avant toute autre action.",
    };
  } finally {
    revalidatePath("/dashboard/messages");
    revalidatePath("/dashboard/waitlist");
  }
}
