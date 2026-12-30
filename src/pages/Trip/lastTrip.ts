import type { PlanInput, TripPlan } from "../../api/trips";
import type { TripFormState } from "./tripForm";

const KEY = "cf_last_trip";
const KEPT_MS = 24 * 60 * 60_000;

type LastTrip = { form: TripFormState; input: PlanInput; plan: TripPlan };

/**
 * Remembers the last plan in this browser. Somebody who charges at the first stop comes
 * back an hour later, and by then the phone has often forgotten the page.
 */
export const keepLastTrip = (trip: LastTrip) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), ...trip }));
  } catch {
    // Then it is there until the page is closed, as before.
  }
};

/** Also when somebody signs out: it says where they went. */
export const forgetLastTrip = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept either.
  }
};

export const readLastTrip = (): LastTrip | null => {
  try {
    const { at, form, input, plan } = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
    const isRecent = Date.now() - at < KEPT_MS;
    return isRecent && form?.origin && form.destination && input && plan?.feasible
      ? { form, input, plan }
      : null;
  } catch {
    return null;
  }
};
