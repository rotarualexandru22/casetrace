import type { Station, StationState } from "./stations";

const SR_STATE: Record<StationState, string> = {
  done: "done",
  current: "current step",
  next: "not reached",
  ended: "ended here",
  off: "not applicable",
};

// The station marker: filled when passed, ringed when current, hollow ahead, green where the line ends.
const DOT: Record<StationState, string> = {
  done: "size-3 bg-accent ring-2 ring-paper",
  current: "size-4 border-[3px] border-accent bg-paper ring-4 ring-accent/20",
  next: "size-3 border-2 border-rule-control bg-paper",
  ended: "size-4 border-[3px] border-green bg-paper ring-4 ring-green/20",
  off: "size-3 border-2 border-dashed border-rule-hair bg-band",
};

const reached = (state: StationState) =>
  state === "done" || state === "current" || state === "ended";

// The investigation drawn as one line with stations, so anyone sees where a record stands.
export function WorkflowLine({
  label,
  stations,
  className = "",
}: {
  label: string;
  stations: Station[];
  className?: string;
}) {
  // A skipped station between two reached ones lets the line pass through.
  const hit = stations.map((station) => reached(station.state));
  const lit = stations.map(
    (station, index) =>
      hit[index] ||
      (station.state === "off" &&
        hit.slice(0, index).some(Boolean) &&
        hit.slice(index + 1).some(Boolean)),
  );

  return (
    <ol
      aria-label={label}
      className={`grid ${className}`}
      style={{ gridTemplateColumns: `repeat(${stations.length}, minmax(0, 1fr))` }}
    >
      {stations.map((station, index) => {
        const into = index > 0 && lit[index] && lit[index - 1];
        const onward =
          index < stations.length - 1 &&
          lit[index] &&
          lit[index + 1] &&
          station.state !== "current" &&
          station.state !== "ended";
        return (
          <li
            key={station.label}
            aria-current={station.state === "current" ? "step" : undefined}
            className="relative flex min-w-0 flex-col items-center gap-1.5 px-1 text-center"
          >
            {/* The track: the half into this station and the half out of it. */}
            {index > 0 && (
              <span
                aria-hidden="true"
                className={`absolute top-[0.4375rem] right-1/2 left-0 h-1 transition-colors duration-200 ${into ? "bg-accent" : "bg-rule-hair"}`}
              />
            )}
            {index < stations.length - 1 && (
              <span
                aria-hidden="true"
                className={`absolute top-[0.4375rem] right-0 left-1/2 h-1 transition-colors duration-200 ${onward ? "bg-accent" : "bg-rule-hair"}`}
              />
            )}
            <span className="relative grid h-[1.125rem] place-items-center">
              <span
                aria-hidden="true"
                className={`block rounded-full transition-[background-color,border-color] duration-200 ${DOT[station.state]}`}
              />
            </span>
            <span
              className={`text-label font-bold tracking-[0.06em] uppercase ${station.state === "off" ? "text-ink-secondary" : ""}`}
            >
              {station.label}
              <span className="sr-only">, {SR_STATE[station.state]}</span>
            </span>
            {station.note && (
              <span className="w-full truncate text-xs text-ink-secondary" title={station.note}>
                {station.note}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
