"use client";

import { Calendar, CalendarClock, Images, User, MapPin } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarSeparator,
  SignOutButton,
  SignInButton,
} from "@/components/ui/sidebar";
import { NavLink } from "@/components/ui/nav-link";
import { authClient } from "@/lib/auth/auth-client";
import { useTranslations } from "next-intl";

export function AppSidebar() {
  const { data: session } = authClient.useSession();
  const user = session?.user.name;
  const t = useTranslations("sidebar");
  const waitlist = useTranslations("waitlist");

  return (
    <Sidebar>
      <SidebarHeader className="px-5 pt-6 pb-2">
        <p className="font-third text-xl leading-none text-white">{user}</p>
      </SidebarHeader>

      <SidebarSeparator className="bg-border/60 m-0" />

      <SidebarContent className="px-3 py-4">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1.5">
              <SidebarMenuItem>
                <NavLink href="/" icon={User}>
                  {t("home")}
                </NavLink>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLink href="/profile" icon={User}>
                  {t("infos")}
                </NavLink>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLink href="/appointments" icon={Calendar}>
                  {t("rdv")}
                </NavLink>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLink href="/waitlist" icon={CalendarClock}>{waitlist("title")}</NavLink>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLink href="/galerie" icon={Images}>
                  {t("galerie")}
                </NavLink>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLink href="/contact" icon={MapPin}>
                  {t("contact")}
                </NavLink>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-3">
        <SidebarSeparator className="mx-1 mb-2 bg-border/60" />
        {user ? <SignOutButton /> : <SignInButton />}
      </SidebarFooter>
    </Sidebar>
  );
}
