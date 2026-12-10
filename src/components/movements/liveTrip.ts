import { useSyncExternalStore } from "react";
import type { Movement } from "@/lib/api/movements";

type LatLng = { lat: number; lng: number };

/**
 * The open trip as MovementTracker sees it (trip, GPS fix and route), shared read-only so
 * other screens such as the program sheet can show it without a second GPS watch.
 * `ended` is the trip most recently ended on this page, for its short report.
 */
export interface LiveTrip {
  trip: Movement | null;
  ended: Movement | null;
  position: LatLng | null;
  path: LatLng[];
  gpsNote: string | null;
}

let state: LiveTrip = { trip: null, ended: null, position: null, path: [], gpsNote: null };
const listeners = new Set<() => void>();

export function setLiveTrip(patch: Partial<LiveTrip>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function useLiveTrip(): LiveTrip {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
