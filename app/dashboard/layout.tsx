import { verifAdmin } from "@/lib/auth/verif-admin";
import { prisma } from "@/lib/data/prisma";
import type { Metadata } from "next";
import "../globals.css";
import { Nixie_One } from "next/font/google";
import { Toaster } from "sonner";
import {
  AppSidebarDashboard,
  DashboardMenuTrigger,
} from "@/components/app-sidebar-dashboard";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";

export const metadata: Metadata = {
  manifest: "/manifest.webmanifest",
  title: "Tableau de bord",
  description: "Gestion des disponibilités",
};

const nixieOne = Nixie_One({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-nixie-one",
  display: "swap",
});

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user } = await verifAdmin();
  // Match the inbox grouping without sending phone numbers to the browser.
  const [{ unread }] = await prisma.$queryRaw<{ unread: number }[]>`
    SELECT COUNT(DISTINCT "fromPhone")::int AS unread
    FROM "WhatsAppInboundMessage" WHERE "readAt" IS NULL
  `;
  return (
    <html lang="fr" className={`${nixieOne.variable} h-full antialiased`}>
      <body className="min-h-full bg-background font-primary text-white">
        <SidebarProvider className="min-h-0 h-screen">
          <AppSidebarDashboard name={user.name} unread={unread} />
          <SidebarInset className="min-w-0">
            <DashboardMenuTrigger unread={unread} />
            {children}
          </SidebarInset>
        </SidebarProvider>
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
