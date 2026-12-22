import type { ReactNode } from "react";

// A 16px line icon set drawn with one stroke weight.
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

// The product mark: a line passing through an interchange station.
export const BrandMark = ({ className = "" }: { className?: string }) => (
  <svg
    viewBox="0 0 20 20"
    width="20"
    height="20"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path
      d="M1 15h4l4-4h2l4-4h4"
      fill="none"
      stroke="var(--nav-station)"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="10" cy="11" r="3.6" fill="var(--nav)" stroke="var(--on-nav)" strokeWidth="2" />
  </svg>
);

export const CloseIcon = () => (
  <Icon>
    <path d="M4 4l8 8M12 4l-8 8" />
  </Icon>
);

export const TrashIcon = () => (
  <Icon>
    <path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.7 8.5h6.6l.7-8.5M6.75 7v3.75M9.25 7v3.75" />
  </Icon>
);

export const CheckIcon = () => (
  <Icon>
    <path d="M3.5 8.5l3 3 6-7" />
  </Icon>
);

export const CalendarIcon = () => (
  <Icon>
    <rect x="2.5" y="3.5" width="11" height="10" rx="1.5" />
    <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" />
  </Icon>
);

export const EyeIcon = () => (
  <Icon>
    <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" />
    <circle cx="8" cy="8" r="2" />
  </Icon>
);

// The eye shut: a closed lid with lashes.
export const EyeClosedIcon = () => (
  <Icon>
    <path d="M1.5 6.5S4 10 8 10s6.5-3.5 6.5-3.5M4 9l-1.2 1.8M8 10v2.2M12 9l1.2 1.8" />
  </Icon>
);

export const AlertsIcon = () => (
  <Icon>
    <path d="M3 4h10M3 8h10M3 12h6" />
  </Icon>
);

export const CasesIcon = () => (
  <Icon>
    <path d="M2.5 5h11v8h-11zM6 5V3h4v2" />
  </Icon>
);

export const SarsIcon = () => (
  <Icon>
    <path d="M4 2.5h6l2.5 2.5v8.5H4zM6.5 7h4M6.5 9.5h4" />
  </Icon>
);

export const WorkIcon = () => (
  <Icon>
    <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h7" />
  </Icon>
);

export const ReviewIcon = () => (
  <Icon>
    <path d="M3 8.5l3.5 3.5L13 4.5" />
  </Icon>
);

export const RulesIcon = () => (
  <Icon>
    <path d="M3 4h10M3 8h10M3 12h10M6 2.5v3M10 6.5v3M5 10.5v3" />
  </Icon>
);

export const DashboardIcon = () => (
  <Icon>
    <path d="M2.5 13.5h11M4.5 11V8M8 11V3.5M11.5 11V6" />
  </Icon>
);

export const SunIcon = () => (
  <Icon>
    <circle cx="8" cy="8" r="3" />
    <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M12.6 3.4l-1 1M4.4 11.6l-1 1" />
  </Icon>
);

export const MoonIcon = () => (
  <Icon>
    <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" />
  </Icon>
);

export const SignOutIcon = () => (
  <Icon>
    <path d="M6 3H3v10h3M10 5l3 3-3 3M13 8H6" />
  </Icon>
);

export const ChevronLeftIcon = () => (
  <Icon>
    <path d="M10 3L5 8l5 5" />
  </Icon>
);

export const ChevronRightIcon = () => (
  <Icon>
    <path d="M6 3l5 5-5 5" />
  </Icon>
);

export const SortIcon = () => (
  <Icon>
    <path d="M4 6l4 5 4-5" />
  </Icon>
);

export const NoticeIcon = () => (
  <Icon>
    <path d="M8 2.5l6 11H2zM8 7v3M8 12v.01" />
  </Icon>
);
