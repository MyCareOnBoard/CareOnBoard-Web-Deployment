import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MapPin, Navigation, Pause, Play, Route as RouteIcon, ShieldCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PANEL_BODY, SidePanel } from "@/pages/userPanel/records/RecordsKit";
import MileageMap from "@/pages/userPanel/mileage/components/MileageMap";
import { PlaceSearchInput } from "@/components/ci/PlaceSearchInput";
import { cn } from "@/lib/utils";
import {
  movementsApi,
  formatDurationMinutes,
  formatMiles,
  minutesSince,
  movementErrorMessage,
  type EligibleClient,
  type Movement,
  type MovementOptions,
  type MovementPoint,
} from "@/lib/api/movements";
import { useTripPanel } from "./tripPanel";
import { setLiveTrip } from "./liveTrip";

const BUTTON = "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#e3e8ea] bg-white px-3 text-[13px] font-semibold text-[#10141a] hover:bg-[#f3f5f6] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-transparent dark:text-[#f4f6f7] dark:hover:bg-white/5";
const PRIMARY = "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#003839] px-4 text-[14px] font-semibold text-white hover:bg-[#00494a] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#00a3a7] dark:text-[#06292a]";
const DANGER = "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#b42318] px-4 text-[14px] font-semibold text-white hover:bg-[#9a1d14] disabled:cursor-not-allowed disabled:opacity-50";
const FIELD = "h-10 w-full rounded-[8px] border border-[#e3e8ea] bg-white px-3 text-[14px] text-[#10141a] disabled:opacity-50 dark:border-white/10 dark:bg-[#141b21] dark:text-[#f4f6f7]";
const LABEL = "flex flex-col gap-1.5 text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]";
const SUB = "text-[13px] text-[#5d6b73] dark:text-[#9aa4a8]";
const CHIP = "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium";

const FLUSH_MS = 20000;
const MAX_BUFFER = 500;
const POINT_EVERY_MS = 5000;

type LatLng = { lat: number; lng: number };

function currentPosition(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 10000 });
  });
}

/** "HH:mm" today, local time, as an ISO instant; null when empty or not later than now. */
function todayAt(clock: string): string | null {
  const match = /^(\d{2}):(\d{2})$/.exec(clock);
  if (!match) return null;
  const d = new Date();
  d.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return d.getTime() > Date.now() ? d.toISOString() : null;
}

/**
 * The DSP's community movement tracker: a pill while a trip is open, and the trip panel
 * (Start, Live, End). Sends GPS points from this page while the trip runs; the staff
 * mobile app does the same in the background. Clients appear by reference only.
 */
