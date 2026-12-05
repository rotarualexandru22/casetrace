"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

// Discarding takes a second, confirming step; focus follows the buttons as they swap.
export function DiscardControls({
  busy,
  discarding,
  onDiscard,
}: {
  busy: boolean;
  discarding: boolean;
  onDiscard: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);

  useEffect(() => {
    if (confirming) {
      asked.current = true;
      confirm.current?.focus();
    } else if (asked.current) trigger.current?.focus();
  }, [confirming]);

  if (!confirming) {
    return (
      <Button ref={trigger} variant="ghost" disabled={busy} onClick={() => setConfirming(true)}>
        Discard draft
      </Button>
    );
  }
  return (
    <>
      <Button ref={confirm} variant="danger" busy={discarding} onClick={onDiscard}>
        Confirm discard
      </Button>
      <Button disabled={busy} onClick={() => setConfirming(false)}>
        Keep draft
      </Button>
    </>
  );
}
