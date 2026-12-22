"use client";

import type { CustomerSummary } from "@casetrace/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useId, useState, type KeyboardEvent } from "react";
import { controlClasses, Field, singleLineClasses } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { useDebounced } from "@/hooks/use-debounced";
import { sarApi } from "@/lib/sar-api";

const LIMIT = 8;

// The typed text in bold where the name (or a word in it) starts with it, so the match is easy to see.
function Highlighted({ name, text }: { name: string; text: string }) {
  const lower = name.toLowerCase();
  const term = text.toLowerCase();
  const word = lower.indexOf(` ${term}`);
  const at = lower.startsWith(term) ? 0 : word >= 0 ? word + 1 : -1;
  if (!term || at < 0) return <>{name}</>;
  return (
    <>
      {name.slice(0, at)}
      <strong className="font-bold">{name.slice(at, at + term.length)}</strong>
      {name.slice(at + term.length)}
    </>
  );
}

// A customer name box that suggests customers with alerts as you type; choosing one starts the SAR.
export function CustomerSuggest({
  onChoose,
  choosingId,
}: {
  onChoose: (customer: CustomerSummary) => void;
  choosingId: number | undefined;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const term = useDebounced(text.trim());

  const found = useQuery({
    queryKey: ["customers", "suggest", term],
    queryFn: () =>
      sarApi.customers(
        new URLSearchParams({
          search: term,
          match: "prefix",
          withAlerts: "true",
          pageSize: String(LIMIT),
        }).toString(),
      ),
    enabled: term !== "",
    placeholderData: keepPreviousData,
  });
  const options = term ? (found.data?.data ?? []) : [];
  const showList = open && term !== "";

  function choose(customer: CustomerSummary | undefined) {
    if (!customer || choosingId !== undefined) return;
    setOpen(false);
    onChoose(customer);
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (options.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (index + step + options.length) % options.length);
    } else if (event.key === "Enter" && showList) {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === "Escape" && showList) {
      event.preventDefault();
      setOpen(false);
    }
  }

  return (
    <Field
      id={id}
      label="Customer name"
      hint="Customers with alerts. Type the start of a name, then choose one to open the SAR form."
    >
      <div className="relative">
        <input
          id={id}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            showList && options[active] ? `${id}-${options[active].id}` : undefined
          }
          aria-describedby={`${id}-note`}
          autoComplete="off"
          autoFocus
          maxLength={100}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKey}
          className={`${controlClasses} ${singleLineClasses} pr-9`}
        />
        {found.isFetching && term !== "" && (
          <span className="absolute inset-y-0 right-2.5 flex items-center text-ink-secondary">
            <Spinner />
          </span>
        )}
        {showList && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Matching customers"
            // Keeps focus in the box, so a click on a suggestion is not lost to the blur.
            onMouseDown={(event) => event.preventDefault()}
            className="absolute top-full right-0 left-0 z-20 mt-1 max-h-80 overflow-auto rounded-md border border-rule-hair bg-paper py-1 shadow-float"
          >
            {found.isError && <li className="px-3 py-2 text-xs text-red">{found.error.message}</li>}
            {!found.isError && options.length === 0 && found.isFetching && (
              <li className="px-3 py-2 text-xs text-ink-secondary">Searching…</li>
            )}
            {!found.isError && options.length === 0 && !found.isFetching && (
              <li className="px-3 py-2 text-xs text-ink-secondary">
                No customer with alerts starts with “{term}”.
              </li>
            )}
            {options.map((customer, index) => (
              <li
                key={customer.id}
                id={`${id}-${customer.id}`}
                role="option"
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(customer)}
                className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-1.5 ${
                  index === active ? "bg-selected" : ""
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate">
                    <Highlighted name={customer.name} text={term} />
                  </span>
                  <span className="block truncate text-xs text-ink-secondary">
                    {customer.type} · {customer.country} · {customer.declaredActivity}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Field>
  );
}
