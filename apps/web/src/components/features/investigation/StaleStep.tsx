import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function StaleStep({ onReload, onKeep }: { onReload: () => void; onKeep: () => void }) {
  return (
    <Notice
      tone="caution"
      action={
        <div className="flex flex-wrap gap-2">
          <Button onClick={onReload}>Load the latest</Button>
          <Button onClick={onKeep}>Keep my text</Button>
        </div>
      }
    >
      This step changed elsewhere. Choose which text to keep before saving.
    </Notice>
  );
}
