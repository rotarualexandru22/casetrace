import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";

export function StaleStep({ onReload }: { onReload: () => void }) {
  return (
    <Notice tone="caution" action={<Button onClick={onReload}>Load the latest</Button>}>
      This step changed elsewhere. Loading it replaces the text below.
    </Notice>
  );
}
