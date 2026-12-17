import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Navigation } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PANEL_BODY, SidePanel, DetailRow } from "@/pages/userPanel/records/RecordsKit";
import MileageMap from "@/pages/userPanel/mileage/components/MileageMap";
import { cn } from "@/lib/utils";
import { viewerTimeZone, zoneAbbreviation } from "@/lib/shift-time";
import {
  movementsApi,
  formatDurationMinutes,
  formatMiles,
  minutesSince,
  movementErrorMessage,
  type Movement,
  type MovementOption,
} from "@/lib/api/movements";

const SMALL = "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[7px] border border-[#dcdfe2] bg-white px-2.5 text-[13px] font-medium text-[#10141a] hover:bg-[#f4f5f6] disabled:opacity-50 dark:border-white/15 dark:bg-transparent dark:text-[#f4f6f7]";
const PRIMARY = "inline-flex h-10 cursor-pointer items-center gap-2 rounded-[8px] bg-[#003839] px-4 text-sm font-semibold text-white hover:bg-[#00494a] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#00a3a7] dark:text-[#06292a]";
const STATUS: Record<string, [string, string]> = {
  active: ["On a trip", "bg-[#e3f6ec] text-[#0f7a43] dark:bg-[#0f3523] dark:text-[#7fe0aa]"],
  paused: ["Paused", "bg-[#fff4d6] text-[#8a5a00] dark:bg-[#3d2f0a] dark:text-[#ffd27a]"],
  ended: ["Ended", "bg-[#eef1f3] text-[#3d4a50] dark:bg-white/10 dark:text-[#c9d3d6]"],
};

const clock = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "—");
const tripMinutes = (m: Movement) => (m.endedAt ? Math.max(0, Math.round((new Date(m.endedAt).getTime() - new Date(m.startedAt).getTime()) / 60000)) : minutesSince(m.startedAt));
// Name maps are keyed by login uid; a trip's employeeId can be an older staff code.
const staffName = (staffNames: Map<string, string>, m: Movement) => (m.employeeUid && staffNames.get(m.employeeUid)) || staffNames.get(m.employeeId) || "Staff";
// The zone as it was on the given time (EST vs EDT), not today.
const zoneLabel = (iso?: string | null) => zoneAbbreviation(iso ? new Date(iso) : new Date(), viewerTimeZone());
const clientNames = (m: Movement) => m.clients.map((c) => c.clientName || c.clientRef).join(", ");

/**
 * Trips (community movement tracker) on a day, for the agency: who went where, for how
 * long, the route and the End Tracker report, which the agency can correct. Also where
 * the agency switches a client's family live location off or on.
 */
