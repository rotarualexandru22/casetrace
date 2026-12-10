"use client";

import type { SessionUser } from "@casetrace/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SignOutIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/ToastProvider";
import { api } from "@/lib/api";
import { ROLE_LABELS } from "@/lib/roles";
import { ThemeToggle } from "./ThemeToggle";

export function Topbar({ user }: { user: SessionUser }) {
  const router = useRouter();
  const client = useQueryClient();
  const notify = useToast();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      await api.logout();
      router.replace("/login?signedOut=1");
      client.clear();
    } catch {
      notify("Sign out failed. Try again.", "error");
      setSigningOut(false);
    }
  }

  return (
    <header className="on-nav flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-nav-active bg-nav px-4 py-1 text-on-nav">
      <Badge tone="signal">Synthetic data</Badge>
      <div className="flex flex-wrap items-center gap-2">
        <span className="hidden font-semibold sm:inline">{user.name}</span>
        <Badge tone="nav">{ROLE_LABELS[user.role]}</Badge>
        <ThemeToggle variant="nav" />
        <Button variant="nav" onClick={signOut} busy={signingOut}>
          <SignOutIcon />
          <span className="sr-only md:not-sr-only">Sign out</span>
        </Button>
      </div>
    </header>
  );
}
