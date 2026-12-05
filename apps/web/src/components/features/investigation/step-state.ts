export interface StepState<T> {
  // The saved copy the text was typed on.
  base: T;
  values: T;
  // What this form last asked to save, until the saved copy shows it.
  sent: T | null;
}

const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

// Moves the form on when the saved copy changes for a harmless reason; otherwise leaves it stale.
export function reconcile<T extends object>(state: StepState<T>, saved: T): StepState<T> {
  if (same(state.base, saved)) return state;
  // Nothing was typed, or what was typed is now saved.
  if (same(state.values, state.base) || same(state.values, saved)) {
    return { base: saved, values: saved, sent: null };
  }
  // This form's own save arrived while the analyst kept typing.
  if (state.sent && same(state.sent, saved)) return { ...state, base: saved, sent: null };
  return state;
}

export const isDirty = <T extends object>(state: StepState<T>, saved: T) =>
  !same(state.values, saved);

// Someone else changed this step under unsaved text.
export const isStale = <T extends object>(state: StepState<T>, saved: T) =>
  !same(state.base, saved) && isDirty(state, saved);
