"use client";

import {
  CalendarDays,
  Clock3,
  House,
  Images,
  LogIn,
  MapPin,
  UserRound,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  Sidebar,
  SidebarContent,
  SignOutButton,
  useSidebar,
} from "@/components/ui/sidebar";
import { NavLink } from "@/components/ui/nav-link";
import { authClient } from "@/lib/auth/auth-client";

export function AppSidebar() {
  const { data: session, isPending } = authClient.useSession();
  const locale = useLocale();
  const rtl = locale === "he";
  const { setOpenMobile } = useSidebar();
  const t = useTranslations("sidebar");
  const waitlist = useTranslations("waitlist");
  const name = session?.user.name || "Noa Bensadon";

  return (
    <Sidebar
      side={rtl ? "right" : "left"}
      dir={rtl ? "rtl" : "ltr"}
      menuTitle={t("menu")}
    >
      <div className="flex min-h-0 flex-1 flex-col bg-[#faf6f2] px-3 font-sans text-[#49352d]">
        <div className="flex min-h-16 items-center justify-between gap-2 ps-3 pt-[env(safe-area-inset-top)]">
          <p
            className="truncate font-serif text-[22px]"
            title={name}
            dir="auto"
          >
            {name}
          </p>
          <button
            type="button"
            aria-label={t("close")}
            onClick={() => setOpenMobile(false)}
            className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-[#eee4dc] md:hidden"
          >
            <X aria-hidden className="size-5" strokeWidth={1.5} />
          </button>
        </div>
        <SidebarContent className="overscroll-contain">
          <nav aria-label={t("menu")} className="divide-y divide-[#49352d]/10">
            <ul className="pb-2">
              <li>
                <NavLink href="/" icon={House}>
                  {t("home")}
                </NavLink>
              </li>
              <li>
                <NavLink href="/appointments" icon={CalendarDays}>
                  {t("rdv")}
                </NavLink>
              </li>
              <li>
                <NavLink href="/waitlist" icon={Clock3}>
                  {waitlist("title")}
                </NavLink>
              </li>
              <li>
                <NavLink href="/profile" icon={UserRound}>
                  {t("infos")}
                </NavLink>
              </li>
            </ul>
            <ul className="py-2">
              <li>
                <NavLink href="/galerie" icon={Images}>
                  {t("galerie")}
                </NavLink>
              </li>
              <li>
                <NavLink href="/contact" icon={MapPin}>
                  {t("contact")}
                </NavLink>
              </li>
            </ul>
          </nav>
        </SidebarContent>
        <div className="min-h-14 border-t border-[#49352d]/10 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {session ? (
            <SignOutButton
              label={t("signOut")}
              redirectTo={`/${locale}/sign-in`}
              className="rounded-lg px-3 font-sans text-sm tracking-normal text-[#745e53]"
            />
          ) : (
            !isPending && (
              <NavLink href="/sign-in" icon={LogIn}>
                {t("signIn")}
              </NavLink>
            )
          )}
        </div>
      </div>
    </Sidebar>
  );
}
