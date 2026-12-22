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
import { SignOutDialog } from "./SignOutDialog";
import { ThemeToggle } from "./ThemeToggle";

export function Topbar({ user }: { user: SessionUser }) {
  const router = useRouter();
  const client = useQueryClient();
  const notify = useToast();
  const [signingOut, setSigningOut] = useState(false);
  const [confirming, setConfirming] = useState(false);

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
    <>
      <header className="on-nav flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-nav-active bg-nav px-4 py-1 text-on-nav">
        <Badge tone="signal">Synthetic data</Badge>
        {/* Three slots: who is signed in, the theme toggle between, sign out last. */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="hidden font-semibold sm:inline">{user.name}</span>
            <Badge tone="nav">{ROLE_LABELS[user.role]}</Badge>
          </div>
          <ThemeToggle variant="nav" />
          <Button variant="navOutline" onClick={() => setConfirming(true)} className="rounded-lg">
            <SignOutIcon />
            <span className="sr-only md:not-sr-only md:translate-y-px">Sign out</span>
          </Button>
        </div>
      </header>
      {/* Outside the header, so the dialog keeps the page's focus colour rather than the shell's. */}
      {confirming && (
        <SignOutDialog busy={signingOut} onConfirm={signOut} onClose={() => setConfirming(false)} />
      )}
    </>
  );
}
