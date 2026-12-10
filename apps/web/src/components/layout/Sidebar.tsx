"use client";

import type { UserRole } from "@casetrace/shared";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import {
  AlertsIcon,
  CasesIcon,
  DashboardIcon,
  ReviewIcon,
  RulesIcon,
  SarsIcon,
  WorkIcon,
} from "@/components/ui/icons";

interface Destination {
  href: string;
  label: string;
  roles: readonly UserRole[];
  icon: ComponentType;
}

// Only built destinations are listed; each names the roles that may see it.
const DESTINATIONS: Destination[] = [
  { href: "/my-work", label: "My work", roles: ["analyst"], icon: WorkIcon },
  { href: "/qa", label: "QA review", roles: ["qa"], icon: ReviewIcon },
  { href: "/alerts", label: "Alerts", roles: ["analyst", "qa", "admin"], icon: AlertsIcon },
  { href: "/sars", label: "SARs", roles: ["analyst", "qa", "admin"], icon: SarsIcon },
  { href: "/cases", label: "Cases", roles: ["analyst", "qa", "admin"], icon: CasesIcon },
  {
    href: "/dashboard",
    label: "Dashboard",
    roles: ["analyst", "qa", "admin"],
    icon: DashboardIcon,
  },
  { href: "/rules", label: "Rules", roles: ["admin"], icon: RulesIcon },
];

export function Sidebar({ role }: { role: UserRole }) {
  const pathname = usePathname();

  return (
    <aside className="on-nav flex w-14 shrink-0 flex-col bg-nav text-on-nav xl:w-52">
      <p className="flex h-12 items-center px-4 font-serif text-xl font-semibold">
        <span className="xl:hidden" aria-hidden="true">
          CT
        </span>
        <span className="sr-only xl:not-sr-only">CaseTrace</span>
      </p>
      <nav aria-label="Main" className="flex flex-col gap-0.5 p-2">
        {DESTINATIONS.filter((item) => item.roles.includes(role)).map((item) => {
          const current = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              aria-current={current ? "page" : undefined}
              className={`flex h-8 items-center justify-center gap-2 rounded-xs px-2 xl:justify-start ${
                current
                  ? "bg-nav-active font-semibold"
                  : "text-on-nav-muted hover:bg-nav-active hover:text-on-nav"
              }`}
            >
              <item.icon />
              <span className="sr-only xl:not-sr-only">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
