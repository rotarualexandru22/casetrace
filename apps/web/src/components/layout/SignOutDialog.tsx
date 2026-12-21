"use client";

import { Button } from "@/components/ui/Button";
import { CloseIcon } from "@/components/ui/icons";
import { Modal } from "@/components/ui/Modal";

const TITLE_ID = "sign-out-title";

// Asks before ending the session; a click outside, Escape or Cancel keeps the user signed in.
export function SignOutDialog({
  busy,
  onConfirm,
  onClose,
}: {
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal labelledBy={TITLE_ID} onClose={onClose} className="m-auto w-[26rem] max-w-[95vw]">
      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id={TITLE_ID} className="text-xl font-extrabold tracking-[-0.01em]">
            Sign out?
          </h2>
          <Button
            size="icon"
            onClick={onClose}
            aria-label="Close"
            className="-mt-1 -mr-2 rounded-xl"
          >
            <CloseIcon />
          </Button>
        </div>
        <p className="text-ink-secondary">
          You will need to sign in again to keep working. Unsaved text on this page will be lost.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button autoFocus onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" busy={busy} onClick={onConfirm}>
            Sign out
          </Button>
        </div>
      </div>
    </Modal>
  );
}
