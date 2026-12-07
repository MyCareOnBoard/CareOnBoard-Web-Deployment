import {useEffect, useRef, useState} from "react"
import {MapPin, Route} from "lucide-react"
import MileageMap from "@/pages/userPanel/mileage/components/MileageMap"
import {familyMovementsApi, formatDurationMinutes, minutesSince, type FamilyTrip} from "@/lib/api/movements"
import {APP_TIME_ZONE} from "@/lib/shift-time"

const POLL_ACTIVE_MS = 15_000
const POLL_IDLE_MS = 120_000

const when = (iso: string | null) => {
    if (!iso) return ""
    const date = new Date(iso)
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-US", {weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: APP_TIME_ZONE})
}

type TripsState = {active: FamilyTrip | null; trips: FamilyTrip[]; liveLocationShared: boolean}

/**
 * Community trips for the family's own client: the trip under way (with the
 * live position when the agency shares it) and the last 30 days. Polls every
 * 15 s while a trip is open, every 2 min otherwise, and only while the tab is visible.
 */
export function FamilyTripsCard() {
    const [state, setState] = useState<TripsState | null>(null)
    const [route, setRoute] = useState<{id: string; points: {lat: number; lng: number}[]} | null>(null)
    const activeRef = useRef(false)

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined
        let stopped = false
        let controller: AbortController | undefined
        const load = async () => {
            if (document.visibilityState === "visible") {
                controller = new AbortController()
                try {
                    const data = await familyMovementsApi.trips(controller.signal)
                    if (stopped) return
                    activeRef.current = Boolean(data.active)
                    setState(data)
                } catch (error: any) {
                    if (stopped || error?.name === "CanceledError") return
                    // 403: this account can't see trips; stop asking. Other errors retry on the next tick.
                    if (error?.response?.status === 403) return
                }
            }
            if (!stopped) timer = setTimeout(load, activeRef.current ? POLL_ACTIVE_MS : POLL_IDLE_MS)
        }
        void load()
        return () => { stopped = true; clearTimeout(timer); controller?.abort() }
    }, [])

    const showRoute = async (trip: FamilyTrip) => {
        if (route?.id === trip.id) { setRoute(null); return }
        try {
            const data = await familyMovementsApi.route(trip.id)
            setRoute({id: trip.id, points: data.points})
        } catch {
            setRoute({id: trip.id, points: []})
        }
    }

    if (!state) return null
    const {active, trips} = state
    const past = trips.filter(trip => trip.id !== active?.id).slice(0, 5)
    if (!active && !past.length) return null
    const live = active?.liveLocation
    const lastSeen = live ? minutesSince(live.at) : null

    return (
        <div className="rounded-2xl bg-white p-6 border border-[#DBDBDB]">
            <h2 className="mb-4 flex items-center gap-2 text-[15px] font-semibold text-slate-800">
                <Route className="h-4 w-4 text-[#00B4B8]" aria-hidden="true"/>Community trips
            </h2>

            {active && (
                <div className="mb-5 rounded-xl border border-[#00B4B8]/30 bg-[#00B4B8]/5 p-4">
                    <p className="text-[13px] font-semibold text-slate-800">
                        Out in the community now{active.status === "paused" ? " (paused)" : ""}
                    </p>
                    <p className="mt-0.5 text-[12px] text-slate-600">
                        {active.purpose}{active.destination ? ` · ${active.destination}` : ""} · started {when(active.startedAt)} · {formatDurationMinutes(active.minutes)}
                    </p>
                    {live ? (
                        <>
                            <MileageMap position={{lat: live.lat, lng: live.lng}} path={[]} live className="mt-3 h-[220px] overflow-hidden rounded-xl"/>
                            <p className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-500">
                                <MapPin className="h-3 w-3" aria-hidden="true"/>
                                {live.paused ? "Location paused by staff" : lastSeen != null && lastSeen > 0 ? `Updated ${lastSeen} min ago` : "Updated just now"}
                            </p>
                        </>
                    ) : (
                        <p className="mt-2 text-[12px] text-slate-500">
                            {state.liveLocationShared ? "Waiting for the first location update." : "The agency doesn't share live location for this account."}
                        </p>
                    )}
                </div>
            )}

            {past.length > 0 && (
                <ul className="flex flex-col divide-y divide-slate-100">
                    {past.map(trip => (
                        <li key={trip.id} className="py-3">
                            <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="truncate text-[13px] font-semibold text-slate-800">{trip.purpose}{trip.destination ? ` · ${trip.destination}` : ""}</p>
                                    <p className="text-[12px] text-slate-500">{when(trip.startedAt)} · {formatDurationMinutes(trip.minutes)} · {trip.miles.toFixed(1)} mi</p>
                                </div>
                                {trip.mapAvailable && (
                                    <button type="button" onClick={() => void showRoute(trip)} aria-expanded={route?.id === trip.id}
                                        className="flex-shrink-0 rounded-lg px-3 py-1.5 text-[12px] font-semibold text-[#00B4B8] hover:bg-[#00B4B8]/10">
                                        {route?.id === trip.id ? "Hide route" : "View route"}
                                    </button>
                                )}
                            </div>
                            {route?.id === trip.id && (route.points.length > 1
                                ? <MileageMap position={null} path={route.points} live={false} className="mt-3 h-[220px] overflow-hidden rounded-xl"/>
                                : <p className="mt-2 text-[12px] text-slate-500">No route is available for this trip.</p>)}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}
