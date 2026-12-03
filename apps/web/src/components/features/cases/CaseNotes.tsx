import type { CaseDetail } from "@casetrace/shared";
import { caseApi } from "@/lib/case-api";
import { formatDateTime } from "@/lib/format";
import { CaseSection } from "./CaseSection";
import { TextForm } from "./TextForm";
import type { SaveCase } from "./use-case-change";

// The investigation log, oldest first; saved notes cannot be edited.
export function CaseNotes({
  item,
  canWrite,
  save,
}: {
  item: CaseDetail;
  canWrite: boolean;
  save: SaveCase;
}) {
  return (
    <CaseSection title={`Notes (${item.notes.length})`}>
      {item.notes.length === 0 && <p className="text-ink-secondary">No notes yet.</p>}
      <ol className="flex flex-col">
        {item.notes.map((note) => (
          <li key={note.id} className="border-b border-rule-hair py-2">
            <p className="text-xs text-ink-secondary">
              {note.authorName} · {formatDateTime(note.createdAt)} UTC
            </p>
            <p className="max-w-[75ch] break-words whitespace-pre-wrap">{note.body}</p>
          </li>
        ))}
      </ol>
      {canWrite && (
        <TextForm
          label="New note"
          submitLabel="Add note"
          busy={save.isPending}
          onSubmit={(body, _choice, reset) =>
            save.mutate({
              run: () => caseApi.addNote(item.id, body),
              message: "Note added.",
              done: reset,
            })
          }
        />
      )}
    </CaseSection>
  );
}
