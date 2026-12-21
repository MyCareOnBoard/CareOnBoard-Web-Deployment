import { describe, expect, it } from 'vitest';
import {
  allPlaceOptions,
  matchSavedLocationId,
  mergePlaceOptions,
  normalizePlaceKey,
  shiftAndTripPlaces,
} from './activityLogPlaces';

describe('activityLogPlaces', () => {
  const savedLocations = [
    { id: 'loc-lib', name: 'Somerset County Library' },
    { id: 'loc-target', name: 'Target' },
    { id: 'loc-park', name: 'Duke Farms' },
  ];

  it('normalizes place keys by trimming and lowercasing', () => {
    expect(normalizePlaceKey('  Somerset County Library  ')).toBe('somerset county library');
    expect(normalizePlaceKey('   ')).toBe('');
    expect(normalizePlaceKey(null)).toBe('');
    expect(normalizePlaceKey(undefined)).toBe('');
  });

  it('matches saved location ids case-insensitively with trimming', () => {
    expect(matchSavedLocationId('  somerset county library ', savedLocations)).toBe('loc-lib');
    expect(matchSavedLocationId('TARGET', savedLocations)).toBe('loc-target');
    expect(matchSavedLocationId('Unknown Place', savedLocations)).toBe('');
    expect(matchSavedLocationId('   ', savedLocations)).toBe('');
    expect(matchSavedLocationId('Target', [])).toBe('');
  });

  it('orders shiftLocation before chronological trips and deduplicates case-insensitively', () => {
    const places = shiftAndTripPlaces({
      shiftLocation: {
        name: '  Somerset County Library ',
        locationId: 'loc-shift-override',
        address: '1 Vogt Dr, Bridgewater, NJ',
      },
      movementReports: [
        {
          destination: 'Starbucks',
          destinationAddress: '200 Main St',
          startedAt: '2026-09-12T14:30:00Z',
        },
        {
          destination: 'somerset county library',
          destinationAddress: '1 Vogt Dr',
          startedAt: '2026-09-12T10:00:00Z',
        },
        {
          destination: '  Target  ',
          destinationAddress: '100 Promenade Blvd',
          startedAt: '2026-09-12T11:15:00Z',
        },
        {
          destination: 'target',
          destinationAddress: '100 Promenade Blvd',
          startedAt: '2026-09-12T13:00:00Z',
        },
      ],
      savedLocations,
    });

    expect(places).toEqual([
      {
        name: 'Somerset County Library',
        locationId: 'loc-shift-override',
        source: 'shift',
        label: 'From shift',
        address: '1 Vogt Dr, Bridgewater, NJ',
      },
      {
        name: 'Target',
        locationId: 'loc-target',
        source: 'trip',
        label: 'From trip',
        address: '100 Promenade Blvd',
      },
      {
        name: 'Starbucks',
        locationId: '',
        source: 'trip',
        label: 'From trip',
        address: '200 Main St',
      },
    ]);
  });

  it('matches saved locationId for shiftLocation when explicit locationId is null', () => {
    const places = shiftAndTripPlaces({
      shiftLocation: { name: 'duke farms', locationId: null, address: null },
      savedLocations,
    });

    expect(places).toEqual([
      {
        name: 'duke farms',
        locationId: 'loc-park',
        source: 'shift',
        label: 'From shift',
        address: null,
      },
    ]);
  });

  it('falls back to address when destination/name is empty and ignores blank entries', () => {
    const places = shiftAndTripPlaces({
      shiftLocation: { name: '   ', locationId: null, address: '50 Center St, Somerville, NJ' },
      movementReports: [
        { destination: null, destinationAddress: null, startedAt: '2026-09-12T09:00:00Z' },
        { destination: '   ', destinationAddress: '88 Main St', startedAt: '2026-09-12T10:00:00Z' },
      ],
      savedLocations: [],
    });

    expect(places).toEqual([
      {
        name: '50 Center St, Somerville, NJ',
        locationId: '',
        source: 'shift',
        label: 'From shift',
        address: '50 Center St, Somerville, NJ',
      },
      {
        name: '88 Main St',
        locationId: '',
        source: 'trip',
        label: 'From trip',
        address: '88 Main St',
      },
    ]);
  });

  it('builds allPlaceOptions ordered shift > trip > saved without duplicates', () => {
    const options = allPlaceOptions({
      shiftLocation: { name: 'Somerset County Library', locationId: null, address: null },
      movementReports: [
        { destination: 'Target', destinationAddress: null, startedAt: '2026-09-12T11:00:00Z' },
        { destination: 'Local Diner', destinationAddress: '12 Oak Ave', startedAt: '2026-09-12T12:00:00Z' },
      ],
      savedLocations: [
        { id: 'loc-lib', name: 'somerset county library' },
        { id: 'loc-target', name: 'TARGET' },
        { id: 'loc-park', name: 'Duke Farms' },
        { id: 'loc-blank', name: '   ' },
      ],
    });

    expect(options).toEqual([
      {
        name: 'Somerset County Library',
        locationId: 'loc-lib',
        source: 'shift',
        label: 'From shift',
        address: null,
      },
      {
        name: 'Target',
        locationId: 'loc-target',
        source: 'trip',
        label: 'From trip',
        address: null,
      },
      {
        name: 'Local Diner',
        locationId: '',
        source: 'trip',
        label: 'From trip',
        address: '12 Oak Ave',
      },
      {
        name: 'Duke Farms',
        locationId: 'loc-park',
        source: 'saved',
      },
    ]);
  });

  it('merges saved locations onto precomputed shift/trip suggestions without duplicates', () => {
    const suggested = shiftAndTripPlaces({
      shiftLocation: { name: 'Somerset County Library', locationId: 'loc-lib', address: null },
      movementReports: [
        { destination: 'Target', destinationAddress: null, startedAt: '2026-09-12T11:00:00Z' },
      ],
      savedLocations,
    });

    const merged = mergePlaceOptions(suggested, [
      { id: 'loc-lib', name: 'somerset county library' },
      { id: 'loc-target', name: 'TARGET' },
      { id: 'loc-park', name: 'Duke Farms' },
      { id: 'loc-blank', name: '   ' },
    ]);

    expect(merged).toEqual([
      {
        name: 'Somerset County Library',
        locationId: 'loc-lib',
        source: 'shift',
        label: 'From shift',
        address: null,
      },
      {
        name: 'Target',
        locationId: 'loc-target',
        source: 'trip',
        label: 'From trip',
        address: null,
      },
      {
        name: 'Duke Farms',
        locationId: 'loc-park',
        source: 'saved',
      },
    ]);
  });
});
