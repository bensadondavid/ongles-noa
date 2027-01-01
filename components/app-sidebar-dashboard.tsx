"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Calculator,
  CalendarDays,
  ChartColumn,
  Clock3,
  Images,
  List,
  Menu,
  MessageCircle,
  UsersRound,
  Wallet,
  X,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SignOutButton,
  useSidebar,
} from "@/components/ui/sidebar";
import { NavLinkDashboard } from "./ui/nav-link-dashboard";

const groups = [
  {
    name: "Planning et clientes",
    links: [
      ["/dashboard", "Calendrier", CalendarDays],
      ["/dashboard/waitlist", "Liste d’attente", Clock3],
      ["/dashboard/messages", "WhatsApp", MessageCircle],
      ["/dashboard/users", "Clientes", UsersRound],
    ],
  },
  {
    name: "Gestion",
    links: [
      ["/dashboard/revenue", "Compta", Wallet],
      ["/dashboard/activity", "Suivi & statistiques", ChartColumn],
      ["/dashboard/calculator", "Calculateur", Calculator],
    ],
  },
  {
    name: "Catalogue",
    links: [
      ["/dashboard/services", "Services", List],
      ["/dashboard/images", "Galerie", Images],
    ],
  },
] as const;

export function DashboardMenuTrigger({ unread }: { unread: number }) {
  const router = useRouter();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // Batch bursts and ask the server for the distinct count only when visible.
    let dirty = false;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      if (!dirty || document.hidden) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (document.hidden) return;
        dirty = false;
        router.refresh();
      }, 500);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.data !== "whatsapp-inbox-changed") return;
      dirty = true;
      schedule();
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      clearTimeout(timer);
      navigator.serviceWorker.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [router]);

  const { isMobile, open, openMobile, toggleSidebar } = useSidebar();
  const expanded = isMobile ? openMobile : open;
  const hint =
    unread === 1
      ? "1 conversation WhatsApp non lue"
      : `${unread} conversations WhatsApp non lues`;
  return (
    <button
      type="button"
      aria-label={
        expanded
          ? "Replier le menu"
          : unread
            ? `Ouvrir le menu, ${hint}`
            : "Ouvrir le menu"
      }
      aria-expanded={expanded}
      onClick={toggleSidebar}
      className="absolute top-2 left-2 z-20 grid size-11 place-items-center rounded-md bg-white text-[#49352d] hover:bg-stone-50 focus-visible:outline-2"
    >
      <Menu aria-hidden className="size-6" strokeWidth={1.6} />
      {!expanded && unread > 0 && (
        <span
          aria-hidden
          className="absolute -top-0.5 start-7 min-w-[18px] rounded-full bg-[#795849] px-1 font-sans text-[11px] leading-[18px] font-semibold tabular-nums text-white ring-1 ring-[#faf6f2]"
        >
          {unread}
        </span>
      )}
    </button>
  );
}

export function AppSidebarDashboard({
  unread,
  name,
}: {
  unread: number;
  name: string;
}) {
  const { setOpenMobile } = useSidebar();
  return (
    <Sidebar>
      <div className="flex min-h-0 flex-1 flex-col bg-[#faf6f2] px-3 font-sans text-[#49352d]">
        <div className="flex min-h-16 items-center justify-between gap-2 pl-3 pt-[env(safe-area-inset-top)]">
          <p className="truncate font-serif text-[22px]" title={name}>
            {name || "Tableau de bord"}
          </p>
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => setOpenMobile(false)}
            className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-[#eee4dc] md:hidden"
          >
            <X aria-hidden className="size-5" strokeWidth={1.5} />
          </button>
        </div>
        <SidebarContent className="overscroll-contain">
          <nav aria-label="Tableau de bord">
            {groups.map(({ name, links }) => (
              <ul
                key={name}
                aria-label={name}
                className="py-2 first:pt-0 [&+ul]:border-t [&+ul]:border-[#49352d]/10"
              >
                {links.map(([href, label, icon]) => (
                  <li key={href}>
                    <NavLinkDashboard
                      href={href}
                      icon={icon}
                      unread={href === "/dashboard/messages" ? unread : 0}
                    >
                      {label}
                    </NavLinkDashboard>
                  </li>
                ))}
              </ul>
            ))}
          </nav>
        </SidebarContent>
        <div className="border-t border-[#49352d]/10 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <SignOutButton
            label="Déconnexion"
            className="rounded-lg px-3 font-sans text-sm tracking-normal text-[#745e53]"
          />
        </div>
      </div>
    </Sidebar>
  );
}
