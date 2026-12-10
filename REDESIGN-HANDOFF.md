# Redesign handoff: Workflow Line

This note describes the redesign of the web app (`apps/web`) on the `redesign` branch: the visual direction, where its pieces live, how to reuse them and what is still open. The redesign changes the interface only. The API, the data and the app's behaviour are unchanged.

## The direction and why

**Workflow Line** draws the investigation as a transit line: Alert → SAR → Case → RFI → QA review. Every alert, SAR and case shows a line of stations that marks where the record stands. Passed stations are filled, the current one is ringed and skipped ones are dashed. The line ends in green when the work is done.

- **Why a line:** the product's job is to show how a record moves from alert to decision. A line makes that progress readable at a glance for analysts, reviewers and visitors who have never seen an AML tool.
- **Why it replaced the old look:** the previous "working papers" look felt heavy and bookish. Every element had the same weight, and the serif titles and dark green chrome read as dated. The new world is a slim midnight shell around porcelain work surfaces, with one typeface family drawn from road signage.
- **What stayed fixed:** compact density (32px rows, 13px text), light and dark themes, exact money, UTC dates, WCAG AA, and the visible text and accessible names that the end-to-end tests rely on.

## Where the design tokens live

All tokens live in **`apps/web/src/app/globals.css`**. There is no `tailwind.config`; Tailwind v4 reads the tokens from CSS.

- **Colours:** `:root` holds each colour once, as a `light-dark(light, dark)` pair. `@theme inline` maps them to utilities such as `bg-paper`, `text-ink-secondary` and `border-rule-hair`. A `data-theme` attribute on `<html>` overrides the system theme; the choice is stored under `ct-theme` in local storage.

  | Token | Job |
  |---|---|
  | `desk` | Page ground (porcelain / deep midnight) |
  | `paper` | Panels, tables and drawers |
  | `band` | Table headers, hover rows, quiet fills |
  | `selected` | The open row and the current step |
  | `ink`, `ink-secondary` | Text |
  | `rule-hair`, `rule-control` | Dividers; control borders and empty stations |
  | `nav`, `nav-active`, `on-nav`, `on-nav-muted`, `nav-station` | The midnight shell |
  | `accent` (cobalt) | Progress, the workflow line, the primary action, focus |
  | `red` (scarlet) | Exceptions only: a crossed threshold, an overdue date, an error |
  | `amber`, `ochre` | Waiting, caveats, demo-only controls, the synthetic-data pill |
  | `green` | Done or approved: cleared alerts, closed lines |
  | `blue` | Information, the in-review state |

- **Fonts:** **`apps/web/src/app/layout.tsx`** loads Overpass (all text) and Overpass Mono (references such as `AL-0021`, codes and IBANs) through `next/font`. `--font-sans` and `--font-mono` in `globals.css` use them. The small `CT Middot` face supplies only the `·` character, because Overpass draws it off-centre.
- **Type sizes:** body 13px (set on `body`), labels 11px (`text-label`, uppercase with `tracking-[0.06em]`), page titles 24px (`text-title`, extra-bold). Figures are tabular everywhere.
- **Spacing and shape:** Tailwind's 4px scale. Pages share one left edge (`px-6`), and panels sit 16px apart (`gap-4`). Corners are 4px on controls (`rounded-sm`) and 6px on panels and dialogs (`rounded-md`). Badges and the sidebar's active item are pills (`rounded-full`). `shadow-float` is used only on floating layers.

## Shared components and how to reuse them

Generic pieces live in `apps/web/src/components/ui`; the app shell lives in `apps/web/src/components/layout`.

