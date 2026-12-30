import { useCallback, useRef, useState } from "react";
import {
  deleteTrip,
  fetchMyTrips,
  planTrip,
  saveTrip,
  type PlanInput,
  type TripPlan,
} from "../../../api/trips";
import { useRequest } from "../../../hooks/useRequest";
import i18n from "../../../i18n";

export type SaveState = { saving: boolean; saved: boolean; error: string | null };

const NOT_SAVED: SaveState = { saving: false, saved: false, error: null };

export type Planned = { input: PlanInput; plan: TripPlan };

/** Plans trips and keeps the person's saved ones. `last` is a plan from before. */
export function useTripPlanner(last: Planned | null = null) {
  // Together with what was asked for, so that saving a plan saves that very one.
  const [planned, setPlanned] = useState<Planned | null>(last);
  const [planning, setPlanning] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState(NOT_SAVED);
  const { result: saved, reload } = useRequest(fetchMyTrips);
  // Goes up when something else is asked, which makes earlier answers too late.
  const question = useRef(0);

  const clear = useCallback(() => {
    question.current += 1;
    setPlanned(null);
    setPlanning(false);
    setPlanError(null);
    setSaveState(NOT_SAVED);
  }, []);

  const runPlan = async (input: PlanInput) => {
    clear();
    const asked = question.current;
    setPlanning(true);
    const result = await planTrip(input);
    if (asked !== question.current) return;
    setPlanning(false);
    if (result.ok && result.plan) setPlanned({ input, plan: result.plan });
    else {
      setPlanError(result.error ?? i18n.t("trips.planFailed", { ns: "api" }));
    }
  };

  const save = async (name: string) => {
    if (!planned) return;
    const asked = question.current;
    setSaveState({ ...NOT_SAVED, saving: true });
    const result = await saveTrip({ ...planned.input, name });
    if (asked === question.current) {
      setSaveState({
        saving: false,
        saved: result.ok,
        error: result.ok
          ? null
          : (result.error ?? i18n.t("trips.saveFailed", { ns: "api" })),
      });
      // Stations may have changed since. What was saved is what counts.
      if (result.plan) setPlanned({ ...planned, plan: result.plan });
    }
    if (result.ok) await reload();
  };

  /** Deletes a saved trip. Answers with what went wrong, or null. */
  const remove = async (tripId: string): Promise<string | null> => {
    const result = await deleteTrip(tripId);
    if (!result.ok) {
      return result.error ?? i18n.t("trips.deleteFailed", { ns: "api" });
    }
    await reload();
    return null;
  };

  return {
    planned,
    plan: planned?.plan ?? null,
    planning,
    planError,
    runPlan,
    clear,
    save,
    saveState,
    savedTrips: saved?.ok ? saved.trips : null,
    savedError:
      saved && !saved.ok
        ? (saved.error ?? i18n.t("trips.loadFailed", { ns: "api" }))
        : null,
    reloadSaved: reload,
    remove,
  };
}
