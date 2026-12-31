"use client";

import { Link, usePathname } from "@/i18n/navigation";
import type { LucideIcon } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";

export function NavLink({
  href,
  icon: Icon,
  children,
}: {
  href: string;
  icon: LucideIcon;
  children: string;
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
    </Link>
  );
}