| Component | Use it for | Notes |
|---|---|---|
| `Button` | Every action | `primary` for the one main action per area. `secondary` by default. `ghost` for quiet actions. `danger` only for destructive, irreversible actions (such as discarding a SAR). `nav` on the midnight shell. Sizes `md` (32px) and `sm` (24px). |
| `Badge` | Short states and stamps | Pill-shaped. Tones `neutral`, `red`, `blue`, `ochre`, `green`, `signal` (amber, synthetic data) and `nav`. The words carry the meaning; the tone only supports it. |
| `Table`, `Th`, `Td`, `RowTh` | All tabular data | Uppercase label headers on a band, hairlines between rows. The table is `relative`, so screen-reader captions stay inside their scroll box. Give the first column `pl-6` on a full-width page so it lines up with the title. |
| `Field` controls | Inputs, selects, text areas | 4px corners, hover and focus states built in. |
| `Card`, `Modal`, `Notice`, `ToastProvider` | Panels, dialogs, messages | 6px corners. The dialog backdrop is tinted midnight. |
| `EmptyState` | Empty lists | Defaults to the page edge (`px-6 py-8`); pass `className` when it sits inside a section. |
| `Pagination` | Long lists | Hide it when a loaded list is empty. |
| `PageHeader` | Every page title | 24px extra-bold title, context line, actions on the right, hairline below. |
| `Sidebar`, `Topbar` | The shell | The sidebar draws the destinations as stations on a line. The top bar is 44px of midnight with the synthetic-data pill and the role stamp. |
| `WorkflowLine` + `stations.ts` (`components/features/workflow`) | Where a record stands | `size="full"` heads case and SAR pages in its own panel; `size="strip"` sits in the alert drawer. The station states come from the tested `alertStations`, `caseStations` and `sarStations`; add a new function there rather than computing states in a page. |
| `CaseSection` (`features/cases`) | Titled sections on a page | Hairline heading with optional actions. |
| `DrawerSection` (`features/alerts`) | Numbered sections where order matters | The number is a visual circle; screen readers hear "1. Title". Use `inset="px-6"` on a full page. |

**Page layouts:**
- **Detail pages** (case, SAR, dashboard, rule, My work, New SAR): `desk` ground, with content in panels (`rounded-md border border-rule-hair bg-paper`, `gap-4`).
- **Full-width lists** (alerts, cases, SARs, rules, QA): the header and filters sit on the ground, and the table is the paper sheet beneath them.

## Rules for new UI

**Do**
- Use the tokens by their job (`text-ink-secondary`, `bg-paper`, `text-red`), never raw hex values.
- Keep scarlet for exceptions, cobalt for progress and the main action, amber for waiting or caveats, and green for done.
- Pair every colour with a word or a shape. Status marks differ by shape, and "CROSSED" or "NOT MET" is written out.
- Keep rows at 32px and body text at 13px; use `text-label` uppercase for small headers.
- Line page content up on the `px-6` edge, and put detail content in panels on the ground.
- Keep visible text and accessible names stable; the end-to-end tests find elements by them.
- Put `sr-only` text inside a positioned element (`relative`) whenever it sits in a scroll box.
- Check every new page in light and dark, and confirm the page itself does not scroll (`document.scrollingElement.scrollHeight` equals `clientHeight`).

**Don't**
- Don't use `danger` buttons or scarlet for routine outcomes such as clearing an alert.
- Don't add new colours, fonts or radii outside `globals.css`.
- Don't add serif type, heavy coloured rules or thick borders; dividers are hairlines.
- Don't nest scroll areas inside scroll areas.
- Don't draw a station line where no record moves through the workflow.
- Don't edit `@theme` without restarting the dev server: its values are cached, while `:root` changes reload live.

## Unfinished

- **End-to-end tests not run on this branch.** They write to the local database, so they belong in the next, functional session. The test selectors were checked against the new UI by reading the specs.
- **Alert drawer (from the alert-queue critique):**
  - The transaction schedule scrolls inside the drawer's own scroll.
  - The full station line takes space for alerts that are still open; a one-line "Next: SAR" strip would do.
  - Evidence numbers don't name their scope (a total vs "most within 14 days"), and the score, severity and typology are not defined on screen.
- **Queue ranking:** a separate euro column and a tie-break sort need the amount as its own API field and a server-side sort.
- **Optional polish:**
  - The dashboard bars use cobalt (reserved for progress); a neutral ink would fit better.
  - The SLA pill could use amber while running and scarlet when overdue.
  - The dashboard section numbers carry no order. The e2e tests name those headings "1. Alerts per rule" and so on, so removing them needs a test update.
  - Section headings could use uppercase signage lettering.
  - The collapsed sidebar shows icons rather than station dots.
- **Not seen on screen:** escalated and cleared alerts, the QA review form, a QA return and an RFI in progress. Local data has none of them yet; they were checked with data swapped in the browser or in code only.
- **Phone width:** the shell was checked at tablet width (768px). Phone width was not checked with a signed-in session.
