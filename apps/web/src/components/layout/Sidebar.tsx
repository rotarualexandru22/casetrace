"use client";

import type { UserRole } from "@casetrace/shared";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import {
  AlertsIcon,
  BrandMark,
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
      <p className="flex h-11 items-center justify-center gap-2 px-4 text-base font-extrabold tracking-[-0.01em] xl:justify-start">
        <BrandMark />
        <span className="sr-only xl:not-sr-only">CaseTrace</span>
      </p>
      {/* On wide screens the destinations sit as stations on one line. */}
      <nav aria-label="Main" className="relative mt-2 flex flex-col gap-1 px-2">
        <span
          aria-hidden="true"
          className="absolute top-4 bottom-4 left-[1.625rem] hidden w-0.5 rounded-full bg-on-nav-muted/25 xl:block"
        />
        {DESTINATIONS.filter((item) => item.roles.includes(role)).map((item) => {
          const current = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              aria-current={current ? "page" : undefined}
              className={`relative flex h-8 items-center justify-center gap-3 rounded-full px-2 transition-colors duration-150 xl:justify-start xl:pl-3 ${
                current
                  ? "bg-nav-active font-semibold text-on-nav"
                  : "text-on-nav-muted hover:bg-nav-active/60 hover:text-on-nav"
              }`}
            >
              <span className="xl:hidden">
                <item.icon />
              </span>
              <span
                aria-hidden="true"
                className={`hidden shrink-0 rounded-full xl:block ${
                  current
                    ? "size-3.5 border-[3px] border-on-nav bg-nav-station"
                    : "mx-[0.1875rem] size-2 border-2 border-on-nav-muted bg-nav"
                }`}
              />
              <span className="sr-only xl:not-sr-only">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
