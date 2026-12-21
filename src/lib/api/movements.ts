/**
 * DSP Community Movement Tracker API (communityInclusions function, /movements).
 *
 * Staff start a trip with the clients they have signed in, the browser sends GPS points
 * while the page is open, and End Tracker adds the report that shows with the shift's
 * notes. Staff only get a client's short reference; the agency gets names.
 */
import axiosClient from "../axios";

const BASE = "/communityInclusions/movements";

export type MovementStatus = "active" | "paused" | "ended" | "cancelled";

export interface MovementOption { code: string; label: string }

export interface MovementOptions {
  purposes: MovementOption[];
  servicesDone: MovementOption[];
  noticeAcknowledged: boolean;
  limits: { maxClients: number; maxPointsPerBatch: number; cancelWindowMinutes: number };
}

export interface EligibleClient {
  clientId: string;
  clientRef: string;
  shiftId: string;
  sessionId: string | null;
  program: string | null;
  programLabel: string | null;
  signedInAt: string | null;
}

export interface MovementPoint { lat: number; lng: number; at: string; accuracy?: number | null; speed?: number | null }

export interface Movement {
  id: string;
  employeeId: string;
  /** Login uid of the staff member; staff name maps are keyed by it. */
  employeeUid?: string | null;
  status: MovementStatus;
  clients: { clientId: string; clientRef: string; clientName?: string; shiftId: string | null; droppedOffAt: string | null }[];
  sessionId: string | null;
  program: string | null;
  purposeCode: string;
  purposeLabel: string;
  purposeNote: string;
  destination: { name: string; address?: string | null; lat?: number | null; lng?: number | null } | null;
  expectedReturnAt: string | null;
  startedAt: string;
  endedAt: string | null;
  endedReason: "staff" | "auto" | "cancelled" | null;
  lastPoint: { lat: number; lng: number; at: string; accuracy: number | null } | null;
  distanceMeters: number;
  pointCount: number;
  report: { clientsConfirmed: string[]; servicesDone: string[]; notes: string; submittedAt: string | null; editedAt: string | null } | null;
  points?: { lat: number; lng: number; at: string }[];
}

export interface MovementReport {
  movementId: string;
  clientRef: string;
  purpose: string;
  destination: string | null;
  destinationAddress?: string | null;
  startedAt: string;
  endedAt: string;
  minutes: number;
  miles: number;
  pointCount: number;
  servicesDone: string[];
  notes: string;
  droppedOffEarly: boolean;
  autoEnded: boolean;
  summary: string;
}

export interface StartMovementInput {
  clientIds: string[];
  purposeCode: string;
  purposeNote?: string;
  destination?: { name: string; address?: string | null; lat?: number | null; lng?: number | null } | null;
  expectedReturnAt?: string | null;
  position?: { lat: number; lng: number; accuracy?: number } | null;
}

export interface FamilyTrip {
  id: string;
  status: MovementStatus;
  purpose: string;
  destination: string | null;
  startedAt: string;
  endedAt: string | null;
  minutes: number;
  miles: number;
  liveLocation: { lat: number; lng: number; at: string; paused: boolean } | null;
  mapAvailable: boolean;
}

interface Envelope<T> { success: boolean; data: T }
const unwrap = <T,>(response: { data: Envelope<T> }) => response.data.data;
const enc = encodeURIComponent;

export const movementsApi = {
  options: async (signal?: AbortSignal) => unwrap<MovementOptions>(await axiosClient.get(`${BASE}/options`, { signal })),
  acknowledgeNotice: async () => unwrap<{ acknowledgedAt: string }>(await axiosClient.post(`${BASE}/notice`)),
  eligible: async (signal?: AbortSignal) => unwrap<EligibleClient[]>(await axiosClient.get(`${BASE}/eligible`, { signal })),
  active: async (signal?: AbortSignal) => unwrap<Movement[]>(await axiosClient.get(`${BASE}/active`, { signal })),
  start: async (input: StartMovementInput) => unwrap<Movement>(await axiosClient.post(BASE, input)),
  get: async (id: string, options: { points?: boolean } = {}, signal?: AbortSignal) =>
    unwrap<Movement>(await axiosClient.get(`${BASE}/${enc(id)}`, { params: options.points ? { points: "true" } : undefined, signal })),
  addPoints: async (id: string, points: MovementPoint[]) =>
    unwrap<{ accepted: number; dropped: number; status: MovementStatus }>(await axiosClient.post(`${BASE}/${enc(id)}/points`, { points })),
  pause: async (id: string) => unwrap<Movement>(await axiosClient.post(`${BASE}/${enc(id)}/pause`)),
  resume: async (id: string) => unwrap<Movement>(await axiosClient.post(`${BASE}/${enc(id)}/resume`)),
  dropOff: async (id: string, clientId: string) => unwrap<Movement>(await axiosClient.post(`${BASE}/${enc(id)}/drop-off`, { clientId })),
  end: async (id: string, input: { clientsConfirmed: string[]; servicesDone: string[]; notes: string }) =>
    unwrap<Movement>(await axiosClient.post(`${BASE}/${enc(id)}/end`, input)),
  cancel: async (id: string) => unwrap<Movement>(await axiosClient.post(`${BASE}/${enc(id)}/cancel`)),
  list: async (params: { from?: string; to?: string; clientId?: string; employeeId?: string; shiftId?: string }, signal?: AbortSignal) =>
    unwrap<Movement[]>(await axiosClient.get(BASE, { params, signal })),
  shiftReports: async (shiftId: string, signal?: AbortSignal) => unwrap<MovementReport[]>(await axiosClient.get(`${BASE}/shift-reports/${enc(shiftId)}`, { signal })),
  editReport: async (id: string, patch: { notes?: string; servicesDone?: string[] }) => unwrap<Movement>(await axiosClient.patch(`${BASE}/${enc(id)}/report`, patch)),
  getSharing: async (clientId: string, signal?: AbortSignal) =>
    unwrap<{ liveLocation: boolean; contactsOff: string[] }>(await axiosClient.get(`${BASE}/sharing/${enc(clientId)}`, { signal })),
  saveSharing: async (clientId: string, input: { liveLocation: boolean; contactsOff: string[] }) =>
    unwrap<{ liveLocation: boolean; contactsOff: string[] }>(await axiosClient.put(`${BASE}/sharing/${enc(clientId)}`, input)),
};

export const familyMovementsApi = {
  trips: async (signal?: AbortSignal) =>
    unwrap<{ active: FamilyTrip | null; trips: FamilyTrip[]; liveLocationShared: boolean }>(await axiosClient.get("/familyPortal/movements", { signal })),
  route: async (id: string, signal?: AbortSignal) =>
    unwrap<{ id: string; points: { lat: number; lng: number; at: string }[] }>(await axiosClient.get(`/familyPortal/movements/${enc(id)}/route`, { signal })),
};

export const formatMiles = (meters: number) => `${(Math.round((meters / 1609.344) * 10) / 10).toFixed(1)} mi`;

export function minutesSince(iso: string | null | undefined, now = Date.now()): number {
  if (!iso) return 0;
  return Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
}

export function formatDurationMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

export function movementErrorMessage(error: unknown, fallback: string): string {
  const data = (error as { response?: { data?: { message?: string; error?: string } } })?.response?.data;
  return data?.message || data?.error || fallback;
}
