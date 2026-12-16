import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDown, LogOut, MapPin, Navigation, Pause, Play, Route as RouteIcon, Search, ShieldCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Switch } from "@/components/ui/switch";
import { PANEL_BODY, SidePanel } from "@/pages/userPanel/records/RecordsKit";
import MileageMap from "@/pages/userPanel/mileage/components/MileageMap";
import { PlaceSearchInput } from "@/components/ci/PlaceSearchInput";
import { cn } from "@/lib/utils";
import { APP_TIME_ZONE } from "@/lib/shift-time";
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
const SWITCH_TRACK = "dark:data-[state=unchecked]:bg-white/15";
const SUMMARY_CARD = "overflow-hidden rounded-[14px] border border-[#e8edef] bg-[#f5f8f8] dark:border-white/10 dark:bg-white/5";
const SUMMARY_HEADER = "flex items-center gap-3 p-3";
const SUMMARY_TOGGLE = "flex h-11 w-full cursor-pointer items-center justify-between border-t border-[#e8edef] px-3 text-[13px] font-semibold text-[#007679] transition-colors hover:bg-black/[0.02] dark:border-white/10 dark:text-[#5fd0cd] dark:hover:bg-white/[0.03]";
const SUMMARY_BODY = "border-t border-[#e8edef] bg-white dark:border-white/10 dark:bg-[#1b232b]";

const FLUSH_MS = 20000;
const MAX_BUFFER = 500;
const POINT_EVERY_MS = 5000;

type LatLng = { lat: number; lng: number };

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const safeDomId = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, (ch) => `_${ch.charCodeAt(0).toString(16)}_`);

function badgeInitials(clientRef: string): string {
  return clientRef.trim().slice(0, 2).toUpperCase() || "?";
}

function matchesClientQuery(clientRef: string, query: string): boolean {
  const needle = query.trim().toLowerCase().replace(/^client\s*/, "").trim();
  return !needle || clientRef.toLowerCase().includes(needle);
}

function formatDropOffTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: APP_TIME_ZONE });
}

function latestDropOffTime(clients: Movement["clients"]): string | null {
  let latestMs = -Infinity;
  let latestIso: string | null = null;
  for (const client of clients) {
    if (!client.droppedOffAt) continue;
    const ms = new Date(client.droppedOffAt).getTime();
    if (!Number.isNaN(ms) && ms > latestMs) {
      latestMs = ms;
      latestIso = client.droppedOffAt;
    }
  }
  return formatDropOffTime(latestIso);
}

function ClientBadgeStack({ refs }: { refs: string[] }) {
  if (!refs.length) {
    return (
      <span className="flex shrink-0 items-center py-0.5 pl-0.5" aria-hidden="true">
        <span className="h-[30px] w-[30px] rounded-full border-[1.5px] border-dashed border-[#6f7d84] dark:border-[#8f9aa0]" />
      </span>
    );
  }
  const visible = refs.slice(0, 4);
  const overflow = refs.length - visible.length;
  return (
    <span className="flex shrink-0 items-center py-0.5 pl-0.5" aria-hidden="true">
      {visible.map((ref, idx) => (
        <span
          key={`${ref}-${idx}`}
          className={cn(
            "inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border-2 border-white bg-[#e3f3f3] text-[10.5px] font-bold leading-none tracking-[0.02em] text-[#0b5c5d] dark:border-[#1b232b] dark:bg-[#173a40] dark:text-[#8de6e2]",
            idx > 0 && "-ml-[9px]",
          )}
        >
          {badgeInitials(ref)}
        </span>
      ))}
      {overflow > 0 && (
        <span className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border-2 border-white bg-[#eef1f2] text-[10.5px] font-bold leading-none tracking-[0.02em] text-[#3d4a50] -ml-[9px] dark:border-[#1b232b] dark:bg-[#323940] dark:text-[#c9d3d6]">
          +{overflow}
        </span>
      )}
    </span>
  );
}

function ClientRowBadge({ clientRef }: { clientRef: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#e3f3f3] text-[12px] font-bold leading-none tracking-[0.02em] text-[#0b5c5d] dark:bg-[#00b3ad]/15 dark:text-[#8de6e2]"
    >
      {badgeInitials(clientRef)}
    </span>
  );
}

function ClientSearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="mx-2.5 mb-1 mt-2.5 flex h-10 items-center gap-2 rounded-[9px] border border-[#e8edef] bg-[#f5f8f8] px-2.5 text-[#5d6b73] focus-within:border-[#007679] focus-within:ring-2 focus-within:ring-[#007679]/20 dark:border-white/10 dark:bg-white/5 dark:text-[#9aa4a8]">
      <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Find a client ref, e.g. NYQ"
        aria-label="Find a client by reference"
        className="h-full min-w-0 flex-1 bg-transparent text-[14px] text-[#10141a] outline-none placeholder:text-[#6f7d84] dark:text-[#f4f6f7] dark:placeholder:text-[#8f9aa0]"
      />
    </label>
  );
}