export function MovementTracker() {
  const { toast } = useToast();
  const panel = useTripPanel();
  const [options, setOptions] = useState<MovementOptions | null>(null);
  const optionsRef = useRef<MovementOptions | null>(null);
  const [trip, setTrip] = useState<Movement | null>(null);
  const [loaded, setLoaded] = useState(false);
  // HHA-only agencies have no tracker: stop asking once the API says no.
  const [unavailable, setUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [position, setPosition] = useState<LatLng | null>(null);
  const [path, setPath] = useState<LatLng[]>([]);
  const [gpsNote, setGpsNote] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const buffer = useRef<MovementPoint[]>([]);
  const flushing = useRef(false);
  const lastBufferedAt = useRef(0);
  const tripId = trip?.id ?? null;
  const tripActive = trip?.status === "active";

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      // Options (purposes, notice, limits) rarely change: fetch them once, then only the open trip.
      const [opts, active] = await Promise.all([optionsRef.current ? Promise.resolve(optionsRef.current) : movementsApi.options(signal), movementsApi.active(signal)]);
      optionsRef.current = opts;
      setOptions(opts);
      setTrip((prev) => {
        const next = active[0] ?? null;
        if (prev?.id !== next?.id) { setPath([]); buffer.current = []; }
        return next;
      });
    } catch (error) {
      // The tracker is optional on every page; stay quiet when it can't load.
      if ((error as { response?: { status?: number } })?.response?.status === 403) setUnavailable(true);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (unavailable) return;
    const controller = new AbortController();
    void refresh(controller.signal);
    // Pick up a trip ended elsewhere (the mobile app, or ended after 12 hours).
    const timer = window.setInterval(() => void refresh(), 60000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [refresh, unavailable]);

  useEffect(() => {
    if (!trip) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [trip]);

  /** Sends the buffered points in batches; one flush at a time so no batch is sent twice. */
  const flush = useCallback(async () => {
    if (!tripId || flushing.current) return;
    flushing.current = true;
    try {
      while (buffer.current.length) {
        const batch = buffer.current.slice(0, options?.limits.maxPointsPerBatch ?? 20);
        const result = await movementsApi.addPoints(tripId, batch);
        buffer.current = buffer.current.slice(batch.length);
        if (result.status !== "active") { void refresh(); break; }
      }
    } catch {
      // Keep the points and try again on the next flush.
    } finally {
      flushing.current = false;
    }
  }, [tripId, options, refresh]);

  // GPS while the trip is active and this page is open.
  useEffect(() => {
    if (!tripActive) return;
    if (!("geolocation" in navigator)) { setGpsNote("This device can't share its location."); return; }
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        const point = { lat: p.coords.latitude, lng: p.coords.longitude };
        setPosition(point);
        setPath((prev) => [...prev, point].slice(-2000));
        setGpsNote(null);
        // Keep one point every few seconds; watchPosition can fire every second.
        if (p.timestamp - lastBufferedAt.current < POINT_EVERY_MS) return;
        lastBufferedAt.current = p.timestamp;
        buffer.current = [...buffer.current, { ...point, accuracy: p.coords.accuracy, speed: p.coords.speed, at: new Date(p.timestamp).toISOString() }].slice(-MAX_BUFFER);
      },
      () => setGpsNote("Location is off. Allow location access so the trip can be tracked."),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 },
    );
    const timer = window.setInterval(() => void flush(), FLUSH_MS);
    return () => { navigator.geolocation.clearWatch(watch); window.clearInterval(timer); void flush(); };
  }, [tripActive, flush]);

  const run = async (label: string, fn: () => Promise<Movement | void>) => {
    setBusy(true);
    try {
      const next = await fn();
      if (next) setTrip(["active", "paused"].includes(next.status) ? next : null);
      return true;
    } catch (error) {
      toast({ title: label, description: movementErrorMessage(error, "Please try again."), variant: "destructive" });
      return false;
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => { setLiveTrip({ trip, position, path, gpsNote }); }, [trip, position, path, gpsNote]);
  useEffect(() => () => setLiveTrip({ trip: null, ended: null, position: null, path: [] }), []);

  const elapsed = trip ? minutesSince(trip.startedAt, now) : 0;
  const [footer, setFooter] = useState<ReactNode>(null);

  if (unavailable) return null;
  return (
    <>
      {trip && !panel.isOpen && (
        <button type="button" onClick={panel.open}
          className="fixed bottom-20 right-4 z-40 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#003839] px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg hover:bg-[#00494a] sm:right-8">
          <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", trip.status === "active" ? "animate-pulse bg-[#3fe0a0]" : "bg-[#ffd27a]")} />
          {trip.status === "active" ? "Trip in progress" : "Trip paused"} · {formatDurationMinutes(elapsed)}
        </button>
      )}
      <SidePanel open={panel.isOpen} onOpenChange={(open) => { if (!open) { setEnding(false); panel.close(); } }} busy={busy}
        title={trip ? (ending ? "End trip" : "Trip in progress") : "Start a trip"}
        description="Clients are shown by reference number only." footer={footer}>
        {!loaded ? <div className={PANEL_BODY}><p className={SUB}>Loading…</p></div>
          : !options ? <div className={PANEL_BODY}><p role="alert" className="text-sm text-[#b42318]">The trip tracker couldn't load. Try again later.</p></div>
          : !options.noticeAcknowledged ? (
            <NoticeBody onFooter={setFooter} busy={busy} onAccept={() => run("Couldn't save", async () => {
              await movementsApi.acknowledgeNotice();
              setOptions((o) => { const next = o ? { ...o, noticeAcknowledged: true } : o; optionsRef.current = next; return next; });
            })} />
          ) : !trip ? (
            <StartBody options={options} busy={busy} onFooter={setFooter} onStart={(input) => run("Trip not started", async () => {
              const fix = await currentPosition();
              const started = await movementsApi.start({ ...input, position: fix ? { lat: fix.coords.latitude, lng: fix.coords.longitude, accuracy: fix.coords.accuracy } : null });
              if (fix) { const p = { lat: fix.coords.latitude, lng: fix.coords.longitude }; setPosition(p); setPath([p]); }
              setLiveTrip({ ended: null });
              toast({ title: "Trip started", description: "The client's family can see the trip in their portal." });
              return started;
            })} />
          ) : ending ? (
            <EndBody trip={trip} options={options} busy={busy} onFooter={setFooter} onBack={() => setEnding(false)} onEnd={(input) => run("Trip not ended", async () => {
              await flush();
              const ended = await movementsApi.end(trip.id, input);
              setEnding(false);
              setPath([]);
              setLiveTrip({ ended });
              toast({ title: "Trip ended", description: "The trip report is attached to the shift's notes." });
              panel.close();
              return ended;
            })} />
          ) : (
            <LiveBody trip={trip} options={options} busy={busy} elapsed={elapsed} position={position} path={path} gpsNote={gpsNote} onFooter={setFooter}
              onPause={() => run("Couldn't pause", async () => { await flush(); return movementsApi.pause(trip.id); })}
              onResume={() => run("Couldn't resume", () => movementsApi.resume(trip.id))}
              onDropOff={(clientId) => run("Couldn't drop off", () => movementsApi.dropOff(trip.id, clientId))}
              onCancel={() => {
                if (!window.confirm("Cancel this trip? It will be discarded, with no report.")) return;
                void run("Couldn't cancel", async () => { await movementsApi.cancel(trip.id); setTrip(null); setPath([]); panel.close(); });
              }}
              onEnd={() => setEnding(true)} />
          )}
      </SidePanel>
    </>
  );
}

function useFooter(onFooter: (node: ReactNode) => void, node: ReactNode, deps: unknown[]) {
  useEffect(() => { onFooter(node); }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onFooter(null), [onFooter]);
}

/** N.J.S.A. 34:6B-22: staff are told in writing before their location is tracked. */
function NoticeBody({ busy, onAccept, onFooter }: { busy: boolean; onAccept: () => void; onFooter: (node: ReactNode) => void }) {
  useFooter(onFooter, (
    <div className="flex justify-end"><button type="button" className={PRIMARY} disabled={busy} onClick={onAccept}><ShieldCheck aria-hidden="true" className="h-4 w-4" />I have read this notice</button></div>
  ), [busy]);
  return (
    <div className={PANEL_BODY}>
      <div className="rounded-[12px] bg-[#f5f8f8] p-4 text-[14px] leading-6 text-[#10141a] dark:bg-white/5 dark:text-[#e6eef0]">
        <p className="font-semibold">Location tracking notice</p>
        <p className="mt-2">When you start a trip with a client, your agency records the location of this device until you end the trip. The location is used to show the trip to the agency and to the client's family, and to write the trip report on your shift.</p>
        <p className="mt-2">Location is recorded only during a trip you start, never at other times. Trip routes are deleted 90 days after the trip ends.</p>
        <p className="mt-2">New Jersey law requires your employer to tell you this before tracking. Your agency keeps a record that you read this notice.</p>
      </div>
    </div>
  );
}

function StartBody({ options, busy, onStart, onFooter }: {
  options: MovementOptions;
  busy: boolean;
  onStart: (input: { clientIds: string[]; purposeCode: string; purposeNote?: string; destination?: { name: string; address?: string | null } | null; expectedReturnAt?: string | null }) => void;
  onFooter: (node: ReactNode) => void;
}) {
  const [eligible, setEligible] = useState<EligibleClient[] | null>(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [purpose, setPurpose] = useState("");
  const [purposeNote, setPurposeNote] = useState("");
  const [destination, setDestination] = useState("");
  const [address, setAddress] = useState<string | null>(null);
  const [returnBy, setReturnBy] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    movementsApi.eligible(controller.signal)
      .then((list) => { setEligible(list); if (list.length === 1) setPicked(new Set([list[0].clientId])); })
      .catch((err) => { if (!controller.signal.aborted) setError(movementErrorMessage(err, "Couldn't load your clients.")); });
    return () => controller.abort();
  }, []);

  const returnAt = returnBy ? todayAt(returnBy) : null;
  const returnInvalid = !!returnBy && !returnAt;
  const valid = picked.size > 0 && !!purpose && (purpose !== "other" || purposeNote.trim().length > 0) && !returnInvalid;
  const submit = () => valid && onStart({
    clientIds: [...picked],
    purposeCode: purpose,
    ...(purposeNote.trim() ? { purposeNote: purposeNote.trim() } : {}),
    destination: destination.trim() ? { name: destination.trim(), address } : null,
    expectedReturnAt: returnAt,
  });
  useFooter(onFooter, (
    <div className="flex items-center justify-between gap-3">
      <p className={SUB}>Keep this page open during the trip.</p>
      <button type="button" className={PRIMARY} disabled={!valid || busy} onClick={submit}><Navigation aria-hidden="true" className="h-4 w-4" />Start trip</button>
    </div>
  ), [valid, busy, picked, purpose, purposeNote, destination, address, returnAt]);

  return (
    <div className={PANEL_BODY}>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">Who is going?</legend>
        {error && <p role="alert" className="text-sm text-[#b42318]">{error}</p>}
        {!eligible && !error && <p className={SUB}>Loading your clients…</p>}
        {eligible && !eligible.length && (
          <p className={`rounded-[12px] border border-[#e8edef] px-4 py-4 dark:border-white/10 ${SUB}`}>
            No clients are signed in with you right now. Clock in, sign the client in, or mark them present on the program sheet first.
          </p>
        )}
        {eligible?.map((c) => (
          <label key={c.clientId} className="flex cursor-pointer items-center gap-3 rounded-[12px] border border-[#e8edef] px-3 py-2.5 dark:border-white/10">
            <input type="checkbox" className="h-4 w-4 accent-[#003839]" checked={picked.has(c.clientId)} disabled={busy || (!picked.has(c.clientId) && picked.size >= options.limits.maxClients)}
              onChange={() => setPicked((prev) => { const next = new Set(prev); if (next.has(c.clientId)) next.delete(c.clientId); else next.add(c.clientId); return next; })} />
            <span className="flex flex-col">
              <span className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Client {c.clientRef}</span>
              <span className={SUB}>{c.programLabel || "Shift"} · signed in</span>
            </span>
          </label>
        ))}
      </fieldset>
      <label className={LABEL}>Purpose
        <select className={cn(FIELD, "cursor-pointer")} value={purpose} disabled={busy} onChange={(e) => setPurpose(e.target.value)}>
          <option value="">Choose a purpose</option>
          {options.purposes.map((p) => <option key={p.code} value={p.code}>{p.label}</option>)}
        </select>
      </label>
      {purpose === "other" && (
        <label className={LABEL}>What is the trip for?
          <input className={FIELD} value={purposeNote} maxLength={200} disabled={busy} onChange={(e) => setPurposeNote(e.target.value)} />
        </label>
      )}
      <div className={LABEL}>
        <span>Destination (optional)</span>
        <PlaceSearchInput value={destination} placeholder="Search for a place" onChange={(name) => { setDestination(name); setAddress(null); }}
          onPick={(place) => { setDestination(place.name); setAddress(place.address?.address || null); }} />
      </div>
      <label className={LABEL}>Expected back by (optional)
        <input type="time" className={cn(FIELD, "max-w-[180px]")} value={returnBy} disabled={busy} onChange={(e) => setReturnBy(e.target.value)} aria-invalid={returnInvalid} />
        {returnInvalid && <span className="text-[12px] text-[#b42318]">Pick a time later today.</span>}
        <span className={SUB}>Your agency is told if the trip runs 30 minutes past this time.</span>
      </label>
    </div>
  );
}

