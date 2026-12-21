import type { CiLocation } from '@/lib/api/ci-tracker';
import type { MovementReport } from '@/lib/api/movements';
import type { ActivityLogShiftLocation } from '@/pages/userPanel/notes/apiTypes';

export type PlaceSuggestionSource = 'shift' | 'trip' | 'saved';

export interface SuggestedPlace {
  name: string;
  locationId: string;
  source: PlaceSuggestionSource;
  /** Context label shown alongside shift/trip options (e.g. 'From shift' / 'From trip'). */
  label?: string;
  address?: string | null;
}

export interface ActivityLogPlacesInput {
  shiftLocation?: ActivityLogShiftLocation | null;
  movementReports?: readonly Pick<MovementReport, 'destination' | 'destinationAddress' | 'startedAt'>[];
  savedLocations?: readonly Pick<CiLocation, 'id' | 'name'>[];
}

export function normalizePlaceKey(name: string | null | undefined): string {
  return typeof name === 'string' ? name.trim().toLowerCase() : '';
}

/** Matches a place name (case-insensitive, trimmed) against saved CI locations and returns its id, or ''. */
export function matchSavedLocationId(
  name: string | null | undefined,
  savedLocations: readonly Pick<CiLocation, 'id' | 'name'>[] = [],
): string {
  const key = normalizePlaceKey(name);
  if (!key) return '';
  const match = savedLocations.find(location => normalizePlaceKey(location.name) === key);
  return match?.id ?? '';
}

function sortReportsChronologically<T extends Pick<MovementReport, 'startedAt'>>(reports: readonly T[]): T[] {
  return [...reports].sort((a, b) => {
    const aTime = a.startedAt ? Date.parse(a.startedAt) : Number.NaN;
    const bTime = b.startedAt ? Date.parse(b.startedAt) : Number.NaN;
    const aValid = Number.isFinite(aTime);
    const bValid = Number.isFinite(bTime);
    if (aValid && bValid) return aTime - bTime;
    if (aValid) return -1;
    if (bValid) return 1;
    return 0;
  });
}

/**
 * Deduplicated, ordered places from the shift/outing location followed by ended
 * Movement Tracker trip destinations in chronological order (shift > trip).
 * Used for pre-filling blank activity logs and offering one-tap suggestion chips.
 */
export function shiftAndTripPlaces({
  shiftLocation,
  movementReports = [],
  savedLocations = [],
}: ActivityLogPlacesInput): SuggestedPlace[] {
  const seen = new Set<string>();
  const result: SuggestedPlace[] = [];

  const pushPlace = (
    rawName: string | null | undefined,
    source: 'shift' | 'trip',
    explicitLocationId?: string | null,
    address?: string | null,
  ) => {
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    const key = name.toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    const explicitId = typeof explicitLocationId === 'string' ? explicitLocationId.trim() : '';
    const locationId = explicitId || matchSavedLocationId(name, savedLocations);
    result.push({
      name,
      locationId,
      source,
      label: source === 'shift' ? 'From shift' : 'From trip',
      address: address ?? null,
    });
  };

  if (shiftLocation) {
    const shiftName = shiftLocation.name?.trim() || shiftLocation.address?.trim() || '';
    pushPlace(shiftName, 'shift', shiftLocation.locationId, shiftLocation.address ?? null);
  }

  for (const report of sortReportsChronologically(movementReports)) {
    const tripName = report.destination?.trim() || report.destinationAddress?.trim() || '';
    pushPlace(tripName, 'trip', null, report.destinationAddress ?? null);
  }

  return result;
}

/**
 * Appends deduplicated saved CI places after already-computed shift/trip
 * suggestions (priority: shift > trip > saved).
 */
export function mergePlaceOptions(
  suggestedPlaces: readonly SuggestedPlace[],
  savedLocations: readonly Pick<CiLocation, 'id' | 'name'>[] = [],
): SuggestedPlace[] {
  const seen = new Set(suggestedPlaces.map(place => normalizePlaceKey(place.name)).filter(Boolean));
  const result: SuggestedPlace[] = [...suggestedPlaces];

  for (const saved of savedLocations) {
    const name = typeof saved.name === 'string' ? saved.name.trim() : '';
    const key = name.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push({
      name,
      locationId: saved.id,
      source: 'saved',
    });
  }

  return result;
}

/**
 * Deduplicated autocomplete options combining shift location, chronological trip
 * destinations, and saved CI places (priority: shift > trip > saved).
 */
export function allPlaceOptions({
  shiftLocation,
  movementReports = [],
  savedLocations = [],
}: ActivityLogPlacesInput): SuggestedPlace[] {
  const base = shiftAndTripPlaces({ shiftLocation, movementReports, savedLocations });
  return mergePlaceOptions(base, savedLocations);
}
