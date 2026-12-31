"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";

export function NavLinkDashboard({
  href,
  icon: Icon,
  children,
  unread,
}: {
  href: string;
  icon: LucideIcon;
  children: string;
  unread: number;
}) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  return (
    <Link
      href={href}
      aria-current={pathname === href ? "page" : undefined}
      onClick={() => setOpenMobile(false)}
      className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] text-[#604d44] transition-colors hover:bg-[#f3ebe5] focus-visible:outline-2 focus-visible:-outline-offset-2 aria-[current=page]:bg-[#eee2d9] aria-[current=page]:font-semibold aria-[current=page]:text-[#402d25]"
    >
      <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={1.6} />
      {children}
      {unread > 0 && (
        <span className="ml-auto min-w-5 rounded-full bg-[#795849] px-1.5 text-center text-xs leading-5 font-medium tabular-nums text-white">
          {unread}
          <span className="sr-only">
            {unread === 1 ? " conversation non lue" : " conversations non lues"}
          </span>
        </span>
      )}
    </Link>
  );
}