export function AgencyTrips({ date, staffNames, openId, onOpenChange }: { date: string; staffNames: Map<string, string>; openId: string | null; onOpenChange: (id: string | null) => void }) {
  const [trips, setTrips] = useState<Movement[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      setTrips(await movementsApi.list({ from: date, to: date }, signal));
      setError("");
    } catch (err) {
      if (!signal?.aborted) { setTrips([]); setError(movementErrorMessage(err, "Couldn't load trips.")); }
    }
  }, [date]);
  useEffect(() => {
    const controller = new AbortController();
    setTrips(null);
    void load(controller.signal);
    const timer = window.setInterval(() => void load(), 60000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [load]);

  return (
    <section aria-labelledby="trips" className="overflow-hidden rounded-[14px] border border-[#e4e7ea] dark:border-white/10">
      <h3 id="trips" className="flex items-center gap-2 border-b border-[#f0f1f3] px-4 py-3 text-sm font-semibold text-[#10141a] dark:border-white/5 dark:text-[#f4f6f7]">
        <Navigation aria-hidden="true" className="h-4 w-4 text-[#0b5c5d]" />Trips
      </h3>
      {error && <p role="alert" className="px-4 py-3 text-sm text-[#b42318]">{error}</p>}
      {trips && !trips.length && !error && <p className="px-4 py-4 text-sm text-[#5b636b] dark:text-[#9aa4a8]">No trips on this day. Staff start a trip from their shift or the program sheet.</p>}
      {!trips && <p className="px-4 py-4 text-sm text-[#5b636b]">Loading…</p>}
      {!!trips?.length && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="bg-[#f7f8f9] text-left text-xs text-[#5b636b] dark:bg-white/5 dark:text-[#9aa4a8]">
                {["Clients", "Staff", "Purpose", `Started (${zoneLabel()})`, "Time", "Distance", "Status", ""].map((h, i) => <th key={i} scope="col" className="px-3 py-2.5 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {trips.map((m) => (
                <tr key={m.id} className="border-t border-[#f0f1f3] dark:border-white/5">
                  <th scope="row" className="px-3 py-2.5 text-left font-medium text-[#10141a] dark:text-[#f4f6f7]">{clientNames(m)}</th>
                  <td className="px-3 py-2.5">{staffName(staffNames, m)}</td>
                  <td className="px-3 py-2.5">{m.purposeLabel}{m.destination?.name ? <>{" "}<span className="block text-xs text-[#5b636b]">to {m.destination.name}</span></> : null}</td>
                  <td className="px-3 py-2.5">{clock(m.startedAt)}</td>
                  <td className="px-3 py-2.5">{formatDurationMinutes(tripMinutes(m))}</td>
                  <td className="px-3 py-2.5">{formatMiles(m.distanceMeters)}</td>
                  <td className="px-3 py-2.5"><span className={cn("rounded-md px-2 py-1 text-xs font-medium", STATUS[m.status]?.[1])}>{m.endedReason === "auto" ? "Ended automatically" : STATUS[m.status]?.[0] ?? m.status}</span></td>
                  <td className="px-3 py-2.5 text-right"><button type="button" className={SMALL} onClick={() => onOpenChange(m.id)}>View</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <TripDrawer id={openId} staffNames={staffNames} onClose={() => onOpenChange(null)} onSaved={() => void load()} />
    </section>
  );
}

function TripDrawer({ id, staffNames, onClose, onSaved }: { id: string | null; staffNames: Map<string, string>; onClose: () => void; onSaved: () => void }) {
  const { toast } = useToast();
  const [trip, setTrip] = useState<Movement | null>(null);
  const [services, setServices] = useState<MovementOption[]>([]);
  const [notes, setNotes] = useState("");
  const [sharing, setSharing] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setTrip(null);
    setError("");
    Promise.all([movementsApi.get(id, { points: true }, controller.signal), movementsApi.options(controller.signal)])
      .then(async ([m, opts]) => {
        setTrip(m);
        setNotes(m.report?.notes || "");
        setServices(opts.servicesDone);
        const entries = await Promise.all(m.clients.map(async (c) => [c.clientId, (await movementsApi.getSharing(c.clientId, controller.signal).catch(() => ({ liveLocation: true }))).liveLocation] as const));
        setSharing(Object.fromEntries(entries));
      })
      .catch((err) => { if (!controller.signal.aborted) setError(movementErrorMessage(err, "Couldn't load the trip.")); });
    return () => controller.abort();
  }, [id]);

  const saveNotes = async () => {
    if (!trip) return;
    setBusy(true);
    try {
      setTrip(await movementsApi.editReport(trip.id, { notes }));
      toast({ title: "Report updated" });
      onSaved();
    } catch (err) {
      toast({ title: "Report not saved", description: movementErrorMessage(err, "Try again."), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };
  const toggleSharing = async (clientId: string, on: boolean) => {
    setBusy(true);
    try {
      const current = await movementsApi.getSharing(clientId);
      await movementsApi.saveSharing(clientId, { ...current, liveLocation: on });
      setSharing((s) => ({ ...s, [clientId]: on }));
    } catch (err) {
      toast({ title: "Not saved", description: movementErrorMessage(err, "Try again."), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const path = (trip?.points || []).map((p) => ({ lat: p.lat, lng: p.lng }));
  const footer: ReactNode = trip?.status === "ended"
    ? <div className="flex justify-end"><button type="button" className={PRIMARY} disabled={busy || notes === (trip.report?.notes || "")} onClick={() => void saveNotes()}>Save report</button></div>
    : null;
  const serviceLabel = (code: string) => services.find((s) => s.code === code)?.label || code;
  return (
    <SidePanel wide open={!!id} onOpenChange={(open) => { if (!open) onClose(); }} busy={busy} title="Trip" description={trip ? `${trip.purposeLabel} · ${clock(trip.startedAt)}` : "Loading…"} footer={footer}>
      <div className={PANEL_BODY}>
        {error && <p role="alert" className="text-sm text-[#b42318]">{error}</p>}
        {trip && (
          <>
            <MileageMap position={trip.status === "ended" ? null : trip.lastPoint} path={path} live={false} emptyNote={trip.status === "ended" && path.length < 2 ? "No route was recorded for this trip." : null} className="h-[240px] overflow-hidden rounded-[12px]" />
            <dl>
              <DetailRow label="Clients">{clientNames(trip)}</DetailRow>
              <DetailRow label="Staff">{staffName(staffNames, trip)}</DetailRow>
              <DetailRow label="Destination">{trip.destination?.name || "Not given"}</DetailRow>
              <DetailRow label="Time">{clock(trip.startedAt)} – {trip.endedAt ? clock(trip.endedAt) : "now"} {zoneLabel(trip.startedAt)} ({formatDurationMinutes(tripMinutes(trip))}, {formatMiles(trip.distanceMeters)})</DetailRow>
              {trip.expectedReturnAt && <DetailRow label="Expected back">{clock(trip.expectedReturnAt)}</DetailRow>}
              {trip.report && <DetailRow label="Services provided">{trip.report.servicesDone.map(serviceLabel).join(", ") || "None picked"}</DetailRow>}
            </dl>
            {trip.status === "ended" && (
              <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">Report notes
                <textarea className="h-28 rounded-[8px] border border-[#e3e8ea] px-3 py-2 text-[14px] dark:border-white/10 dark:bg-[#141b21]" value={notes} maxLength={2000} disabled={busy} onChange={(e) => setNotes(e.target.value)} />
              </label>
            )}
            {trip.status !== "ended" && <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">Family live location</legend>
              {trip.clients.map((c) => (
                <label key={c.clientId} className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-[#e8edef] px-3 py-2 text-[14px] dark:border-white/10">
                  <span>{c.clientName || c.clientRef}<span className="block text-[12px] text-[#5d6b73] dark:text-[#9aa4a8]">Family portal contacts see the trip on a map while it runs.</span></span>
                  <input type="checkbox" className="h-4 w-4 accent-[#003839]" checked={sharing[c.clientId] ?? true} disabled={busy} onChange={(e) => void toggleSharing(c.clientId, e.target.checked)} />
                </label>
              ))}
            </fieldset>}
          </>
        )}
      </div>
    </SidePanel>
  );
}

export default AgencyTrips;