function LiveBody({ trip, options, busy, elapsed, position, path, gpsNote, onPause, onResume, onDropOff, onCancel, onEnd, onFooter }: {
  trip: Movement;
  options: MovementOptions;
  busy: boolean;
  elapsed: number;
  position: LatLng | null;
  path: LatLng[];
  gpsNote: string | null;
  onPause: () => void;
  onResume: () => void;
  onDropOff: (clientId: string) => void;
  onCancel: () => void;
  onEnd: () => void;
  onFooter: (node: ReactNode) => void;
}) {
  const paused = trip.status === "paused";
  const canCancel = minutesSince(trip.startedAt) < options.limits.cancelWindowMinutes;
  const onTrip = trip.clients.filter((c) => !c.droppedOffAt);
  useFooter(onFooter, (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex gap-2">
        {paused
          ? <button type="button" className={BUTTON} disabled={busy} onClick={onResume}><Play aria-hidden="true" className="h-4 w-4" />Resume</button>
          : <button type="button" className={BUTTON} disabled={busy} onClick={onPause}><Pause aria-hidden="true" className="h-4 w-4" />Pause</button>}
        {canCancel && <button type="button" className={BUTTON} disabled={busy} onClick={onCancel}>Cancel trip</button>}
      </div>
      <button type="button" className={DANGER} disabled={busy} onClick={onEnd}>End trip</button>
    </div>
  ), [paused, busy, canCancel]);
  return (
    <div className={PANEL_BODY}>
      <div className="grid grid-cols-3 gap-2 rounded-[12px] bg-[#f5f8f8] p-3 text-center dark:bg-white/5">
        <div><p className={SUB}>Time</p><p className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">{formatDurationMinutes(elapsed)}</p></div>
        <div><p className={SUB}>Distance</p><p className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">{formatMiles(trip.distanceMeters)}</p></div>
        <div><p className={SUB}>Status</p><p className={cn("text-[16px] font-semibold", paused ? "text-[#8a5a00] dark:text-[#ffd27a]" : "text-[#0f7a43] dark:text-[#7fe0aa]")}>{paused ? "Paused" : "Tracking"}</p></div>
      </div>
      <p className="flex items-center gap-1.5 text-[14px] text-[#10141a] dark:text-[#f4f6f7]">
        <RouteIcon aria-hidden="true" className="h-4 w-4 text-[#0b5c5d]" />{trip.purposeLabel}
        {trip.destination?.name ? <><span aria-hidden="true">·</span><MapPin aria-hidden="true" className="h-4 w-4 text-[#0b5c5d]" />{trip.destination.name}</> : null}
      </p>
      <MileageMap position={position} path={path} live={!paused} locationNote={gpsNote} className="h-[220px] overflow-hidden rounded-[12px]" />
      <p className={SUB}>Keep this page open: location is sent from this device while the trip runs.{paused ? " Paused: no location is recorded." : ""}</p>
      <ul aria-label="Clients on this trip" className="flex flex-col gap-2">
        {trip.clients.map((c) => (
          <li key={c.clientId} className="flex items-center justify-between gap-2 rounded-[12px] border border-[#e8edef] px-3 py-2.5 dark:border-white/10">
            <span className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Client {c.clientRef}</span>
            {c.droppedOffAt
              ? <span className={SUB}>Dropped off</span>
              : onTrip.length > 1 && <button type="button" className={BUTTON} disabled={busy} onClick={() => onDropOff(c.clientId)}>Drop off</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function EndBody({ trip, options, busy, onBack, onEnd, onFooter }: {
  trip: Movement;
  options: MovementOptions;
  busy: boolean;
  onBack: () => void;
  onEnd: (input: { clientsConfirmed: string[]; servicesDone: string[]; notes: string }) => void;
  onFooter: (node: ReactNode) => void;
}) {
  const [confirmed, setConfirmed] = useState<Set<string>>(() => new Set(trip.clients.map((c) => c.clientId)));
  const [services, setServices] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState("");
  const valid = confirmed.size > 0;
  const toggle = (set: Set<string>, value: string) => { const next = new Set(set); if (next.has(value)) next.delete(value); else next.add(value); return next; };
  useFooter(onFooter, (
    <div className="flex items-center justify-between gap-2">
      <button type="button" className={BUTTON} disabled={busy} onClick={onBack}>Back</button>
      <button type="button" className={PRIMARY} disabled={!valid || busy} onClick={() => onEnd({ clientsConfirmed: [...confirmed], servicesDone: [...services], notes: notes.trim() })}>Submit and end trip</button>
    </div>
  ), [valid, busy, confirmed, services, notes]);
  const clientsLabel = useMemo(() => `${trip.clients.length} client${trip.clients.length === 1 ? "" : "s"}`, [trip.clients.length]);
  return (
    <div className={PANEL_BODY}>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">Confirm who was with you ({clientsLabel})</legend>
        {trip.clients.map((c) => (
          <label key={c.clientId} className="flex cursor-pointer items-center gap-3 rounded-[12px] border border-[#e8edef] px-3 py-2.5 dark:border-white/10">
            <input type="checkbox" className="h-4 w-4 accent-[#003839]" checked={confirmed.has(c.clientId)} disabled={busy} onChange={() => setConfirmed((s) => toggle(s, c.clientId))} />
            <span className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Client {c.clientRef}</span>
            {c.droppedOffAt && <span className={SUB}>· dropped off</span>}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">Services provided</legend>
        <div className="flex flex-wrap gap-2">
          {options.servicesDone.map((s) => {
            const on = services.has(s.code);
            return (
              <label key={s.code} className={cn(CHIP, on ? "border-[#003839] bg-[#003839] text-white" : "border-[#e3e8ea] text-[#10141a] dark:border-white/10 dark:text-[#f4f6f7]")}>
                <input type="checkbox" className="sr-only" checked={on} disabled={busy} onChange={() => setServices((set) => toggle(set, s.code))} />{s.label}
              </label>
            );
          })}
        </div>
      </fieldset>
      <label className={LABEL}>Notes (optional)
        <textarea className={cn(FIELD, "h-28 py-2")} value={notes} maxLength={2000} disabled={busy} onChange={(e) => setNotes(e.target.value)} placeholder="What happened on the trip" />
      </label>
      <p className={SUB}>The trip report (route, time, distance, services and notes) is attached to each client's shift notes.</p>
    </div>
  );
}

export default MovementTracker;
