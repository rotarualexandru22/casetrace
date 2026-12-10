import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

const SHORTCUTS: [string, string, boolean][] = [
  ["↑ ↓", "Move between rows", false],
  ["Enter", "Open the evidence", false],
  ["Esc", "Close the evidence and return to the row", false],
  ["j k", "Move between rows", true],
  ["a", "Assign the row to me", true],
  ["x", "Start closing as false positive", true],
  ["?", "Show this help", true],
];

export function ShortcutHelp({
  singleKeys,
  onSingleKeysChange,
  onClose,
}: {
  singleKeys: boolean;
  onSingleKeysChange: (enabled: boolean) => void;
  onClose: () => void;
}) {
  return (
    <Modal labelledBy="shortcut-title" onClose={onClose} className="m-auto w-96 max-w-[95vw]">
      <div className="flex flex-col gap-3 p-4">
        <h2 id="shortcut-title" className="text-xl font-bold">
          Keyboard shortcuts
        </h2>
        <p className="text-ink-secondary">They work while a queue row has focus.</p>
        <dl className="flex flex-col">
          {SHORTCUTS.map(([keys, action, single]) => (
            <div
              key={keys}
              className={`flex items-center justify-between gap-4 border-b border-rule-hair py-1.5 ${
                single && !singleKeys ? "text-ink-secondary line-through" : ""
              }`}
            >
              {/* Each key drawn as its own keycap. */}
              <dt className="flex gap-1">
                {keys.split(" ").map((key) => (
                  <kbd
                    key={key}
                    className="inline-grid h-5 min-w-5 place-items-center rounded-sm border border-rule-control/60 bg-band px-1.5 font-mono text-xs font-medium"
                  >
                    {key}
                  </kbd>
                ))}
              </dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
        <label className="flex min-h-6 items-center gap-2">
          <input
            type="checkbox"
            checked={singleKeys}
            onChange={(event) => onSingleKeysChange(event.target.checked)}
          />
          Single-key shortcuts
        </label>
        <Button variant="primary" onClick={onClose} className="self-end">
          Done
        </Button>
      </div>
    </Modal>
  );
}
