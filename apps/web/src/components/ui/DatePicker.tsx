"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  addDays,
  addMonths,
  formatDayInput,
  monthGrid,
  monthTitle,
  parseDayInput,
  spokenDay,
  todayUtc,
  WEEKDAY_NAMES,
} from "@/lib/date-input";
import { Button } from "./Button";
import { controlClasses, Field, singleLineClasses } from "./Field";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "./icons";

const POPUP_WIDTH = 256;
const POPUP_HEIGHT = 320;
const GAP = 4;

// Keys that move the focused day in the month view, in days.
const DAY_STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

type Props = {
  id: string;
  label: string;
  // An ISO day (yyyy-mm-dd) or an empty string.
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  hint?: string | undefined;
  fieldClassName?: string;
};

// A dd/mm/yyyy field with a month view that opens and closes on click.
export function DatePicker({ id, label, value, onChange, error, hint, fieldClassName }: Props) {
  const [open, setOpen] = useState(false);
  // Text being typed; null shows the stored value.
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  // The day that holds keyboard focus in the month view; its month is the one shown.
  const [focusDay, setFocusDay] = useState(value || todayUtc());
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const wrapper = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  const today = todayUtc();
  const shownError = invalid ? "Use dd/mm/yyyy." : error;

  // Places the month view under the field, or above it when the screen ends first.
  function place() {
    const box = wrapper.current?.querySelector("input")?.getBoundingClientRect();
    if (!box) return;
    const below = box.bottom + GAP + POPUP_HEIGHT <= window.innerHeight;
    setPosition({
      top: below ? box.bottom + GAP : Math.max(GAP, box.top - GAP - POPUP_HEIGHT),
      left: Math.max(GAP, Math.min(box.left, window.innerWidth - POPUP_WIDTH - GAP)),
    });
  }

  function show(focusGrid = false) {
    setFocusDay(parseDayInput(draft ?? "") ?? (value || today));
    moveFocus.current = focusGrid;
    place();
    setOpen(true);
  }

  function hide(refocus = false) {
    setOpen(false);
    if (refocus) input.current?.focus();
  }

  function choose(day: string) {
    setDraft(null);
    setInvalid(false);
    onChange(day);
    hide(true);
  }

  // Typed text counts as soon as it is a whole, real day; the rest waits for blur or Enter.
  function type(text: string) {
    setDraft(text);
    setInvalid(false);
    const day = parseDayInput(text);
    if (day) {
      onChange(day);
      setFocusDay(day);
    }
  }

  function commit() {
    if (draft === null) return;
    if (draft.trim() === "") {
      setDraft(null);
      onChange("");
      return;
    }
    const day = parseDayInput(draft);
    if (day) {
      setDraft(null);
      onChange(day);
    } else setInvalid(true);
  }

  // The month view sits in the top layer, so no scroll box or panel edge can clip it.
  useLayoutEffect(() => {
    const element = popup.current;
    if (!element) return;
    if (open && !element.matches(":popover-open")) element.showPopover();
    if (!open && element.matches(":popover-open")) element.hidePopover();
  }, [open]);

  // A click anywhere else closes it; scrolling or resizing moves it with the field.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!wrapper.current?.contains(target) && !popup.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  // Keyboard users land on the chosen day once the view is open.
  useEffect(() => {
    if (!open || !moveFocus.current) return;
    moveFocus.current = false;
    popup.current?.querySelector<HTMLElement>(`[data-day="${focusDay}"]`)?.focus();
  }, [open, focusDay]);

  function onInputKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
      hide();
    } else if (event.key === "ArrowDown" && !open) {
      event.preventDefault();
      show(true);
    } else if (event.key === "ArrowDown" && open) {
      event.preventDefault();
      popup.current?.querySelector<HTMLElement>(`[data-day="${focusDay}"]`)?.focus();
    } else if (event.key === "Escape" && open) {
      // Handled here, so an open drawer or dialog around the field stays open.
      event.preventDefault();
      event.stopPropagation();
      hide();
    }
  }

  function onGridKey(event: KeyboardEvent<HTMLDivElement>) {
    let next: string | undefined;
    const step = DAY_STEPS[event.key];
    if (step) next = addDays(focusDay, step);
    else if (event.key === "PageUp") next = addMonths(focusDay, -1);
    else if (event.key === "PageDown") next = addMonths(focusDay, 1);
    else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      hide(true);
      return;
    }
    if (!next) return;
    event.preventDefault();
    setFocusDay(next);
    requestAnimationFrame(() =>
      popup.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus(),
    );
  }

  const grid = monthGrid(focusDay);
  const shownMonth = focusDay.slice(0, 7);
  const popupId = `${id}-calendar`;

  return (
    <Field id={id} label={label} error={shownError} hint={hint} className={fieldClassName}>
      <div
        ref={wrapper}
        className="relative"
        // Tabbing past the month view closes it.
        onBlur={(event) => {
          if (open && !wrapper.current?.contains(event.relatedTarget as Node | null)) hide();
        }}
      >
        <input
          ref={input}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/yyyy"
          role="combobox"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={popupId}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={shownError || hint ? `${id}-note` : undefined}
          value={draft ?? formatDayInput(value)}
          onChange={(event) => type(event.target.value)}
          onBlur={commit}
          onClick={() => (open ? hide() : show())}
          onKeyDown={onInputKey}
          className={`${controlClasses} ${singleLineClasses} cursor-pointer pr-8 placeholder:text-ink-secondary`}
        />
        <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-ink-secondary">
          <CalendarIcon />
        </span>

        <div
          ref={popup}
          id={popupId}
          popover="manual"
          tabIndex={-1}
          role="dialog"
          aria-label={`${label}: choose a date`}
          onKeyDown={onGridKey}
          style={{ top: position.top, left: position.left, width: POPUP_WIDTH }}
          className="fixed inset-auto m-0 rounded-md border border-rule-hair bg-paper p-3 text-ink shadow-float"
        >
          {open && (
            <>
              <div className="mb-2 flex items-center justify-between gap-2">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Previous month"
                  onClick={() => setFocusDay(addMonths(focusDay, -1))}
                >
                  <ChevronLeftIcon />
                </Button>
                <p className="font-bold" aria-live="polite">
                  {monthTitle(focusDay)}
                </p>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Next month"
                  onClick={() => setFocusDay(addMonths(focusDay, 1))}
                >
                  <ChevronRightIcon />
                </Button>
              </div>

              <table className="w-full table-fixed border-collapse">
                <thead>
                  <tr>
                    {WEEKDAY_NAMES.map((name) => (
                      <th
                        key={name}
                        scope="col"
                        abbr={name}
                        className="h-6 text-label font-bold tracking-[0.06em] text-ink-secondary uppercase"
                      >
                        {name.slice(0, 2)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grid.map((week) => (
                    <tr key={week[0]}>
                      {week.map((day) => {
                        const selected = day === value;
                        const inMonth = day.startsWith(shownMonth);
                        // Selected is cobalt fill; today is a ring; other months recede to slate.
                        const tone = selected
                          ? "bg-accent font-bold text-on-accent hover:bg-accent-hover"
                          : `hover:bg-band ${inMonth ? "text-ink" : "text-ink-secondary"} ${
                              day === today ? "font-bold ring-1 ring-rule-control ring-inset" : ""
                            }`;
                        return (
                          <td key={day} className="p-px text-center">
                            <button
                              type="button"
                              data-day={day}
                              tabIndex={day === focusDay ? 0 : -1}
                              aria-label={spokenDay(day)}
                              aria-pressed={selected}
                              aria-current={day === today ? "date" : undefined}
                              onClick={() => choose(day)}
                              className={`h-8 w-full cursor-pointer rounded-sm tabular-nums transition-colors duration-150 ${tone}`}
                            >
                              {Number(day.slice(8))}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-2 flex justify-between border-t border-rule-hair pt-2">
                <Button size="sm" variant="ghost" onClick={() => choose(today)}>
                  Today
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setDraft(null);
                    setInvalid(false);
                    onChange("");
                    hide(true);
                  }}
                >
                  Clear
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </Field>
  );
}
