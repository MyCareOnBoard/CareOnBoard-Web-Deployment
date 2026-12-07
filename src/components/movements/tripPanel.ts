import { useCallback } from "react";
import { useSearchParams } from "react-router";

/**
 * The DSP's trip (movement tracker) panel opens over the current page with `?trip=open`,
 * so the shift card, the program sheet and the trip pill can all open it in place.
 */
export const TRIP_PARAM = "trip";

export function useTripPanel() {
  const [searchParams, setSearchParams] = useSearchParams();
  const isOpen = searchParams.get(TRIP_PARAM) === "open";
  const open = useCallback(() => {
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev);
      params.set(TRIP_PARAM, "open");
      return params;
    });
  }, [setSearchParams]);
  const close = useCallback(() => {
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev);
      params.delete(TRIP_PARAM);
      return params;
    }, { replace: true });
  }, [setSearchParams]);
  return { isOpen, open, close };
}