function AllSwitchControl({
  id,
  checked,
  disabled,
  onCheckedChange,
}: {
  id: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: () => void;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 text-[12.5px] font-semibold text-[#5d6b73] dark:text-[#9aa4a8]",
        disabled && "cursor-not-allowed",
      )}
    >
      <span className={cn(disabled && "opacity-50")}>All</span>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        className={SWITCH_TRACK}
      />
    </label>
  );
}

function SummaryToggleButton({
  expanded,
  label,
  onToggle,
}: {
  expanded: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      onClick={onToggle}
      className={SUMMARY_TOGGLE}
    >
      <span>{label}</span>
      <ChevronDown
        aria-hidden="true"
        className={cn("h-4 w-4 shrink-0 transition-transform duration-150", expanded && "rotate-180")}
      />
    </button>
  );
}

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
      <SidePanel wide open={panel.isOpen} onOpenChange={(open) => { if (!open) { setEnding(false); panel.close(); } }} busy={busy}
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
            <EndBody key={trip.id} trip={trip} options={options} busy={busy} onFooter={setFooter} onBack={() => setEnding(false)} onEnd={(input) => run("Trip not ended", async () => {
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
            <LiveBody key={trip.id} trip={trip} options={options} busy={busy} elapsed={elapsed} position={position} path={path} gpsNote={gpsNote} onFooter={setFooter}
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
  const idPrefix = useId();
  const [eligible, setEligible] = useState<EligibleClient[] | null>(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [expandedOverride, setExpandedOverride] = useState<boolean | null>(null);
  const [query, setQuery] = useState("");
  const [flashClientId, setFlashClientId] = useState<string | null>(null);
  const [limitMessage, setLimitMessage] = useState("");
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

  const maxClients = options.limits.maxClients;
  const total = eligible?.length ?? 0;
  const pickedCount = picked.size;
  const capTarget = Math.min(total, maxClients);
  const allSelected = capTarget > 0 && pickedCount >= capTarget;
  const expanded = total <= 3 ? true : (expandedOverride ?? total <= 6);

  const pickedRefs = useMemo(
    () => (eligible ?? []).filter((c) => picked.has(c.clientId)).map((c) => c.clientRef),
    [eligible, picked],
  );
  const filteredEligible = useMemo(
    () => (eligible ?? []).filter((c) => matchesClientQuery(c.clientRef, query)),
    [eligible, query],
  );

  const warningText = limitMessage
    || (total > maxClients && pickedCount >= maxClients
      ? `Trip limit reached: ${maxClients} of ${total} going. Turn someone off to swap.`
      : "");

  const handleToggleAll = () => {
    if (busy || !eligible || !eligible.length) return;
    setFlashClientId(null);
    setLimitMessage("");
    if (picked.size >= capTarget) {
      setPicked(new Set());
      return;
    }
    const next = new Set(picked);
    for (const c of eligible) {
      if (next.size >= capTarget) break;
      next.add(c.clientId);
    }
    setPicked(next);
    if (total > maxClients) {
      const remaining = total - maxClients;
      setLimitMessage(
        `Selected ${maxClients}, the trip limit. ${remaining === 1 ? "1 client stays" : `${remaining} clients stay`} behind — turn one off to swap.`,
      );
    }
  };

  const handleToggleClient = (client: EligibleClient) => {
    if (busy) return;
    if (picked.has(client.clientId)) {
      setFlashClientId(null);
      setLimitMessage("");
      setPicked((prev) => {
        const next = new Set(prev);
        next.delete(client.clientId);
        return next;
      });
    } else if (picked.size >= maxClients) {
      setFlashClientId(client.clientId);
      setLimitMessage(`Trip limit is ${maxClients}. Turn someone off to add Client ${client.clientRef}.`);
    } else {
      setFlashClientId(null);
      setLimitMessage("");
      setPicked((prev) => {
        const next = new Set(prev);
        next.add(client.clientId);
        return next;
      });
    }
  };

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
        <legend className="mb-1 text-[13px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Who is going?</legend>
        {error && <p role="alert" className="text-sm text-[#b42318]">{error}</p>}
        {!eligible && !error && <p className={SUB}>Loading your clients…</p>}
        {eligible && !eligible.length && (
          <p className={`rounded-[12px] border border-[#e8edef] px-4 py-4 dark:border-white/10 ${SUB}`}>
            No clients are signed in with you right now. Clock in, sign the client in, or mark them present on the program sheet first.
          </p>
        )}
        {eligible && eligible.length > 0 && (
          <div className={SUMMARY_CARD}>
            <div className={SUMMARY_HEADER}>
              <ClientBadgeStack refs={pickedRefs} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-bold leading-snug text-[#10141a] dark:text-[#f4f6f7]">
                  {pickedCount ? `${plural(pickedCount, "client")} going` : "Nobody selected yet"}
                </span>
                <span
                  role="status"
                  aria-live="polite"
                  className={cn(
                    "text-[12.5px] leading-snug",
                    warningText ? "font-semibold text-[#a15c00] dark:text-[#f7c46b]" : "text-[#5d6b73] dark:text-[#9aa4a8]",
                  )}
                >
                  {warningText || `of ${total} signed in${total > maxClients ? ` · limit ${maxClients}` : ""}`}
                </span>
              </div>
              <AllSwitchControl
                id={`${idPrefix}-start-all`}
                checked={allSelected}
                disabled={busy}
                onCheckedChange={handleToggleAll}
              />
            </div>
            {total > 3 && (
              <SummaryToggleButton
                expanded={expanded}
                label={expanded ? "Hide list" : `Choose clients (${total})`}
                onToggle={() => setExpandedOverride(!expanded)}
              />
            )}
            {expanded && (
              <div className={SUMMARY_BODY}>
                {total > 6 && <ClientSearchBox value={query} onChange={setQuery} />}
                <div className={cn("divide-y divide-[#edf1f2] overflow-y-auto dark:divide-white/10", total > 6 && "max-h-[288px]")}>
                  {filteredEligible.length > 0 ? filteredEligible.map((c) => {
                    const on = picked.has(c.clientId);
                    const atLimit = picked.size >= maxClients && !on;
                    const fl = flashClientId === c.clientId;
                    const key = safeDomId(c.clientId);
                    const switchId = `${idPrefix}-start-${key}`;
                    const titleId = `${idPrefix}-start-title-${key}`;
                    const warnId = `${idPrefix}-start-warn-${key}`;
                    return (
                      <label
                        key={c.clientId}
                        htmlFor={switchId}
                        className={cn(
                          "flex min-h-[48px] cursor-pointer items-center gap-3 px-3 py-1.5 transition-colors has-[:focus-visible]:bg-[#f3f5f6] dark:has-[:focus-visible]:bg-white/5",
                          fl ? "bg-[#fff4e0] dark:bg-[#e8a33d]/15" : "hover:bg-[#f3f5f6] dark:hover:bg-white/5",
                          busy && "cursor-not-allowed",
                        )}
                      >
                        <ClientRowBadge clientRef={c.clientRef} />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span id={titleId} className="truncate text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                            Client {c.clientRef}
                          </span>
                          {fl && (
                            <span id={warnId} className="text-[12.5px] font-semibold text-[#a15c00] dark:text-[#f7c46b]">
                              Limit reached — turn someone off
                            </span>
                          )}
                        </span>
                        {!fl && (
                          <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[#eef1f2] px-2.5 py-0.5 text-[12px] font-semibold text-[#3d4a50] dark:bg-white/10 dark:text-[#c9d3d6]">
                            {c.programLabel || "Shift"}
                          </span>
                        )}
                        <Switch
                          id={switchId}
                          checked={on}
                          disabled={busy}
                          aria-disabled={atLimit || undefined}
                          onCheckedChange={() => handleToggleClient(c)}
                          aria-labelledby={titleId}
                          aria-describedby={fl ? warnId : undefined}
                          className={SWITCH_TRACK}
                        />
                      </label>
                    );
                  }) : (
                    <p className="px-3.5 py-4 text-center text-[13px] text-[#5d6b73] dark:text-[#9aa4a8]">
                      No client matches “{query}”.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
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
  const idPrefix = useId();
  const onTabRef = useRef<HTMLButtonElement>(null);
  const droppedTabRef = useRef<HTMLButtonElement>(null);
  const [expandedOverride, setExpandedOverride] = useState<boolean | null>(null);
  const [tab, setTab] = useState<"on" | "dropped">("on");
  const [query, setQuery] = useState("");
  const onTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let next: "on" | "dropped" | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") next = tab === "on" ? "dropped" : "on";
    else if (e.key === "Home") next = "on";
    else if (e.key === "End") next = "dropped";
    if (!next) return;
    e.preventDefault();
    setTab(next);
    (next === "on" ? onTabRef : droppedTabRef).current?.focus();
  };
  const paused = trip.status === "paused";
  const canCancel = minutesSince(trip.startedAt) < options.limits.cancelWindowMinutes;
  const total = trip.clients.length;
  const expanded = total <= 3 ? true : (expandedOverride ?? total <= 6);
  const onTrip = useMemo(() => trip.clients.filter((c) => !c.droppedOffAt), [trip.clients]);
  const dropped = useMemo(() => trip.clients.filter((c) => !!c.droppedOffAt), [trip.clients]);
  const latestDrop = useMemo(() => latestDropOffTime(dropped), [dropped]);
  const visibleClients = useMemo(
    () => (tab === "on" ? onTrip : dropped).filter((c) => matchesClientQuery(c.clientRef, query)),
    [tab, onTrip, dropped, query],
  );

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
      <section aria-label="Clients on this trip" className={SUMMARY_CARD}>
        <div className={SUMMARY_HEADER}>
          <ClientBadgeStack refs={onTrip.map((c) => c.clientRef)} />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-bold leading-snug text-[#10141a] dark:text-[#f4f6f7]">
              {onTrip.length} on trip
            </span>
            <span className="text-[12.5px] leading-snug text-[#5d6b73] dark:text-[#9aa4a8]">
              {dropped.length
                ? `${dropped.length} dropped off${latestDrop ? ` · last at ${latestDrop}` : ""}`
                : "Nobody dropped off yet"}
            </span>
          </div>
        </div>
        {total > 3 && (
          <SummaryToggleButton
            expanded={expanded}
            label={expanded ? "Hide drop-offs" : "Manage drop-offs"}
            onToggle={() => setExpandedOverride(!expanded)}
          />
        )}
        {expanded && (
          <div className={SUMMARY_BODY}>
            <div role="tablist" aria-label="Trip clients" onKeyDown={onTabKeyDown} className="mx-2.5 mb-1 mt-2.5 grid grid-cols-2 rounded-[10px] border border-[#e8edef] bg-[#f5f8f8] p-[3px] dark:border-white/10 dark:bg-white/5">
              <button
                ref={onTabRef}
                id={`${idPrefix}-tab-on`}
                type="button"
                role="tab"
                tabIndex={tab === "on" ? 0 : -1}
                aria-selected={tab === "on"}
                aria-controls={`${idPrefix}-panel`}
                onClick={() => setTab("on")}
                className={cn(
                  "h-9 cursor-pointer rounded-[8px] text-[13px] font-semibold transition-colors",
                  tab === "on"
                    ? "bg-white text-[#10141a] shadow-[0_1px_3px_rgba(0,0,0,0.12)] dark:bg-[#1b232b] dark:text-[#f4f6f7]"
                    : "text-[#5d6b73] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:text-[#f4f6f7]",
                )}
              >
                On trip ({onTrip.length})
              </button>
              <button
                ref={droppedTabRef}
                id={`${idPrefix}-tab-dropped`}
                type="button"
                role="tab"
                tabIndex={tab === "dropped" ? 0 : -1}
                aria-selected={tab === "dropped"}
                aria-controls={`${idPrefix}-panel`}
                onClick={() => setTab("dropped")}
                className={cn(
                  "h-9 cursor-pointer rounded-[8px] text-[13px] font-semibold transition-colors",
                  tab === "dropped"
                    ? "bg-white text-[#10141a] shadow-[0_1px_3px_rgba(0,0,0,0.12)] dark:bg-[#1b232b] dark:text-[#f4f6f7]"
                    : "text-[#5d6b73] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:text-[#f4f6f7]",
                )}
              >
                Dropped off ({dropped.length})
              </button>
            </div>
            {total > 6 && <ClientSearchBox value={query} onChange={setQuery} />}
            <div
              id={`${idPrefix}-panel`}
              role="tabpanel"
              tabIndex={0}
              aria-labelledby={tab === "on" ? `${idPrefix}-tab-on` : `${idPrefix}-tab-dropped`}
              className={cn(
                "overflow-y-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#007679]/40",
                total > 6 && "max-h-[264px]",
              )}
            >
              {visibleClients.length > 0 ? (
                <ul className="divide-y divide-[#edf1f2] dark:divide-white/10">
                  {visibleClients.map((c) => {
                    if (tab === "on") {
                      return (
                        <li key={c.clientId} className="flex min-h-[48px] items-center gap-3 px-3 py-1.5">
                          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#20a35c] shadow-[0_0_0_4px_#e6f6ed] dark:shadow-[0_0_0_4px_rgba(32,163,92,0.15)]" />
                          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                            Client {c.clientRef}
                          </span>
                          {onTrip.length > 1 ? (
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Drop off Client ${c.clientRef}`}
                              onClick={() => onDropOff(c.clientId)}
                              className="relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e3e8ea] bg-white px-3.5 text-[13px] font-semibold text-[#10141a] transition-colors after:absolute after:-inset-1 after:content-[''] hover:border-[#00b3ad] hover:text-[#007679] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-[#1b232b] dark:text-[#f4f6f7] dark:hover:border-[#00b3ad] dark:hover:text-[#5fd0cd]"
                            >
                              <LogOut aria-hidden="true" className="h-[15px] w-[15px]" />
                              Drop off
                            </button>
                          ) : (
                            <span className="max-w-[140px] text-right text-[12px] leading-snug text-[#5d6b73] dark:text-[#9aa4a8]">
                              Last on trip — end the trip to finish
                            </span>
                          )}
                        </li>
                      );
                    }
                    const dropTime = formatDropOffTime(c.droppedOffAt);
                    return (
                      <li key={c.clientId} className="flex min-h-[48px] items-center gap-3 px-3 py-1.5">
                        <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#6f7d84] shadow-[0_0_0_4px_#eef1f2] dark:bg-[#8f9aa0] dark:shadow-[0_0_0_4px_rgba(255,255,255,0.10)]" />
                        <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-[#5d6b73] dark:text-[#9aa4a8]">
                          Client {c.clientRef}
                        </span>
                        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[#eef1f2] px-2.5 py-0.5 text-[12px] font-semibold text-[#3d4a50] dark:bg-white/10 dark:text-[#c9d3d6]">
                          {dropTime ?? "Dropped off"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="px-3.5 py-4 text-center text-[13px] text-[#5d6b73] dark:text-[#9aa4a8]">
                  {query.trim()
                    ? `No client matches “${query}”.`
                    : tab === "on" ? "Nobody on the trip." : "Nobody dropped off yet."}
                </p>
              )}
            </div>
          </div>
        )}
      </section>
      <MileageMap position={position} path={path} live={!paused} locationNote={gpsNote} className="h-[220px] overflow-hidden rounded-[12px]" />
      <p className={SUB}>Keep this page open: location is sent from this device while the trip runs.{paused ? " Paused: no location is recorded." : ""}</p>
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
  const idPrefix = useId();
  const [confirmed, setConfirmed] = useState<Set<string>>(() => new Set(trip.clients.map((c) => c.clientId)));
  const [expandedOverride, setExpandedOverride] = useState<boolean | null>(null);
  const [query, setQuery] = useState("");
  const [services, setServices] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState("");
  const total = trip.clients.length;
  const confirmedCount = confirmed.size;
  const allConfirmed = total > 0 && confirmedCount === total;
  const expanded = total <= 3 ? true : (expandedOverride ?? total <= 6);
  const valid = confirmedCount > 0;
  const toggle = (set: Set<string>, value: string) => { const next = new Set(set); if (next.has(value)) next.delete(value); else next.add(value); return next; };

  const confirmedRefs = useMemo(
    () => trip.clients.filter((c) => confirmed.has(c.clientId)).map((c) => c.clientRef),
    [trip.clients, confirmed],
  );
  const filteredClients = useMemo(
    () => trip.clients.filter((c) => matchesClientQuery(c.clientRef, query)),
    [trip.clients, query],
  );

  const handleToggleAll = () => {
    if (busy) return;
    setConfirmed(allConfirmed ? new Set() : new Set(trip.clients.map((c) => c.clientId)));
  };

  useFooter(onFooter, (
    <div className="flex items-center justify-between gap-2">
      <button type="button" className={BUTTON} disabled={busy} onClick={onBack}>Back</button>
      <button type="button" className={PRIMARY} disabled={!valid || busy} onClick={() => onEnd({ clientsConfirmed: [...confirmed], servicesDone: [...services], notes: notes.trim() })}>Submit and end trip</button>
    </div>
  ), [valid, busy, confirmed, services, notes]);

  return (
    <div className={PANEL_BODY}>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-[13px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Confirm who was with you</legend>
        <div className={SUMMARY_CARD}>
          <div className={SUMMARY_HEADER}>
            <ClientBadgeStack refs={confirmedRefs} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-[15px] font-bold leading-snug text-[#10141a] dark:text-[#f4f6f7]">
                {confirmedCount} of {total} confirmed
              </span>
              <span
                className={cn(
                  "text-[12.5px] leading-snug",
                  confirmedCount < total
                    ? "font-semibold text-[#a15c00] dark:text-[#f7c46b]"
                    : "text-[#5d6b73] dark:text-[#9aa4a8]",
                )}
              >
                {confirmedCount < total ? `${total - confirmedCount} left off the report` : "Everyone on the trip is confirmed"}
              </span>
            </div>
            <AllSwitchControl
              id={`${idPrefix}-end-all`}
              checked={allConfirmed}
              disabled={busy}
              onCheckedChange={handleToggleAll}
            />
          </div>
          {total > 3 && (
            <SummaryToggleButton
              expanded={expanded}
              label={expanded ? "Hide list" : `Review list (${total})`}
              onToggle={() => setExpandedOverride(!expanded)}
            />
          )}
          {expanded && (
            <div className={SUMMARY_BODY}>
              {total > 6 && <ClientSearchBox value={query} onChange={setQuery} />}
              <div className={cn("divide-y divide-[#edf1f2] overflow-y-auto dark:divide-white/10", total > 6 && "max-h-[264px]")}>
                {filteredClients.length > 0 ? filteredClients.map((c) => {
                  const on = confirmed.has(c.clientId);
                  const dropTime = formatDropOffTime(c.droppedOffAt);
                  const key = safeDomId(c.clientId);
                  const switchId = `${idPrefix}-end-${key}`;
                  const titleId = `${idPrefix}-end-title-${key}`;
                  const subId = `${idPrefix}-end-sub-${key}`;
                  return (
                    <label
                      key={c.clientId}
                      htmlFor={switchId}
                      className={cn(
                        "flex min-h-[48px] cursor-pointer items-center gap-3 px-3 py-1.5 transition-colors hover:bg-[#f3f5f6] has-[:focus-visible]:bg-[#f3f5f6] dark:hover:bg-white/5 dark:has-[:focus-visible]:bg-white/5",
                        busy && "cursor-not-allowed",
                      )}
                    >
                      <ClientRowBadge clientRef={c.clientRef} />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span id={titleId} className="truncate text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                          Client {c.clientRef}
                        </span>
                        {on ? (
                          c.droppedOffAt ? (
                            <span
                              id={subId}
                              className="inline-flex w-fit items-center whitespace-nowrap rounded-full bg-[#e6f6ed] px-2.5 py-0.5 text-[12px] font-semibold text-[#16924f] dark:bg-[#20a35c]/15 dark:text-[#7fd6a3]"
                            >
                              {dropTime ? `Dropped off ${dropTime}` : "Dropped off"}
                            </span>
                          ) : (
                            <span id={subId} className="text-[12.5px] leading-snug text-[#5d6b73] dark:text-[#9aa4a8]">
                              With you to the end
                            </span>
                          )
                        ) : (
                          <span id={subId} className="text-[12.5px] font-semibold leading-snug text-[#a15c00] dark:text-[#f7c46b]">
                            Left off the report
                          </span>
                        )}
                      </span>
                      <Switch
                        id={switchId}
                        checked={on}
                        disabled={busy}
                        onCheckedChange={() => setConfirmed((s) => toggle(s, c.clientId))}
                        aria-labelledby={titleId}
                        aria-describedby={subId}
                        className={SWITCH_TRACK}
                      />
                    </label>
                  );
                }) : (
                  <p className="px-3.5 py-4 text-center text-[13px] text-[#5d6b73] dark:text-[#9aa4a8]">
                    No client matches “{query}”.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
        {confirmedCount === 0 && (
          <p role="alert" className="text-[13px] text-[#b42318] dark:text-[#ff8a80]">
            Confirm at least one client to end the trip.
          </p>
        )}
      </fieldset>
      <div>
        <p id={`${idPrefix}-services-label`} className="mb-2 text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">Services provided</p>
        <div role="group" aria-labelledby={`${idPrefix}-services-label`} className="flex flex-wrap gap-2">
          {options.servicesDone.map((s) => {
            const on = services.has(s.code);
            return (
              <button
                key={s.code}
                type="button"
                aria-pressed={on}
                disabled={busy}
                onClick={() => setServices((set) => toggle(set, s.code))}
                className={cn(
                  CHIP,
                  "transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679]/40 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50",
                  on
                    ? "border-[#003839] bg-[#003839] text-white"
                    : "border-[#e3e8ea] text-[#10141a] hover:bg-[#f3f5f6] dark:border-white/10 dark:text-[#f4f6f7] dark:hover:bg-white/5",
                )}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>
      <label className={LABEL}>Notes (optional)
        <textarea className={cn(FIELD, "h-28 py-2")} value={notes} maxLength={2000} disabled={busy} onChange={(e) => setNotes(e.target.value)} placeholder="What happened on the trip" />
      </label>
      <p className={SUB}>The trip report (route, time, distance, services and notes) is attached to each client's shift notes.</p>
    </div>
  );
}

export default MovementTracker;
