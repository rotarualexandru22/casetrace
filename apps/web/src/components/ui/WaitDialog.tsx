import { Modal } from "./Modal";
import { Spinner } from "./Spinner";

const TITLE_ID = "wait-title";

// A blocking wait while work is fetched: a cobalt spinner, a title and one line; it cannot be closed.
export function WaitDialog({ title, message }: { title: string; message: string }) {
  return (
    <Modal
      labelledBy={TITLE_ID}
      onClose={() => {}}
      dismissible={false}
      className="m-auto w-[24rem] max-w-[95vw]"
    >
      <div aria-busy="true" className="flex flex-col items-center gap-4 px-6 py-8 text-center">
        <Spinner size="lg" />
        <div className="flex flex-col gap-1">
          <h2 id={TITLE_ID} className="text-xl font-extrabold tracking-[-0.01em]">
            {title}
          </h2>
          <p role="status" className="text-ink-secondary">
            {message}
          </p>
        </div>
      </div>
    </Modal>
  );
}
