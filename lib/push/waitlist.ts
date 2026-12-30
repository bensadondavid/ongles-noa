export function waitlistPush(id: string, date: string, minutes: number) {
  const day = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(date));
  return {
    title: "Nouvelle inscription en liste d’attente",
    body: `Une cliente souhaite un rendez-vous le ${day} · ${minutes / 60} h`,
    tag: `waitlist-${id}`,
    url: `/dashboard/messages?waitlist=${date}` as const,
  };
}
