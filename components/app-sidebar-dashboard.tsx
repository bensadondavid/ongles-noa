'use client'

import {
  Calendar, CalendarClock,
  User,
  Image,
  Calculator,
  Sparkles,
  MessageCircle,
  TrendingUp,
} from "lucide-react";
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
  SignInButton
} from "@/components/ui/sidebar";
import { NavLinkDashboard } from "./ui/nav-link-dashboard";
import { authClient } from "@/lib/auth/auth-client";

export function AppSidebarDashboard({unread}:{unread:number}) {

  const {data: session } = authClient.useSession()
  const user = session?.user.name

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
                <NavLinkDashboard href="/dashboard" icon={Calendar}>
                Calendrier
                </NavLinkDashboard>
              </SidebarMenuItem>
               <SidebarMenuItem>
                <NavLinkDashboard href="/dashboard/waitlist" icon={CalendarClock}>Liste d’attente</NavLinkDashboard>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLinkDashboard href="/dashboard/revenue" icon={TrendingUp}>
                  Compta
                </NavLinkDashboard>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLinkDashboard href="/dashboard/calculator" icon={Calculator}>
                Calculateur
                </NavLinkDashboard>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLinkDashboard href="/dashboard/services" icon={Sparkles}>
                Services
                </NavLinkDashboard>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLinkDashboard href="/dashboard/messages" icon={MessageCircle}>
                  <span className="flex items-center gap-1.5">WhatsApp{unread>0&&<span aria-label={unread+" messages non lus"} className="rounded-full bg-[#6f574e] px-2 py-0.5 font-sans text-xs font-semibold text-white">{unread}</span>}</span>
                </NavLinkDashboard>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLinkDashboard href="/dashboard/users" icon={User}>
                Users
                </NavLinkDashboard>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLinkDashboard href="/dashboard/images" icon={Image}>
                Images
                </NavLinkDashboard>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-3">
        <SidebarSeparator className="mx-1 mb-2 bg-border/60" />
        {user ? <SignOutButton /> : <SignInButton /> }
      </SidebarFooter>
    </Sidebar>
  );
}
