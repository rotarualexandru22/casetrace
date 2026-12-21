import { OPTIONAL_STATIONS, type Station, type StationState } from "./stations";

const SR_STATE: Record<StationState, string> = {
  done: "done",
  current: "current step",
  next: "not reached",
  ended: "ended here",
  off: "not applicable",
};

// The station marker: filled when passed, ringed when current, hollow ahead, green where the line ends.
const DOT: Record<StationState, string> = {
  done: "bg-accent ring-2 ring-paper",
  current: "border-accent bg-paper ring-accent/20",
  next: "border-2 border-rule-control bg-paper",
  ended: "border-green bg-paper ring-green/20",
  off: "border-2 border-dashed border-rule-hair bg-band",
};

// Two scales: a compact strip for the alert drawer, and the full line that heads a case or SAR.
const SCALE = {
  strip: {
    row: "h-[1.125rem]",
    track: "top-[0.4375rem] h-1",
    label: "text-label",
    dot: { small: "size-3", large: "size-4 border-[3px] ring-4" },
  },
  full: {
    row: "h-7",
    track: "top-[0.6875rem] h-1.5",
    label: "text-xs",
    dot: { small: "size-4", large: "size-6 border-4 ring-[6px]" },
  },
} as const;

const reached = (state: StationState) =>
  state === "done" || state === "current" || state === "ended";

// The investigation drawn as one line with stations, so anyone sees where a record stands.
export function WorkflowLine({
  label,
  stations,
  size = "strip",
  className = "",
}: {
  label: string;
  stations: Station[];
  size?: keyof typeof SCALE;
  className?: string;
}) {
  const scale = SCALE[size];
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
                className={`absolute right-1/2 left-0 ${scale.track} transition-colors duration-200 ${into ? "bg-accent" : "bg-rule-hair"}`}
              />
            )}
            {index < stations.length - 1 && (
              <span
                aria-hidden="true"
                className={`absolute right-0 left-1/2 ${scale.track} transition-colors duration-200 ${onward ? "bg-accent" : "bg-rule-hair"}`}
              />
            )}
            <span className={`relative grid place-items-center ${scale.row}`}>
              <span
                aria-hidden="true"
                className={`block rounded-full transition-[background-color,border-color] duration-200 ${
                  station.state === "current" || station.state === "ended"
                    ? scale.dot.large
                    : scale.dot.small
                } ${DOT[station.state]}`}
              />
            </span>
            <span
              className={`${scale.label} font-bold tracking-[0.06em] uppercase ${station.state === "off" ? "text-ink-secondary" : ""}`}
            >
              {station.label}
              <span className="sr-only">, {SR_STATE[station.state]}</span>
            </span>
            {/* Every station keeps this row, so names and notes stay level; an optional one without its own note fills it. */}
            <span className="-mt-1 min-h-[0.9rem] text-label text-ink-secondary">
              {/* Too long for five columns on a phone; the station reads the same without it. */}
              {OPTIONAL_STATIONS.has(station.label) && !station.note && (
                <span className="hidden sm:inline">(optional)</span>
              )}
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
