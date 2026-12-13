import ShiftNoteStatus from '@/pages/shared/notes/ShiftNoteStatus';
import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router";
import { CalendarDays, CirclePlus } from "lucide-react";
import { addDays, differenceInCalendarDays, format, startOfDay } from "date-fns";
import { Shift, ShiftActionStatus, ShiftStatus, formatShiftLocation, categorizeShifts, clockIn as apiClockIn, clockOut as apiClockOut } from "@/lib/api/shifts";
import { APP_TIME_ZONE, dateKeyIn, shiftInstants, shiftStartAt, shiftTimesIn, viewerTimeZone } from "@/lib/shift-time";
import { ClockOutModal } from "./ClockOutModal";
import { ClockInModal } from "./ClockInModal";
import { LocationErrorModal } from "./LocationErrorModal";
import { PersonalCareNoteModal } from "./components/PersonalCareNoteModal";
import DayStrip from "./components/DayStrip";
import DayTimeline, { DayTimelineSkeleton } from "./components/DayTimeline";
import CurrentShiftCard, { isSignInShift, shiftActionLabel, useClockInOpen } from "./components/CurrentShiftCard";
import { nextUpcomingShift } from "./timeline";
import { useNow } from "./useNow";
import ShiftDetailsDialog from "./components/ShiftDetailsDialog";
import { useOpenNote } from "@/pages/userPanel/notes/useOpenNote";
import ManualTimesheetDialog from "@/pages/userPanel/manualShiftManagement/ManualTimesheetDialog";
import { createEmployeeActivityLog } from "@/lib/api/employees";
import { getClientBasicInfo } from "@/lib/notes/clientBasicInfo";
import { HHA_PERSONAL_CARE } from "@/lib/notes/noteTypes";
import { toast } from "sonner";
import { useAuth } from "@/utils/auth/context/AuthContext";
import { useReverseGeocode } from "@/hooks/useReverseGeocode";
import { useEmployeeShifts } from "@/hooks/useEmployeeShifts";
import { toDateKey } from "@/pages/userPanel/dashboard/overviewStats";
import { cn } from "@/lib/utils";
import { useTripPanel } from "@/components/movements/tripPanel";
import { useCarePanel } from "@/components/ci/carePanel";
import { outingShiftProgram } from "@/lib/api/ci-tracker";

/** Days shown in the strip, and how many of them sit before the selected day. */
const STRIP_DAYS = 9;
const DAYS_BEFORE = 2;

// date-fns `format` throws RangeError on an unparseable value. Shift timestamps
// from the API are occasionally malformed (or absent), so format defensively —
// a single bad value must not crash the whole page.
const safeFormat = (value: string | null | undefined, pattern: string): string => {
  if (!value) return "";
  const d = new Date(value);
  return isNaN(d.getTime()) ? "" : format(d, pattern);
};

// Clock times stored with the note are read in Eastern, like the shift's own start and end, so the record
// is the same whatever zone the device is set to. Same hh:mm a look as before.
const easternClock = (value: string | null | undefined): string => {
  if (!value) return "";
  const d = new Date(value);
  return isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE });
};

/** Minutes until the shift's scheduled end (read in its time zone; overnight shifts end the next day). */
const calculateRemainingMinutes = (shift: Shift): number => {
  const endDateTime = shiftInstants(shift)?.end;
  if (!endDateTime) return 0;
  return Math.max(0, Math.floor((endDateTime.getTime() - Date.now()) / 60_000));
};

/** A shift that is running now, even if it started on the viewer's previous calendar day. */
const isInProgress = (shift: Shift, now: Date): boolean => {
  if (shift.status !== ShiftStatus.ONGOING) return false;
  const end = shiftInstants(shift)?.end;
  return !end || end.getTime() > now.getTime();
};

const GEOFENCE_RADIUS_METERS = 91.44; // 300 ft — must match server CLOCK_GEOFENCE_RADIUS_METERS default

const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
};

const checkLocationMatch = (
  userCoords: { lat: number; lng: number } | null,
  shiftLocation?: Shift["location"] | null
): [boolean, number] => {
  if (!shiftLocation) return [false, 0];
  if (!userCoords) return [false, 0];

  const shiftLatLon = shiftLocation.latlon;

  if (shiftLatLon?.lat && shiftLatLon?.lon) {
    const shiftLat = parseFloat(shiftLatLon.lat);
    const shiftLon = parseFloat(shiftLatLon.lon);

    if (!isNaN(shiftLat) && !isNaN(shiftLon)) {
      const distance = calculateDistance(userCoords.lat, userCoords.lng, shiftLat, shiftLon);
      return [distance <= GEOFENCE_RADIUS_METERS, Math.round(distance)];
    }
  }

  return [false, 0];
};

export default function ShiftManagementPage() {
  const { user } = useAuth();
  const [noteSearchParams] = useSearchParams();
  const tripPanel = useTripPanel();
  const carePanel = useCarePanel();
  const selectedNoteShift = noteSearchParams.get('shiftId');
  // "Write shift note" goes straight to the note page, like "Fill now" on the Notes page.
  const { open: openNote, startingShift: noteStartingShiftId } = useOpenNote();

  const viewerZone = useMemo(() => viewerTimeZone(), []);
  const [selectedDay, setSelectedDay] = useState(() => startOfDay(new Date()));
  const [windowStart, setWindowStart] = useState(() => addDays(startOfDay(new Date()), -DAYS_BEFORE));
  const [openShift, setOpenShift] = useState<Shift | null>(null);

  // Outings are attendance-only: the card opens the program sheet, not the clock-in details.
  const openCard = (shift: Shift) => {
    if (shift.ciSessionId) openOutingSheet(shift);
    else setOpenShift(shift);
  };
  // Per-staff staff shifts carry no notesType: the program comes from the outing (legacy shifts keep day/CI routing).
  const openOutingSheet = (shift: Shift) => void outingShiftProgram(shift).catch(() => null)
    .then((program) => carePanel.open(program ?? "ci", { date: shift.date, session: shift.ciSessionId ?? undefined }));
  const [timesheetOpen, setTimesheetOpen] = useState(false);

  const [showClockInModal, setShowClockInModal] = useState(false);
  const [showClockOutModal, setShowClockOutModal] = useState(false);
  const [showPersonalCareModal, setShowPersonalCareModal] = useState(false);
  const [personalCareActivityLogId, setPersonalCareActivityLogId] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<string>("Getting location...");
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationError, setLocationError] = useState(false);
  const [showLocationErrorModal, setShowLocationErrorModal] = useState(false);
  const [locationDistance, setLocationDistance] = useState<number | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const { reverseGeocode } = useReverseGeocode();

  // Shifts for the visible strip, and separately today's, which drive the
  // Clock in / Clock out bar whichever days the strip shows.
  const stripShifts = useEmployeeShifts({
    agencyId: user?.agencyId, employeeId: user?.profile?.id, client: true,
    // One extra day each side: shift dates are Eastern, which can differ from the
    // viewer's calendar by a day; shifts are placed on the viewer's day below.
    startDate: toDateKey(addDays(windowStart, -1)), endDate: toDateKey(addDays(windowStart, STRIP_DAYS)),
  });
  const todayKey = dateKeyIn(new Date(), viewerZone);
  const todayLoad = useEmployeeShifts({
    agencyId: user?.agencyId, employeeId: user?.profile?.id, client: true,
    startDate: toDateKey(addDays(startOfDay(new Date()), -1)), endDate: toDateKey(addDays(startOfDay(new Date()), 1)),
  });
  const now = useNow();
  const todayList = useMemo(
    () => todayLoad.shifts.filter(shift => shiftTimesIn(shift, viewerZone).dateKey === todayKey || isInProgress(shift, now)),
    [todayLoad.shifts, todayKey, viewerZone, now],
  );
  const todayShifts = { ...todayLoad, shifts: todayList };
  const currentShift = useMemo(
    () => categorizeShifts(todayList, viewerZone).current ?? todayList.find(shift => isInProgress(shift, now))
      // The banner stays until the shift is completed or expired, even after its start or end time.
      ?? [...todayList].filter(shift => shift.status !== ShiftStatus.COMPLETED && shift.status !== ShiftStatus.EXPIRED)
        .sort((a, b) => (shiftStartAt(a)?.getTime() ?? Infinity) - (shiftStartAt(b)?.getTime() ?? Infinity))[0]
      ?? null,
    [todayList, viewerZone, now],
  );
  const clockInWindow = useClockInOpen(currentShift);
  const clockInLocked = currentShift?.actionStatus === ShiftActionStatus.CLOCK_IN && !clockInWindow.open;
  // EVV-exempt services have no clock in: the DSP signs the client in and out instead.
  const currentSignIn = isSignInShift(currentShift);
  const reloadShifts = () => { stripShifts.reload(); todayShifts.reload(); };
  const currentRunning = currentShift?.status === ShiftStatus.ONGOING || currentShift?.actionStatus === ShiftActionStatus.CLOCK_OUT;
  // The shift after the one in the Clock in / Clock out card (or the next one at all when there is none).
  const nextShift = useMemo(
    () => nextUpcomingShift(todayList, now, currentShift?.id),
    [todayList, now, currentShift],
  );
  const upNextId = currentShift && !currentRunning ? currentShift.id : nextShift?.id;

  const selectedKey = toDateKey(selectedDay);
  const dayShifts = useMemo(() => stripShifts.shifts.filter(shift => shiftTimesIn(shift, viewerZone).dateKey === selectedKey), [stripShifts.shifts, selectedKey, viewerZone]);

  const selectDay = (date: Date) => {
    const day = startOfDay(date);
    setSelectedDay(day);
    const offset = differenceInCalendarDays(day, windowStart);
    if (offset < 0 || offset >= STRIP_DAYS) setWindowStart(addDays(day, -DAYS_BEFORE));
  };

  useEffect(() => {
    const update = () => setTimeRemaining(currentShift ? calculateRemainingMinutes(currentShift) : null);
    update();
    const interval = setInterval(update, 60000);
    return () => clearInterval(interval);
  }, [currentShift]);

  useEffect(() => {
    let cancelled = false;
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          if (cancelled) return;
          const { latitude, longitude } = position.coords;
          setUserCoords({ lat: latitude, lng: longitude });

          try {
            const result = await reverseGeocode(latitude, longitude);
            if (cancelled) return;
            setUserLocation(
              result?.formattedAddress ?? `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
            );
          } catch {
            if (cancelled) return;
            setUserLocation(`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
          }
        },
        (error) => {
          if (cancelled) return;
          switch (error.code) {
            case error.PERMISSION_DENIED:
              setUserLocation("Location access denied");
              break;
            case error.POSITION_UNAVAILABLE:
              setUserLocation("Location unavailable");
              break;
            case error.TIMEOUT:
              setUserLocation("Location request timeout");
              break;
            default:
              setUserLocation("Location error");
          }
          setLocationError(true);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 60000
        }
      );
    } else {
      setUserLocation("Geolocation not supported");
      setLocationError(true);
    }
    return () => {
      cancelled = true;
    };
  }, []);

  /** Checks location for the current shift, then opens the Clock in / Clock out confirmation. */
  const handleShiftAction = () => {
    const shift = currentShift;
    if (!shift?.actionStatus || actionBusy) return;
    if (clockInLocked) {
      toast.error(currentSignIn ? 'Too early to sign in' : 'Too early to clock in', {
        description: `${currentSignIn ? 'Sign in' : 'Clock in'} opens 5 minutes before the shift starts.`,
      });
      return;
    }
    setOpenShift(null);

    // Sign in / sign out needs no position and no confirmation step.
    if (currentSignIn) {
      void (shift.actionStatus === ShiftActionStatus.CLOCK_IN ? handleClockInConfirm() : handleClockOutConfirm());
      return;
    }

    if (locationError || !userCoords) {
      toast.error('Location unavailable', {
        description: shift.actionStatus === ShiftActionStatus.CLOCK_IN
          ? 'Please enable location services and try again'
          : 'Please enable location services to clock out',
      });
      return;
    }

    const [isLocationMatch, distance] = checkLocationMatch(userCoords, shift.location);
    if (!isLocationMatch) {
      setShowLocationErrorModal(true);
      setLocationDistance(distance);
      return;
    }
    if (shift.actionStatus === ShiftActionStatus.CLOCK_IN) setShowClockInModal(true);
    else setShowClockOutModal(true);
  };

  const handleClockInConfirm = async () => {
    if (!currentShift) return;
    const signIn = isSignInShift(currentShift);

    if (!signIn && !userCoords) {
      toast.error('Location unavailable', {
        description: 'Cannot clock in without GPS coordinates',
      });
      return;
    }

    try {
      setActionBusy(true);
      const response = await apiClockIn(currentShift.id, signIn || !userCoords
        ? { attendance: true }
        : { latitude: userCoords.lat, longitude: userCoords.lng });

      if (response?.success) {
        reloadShifts();
        toast.success(signIn ? 'Client signed in' : 'Clocked in successfully');
        setShowClockInModal(false);
      }
    } catch (error: any) {
      console.error('Failed to clock in:', error);
      toast.error(signIn ? 'Sign in failed' : 'Clock in failed', {
        description: error?.response?.data?.error || 'Please try again'
      });
    } finally {
      setActionBusy(false);
    }
  };

  // Opens the personal-care checklist for a clocked-out shift. The backend
  // upserts by shiftId, so this returns the log created at scheduling time (or
  // creates one as a fallback if that ever failed) — the note is always reachable.
  const openPersonalCareNote = async (
    shift: Shift,
    clockedInAt?: string | null,
    clockedOutAt?: string | null,
  ) => {
    try {
      const info = getClientBasicInfo(shift.client);
      const res = await createEmployeeActivityLog({
        activityType: HHA_PERSONAL_CARE,
        shiftId: shift.id,
        employeeId: shift.employeeId || user?.profile?.id || "",
        agencyId: shift.agencyId || user?.agencyId || "",
        description: "",
        metadata: {
          individual: info.name,
          clientName: info.name,
          clientDob: info.dob,
          clientAddress: info.address,
          clientPhone: info.phone,
          serviceCode: shift.serviceCode || "",
          agencyName: user?.agency?.name || "",
          shiftDate: safeFormat(shift.date, "MMM d, yyyy"),
          shiftStartTime: shift.startTime || "",
          shiftEndTime: shift.endTime || "",
          clockedInAt: easternClock(clockedInAt ?? shift.clockedInAt),
          clockedOutAt: easternClock(clockedOutAt ?? shift.clockedOutAt),
        },
      });
      const activityLogId = res?.data?.id;
      if (activityLogId) {
        setPersonalCareActivityLogId(activityLogId);
        setShowPersonalCareModal(true);
      }
    } catch (error) {
      console.error('Failed to open personal care note for shift:', shift.id, error);
    }
  };

  const handleClockOutConfirm = async () => {
    const shiftToClockOut = currentShift;
    if (!shiftToClockOut) return;
    const signOut = isSignInShift(shiftToClockOut);

    if (!signOut && !userCoords) {
      toast.error('Location unavailable', {
        description: 'Cannot clock out without GPS coordinates',
      });
      return;
    }

    try {
      setActionBusy(true);
      const response = await apiClockOut(shiftToClockOut.id, signOut || !userCoords
        ? { attendance: true }
        : { latitude: userCoords.lat, longitude: userCoords.lng });

      if (response?.success) {
        setShowClockOutModal(false);
        toast.success(signOut ? 'Client signed out' : 'Clocked out successfully');
        reloadShifts();

        // Personal-care shifts prompt the aide to fill the checklist right away.
        if (shiftToClockOut.notesType === HHA_PERSONAL_CARE) {
          await openPersonalCareNote(
            shiftToClockOut,
            shiftToClockOut.clockedInAt,
            response.shift?.clockedOutAt,
          );
        }
      }
    } catch (error: any) {
      console.error('Failed to clock out:', error);
      toast.error(signOut ? 'Sign out failed' : 'Clock out failed', {
        description: error?.response?.data?.error || 'Please try again'
      });
    } finally {
      setActionBusy(false);
    }
  };

  const isOpenShiftCurrent = openShift !== null && openShift.id === currentShift?.id && Boolean(currentShift?.actionStatus);
  const loadingDay = stripShifts.loading && dayShifts.length === 0;
  const isToday = selectedKey === todayKey;

  const timesheetButton = (wide: boolean) => (
    <button type="button" onClick={() => setTimesheetOpen(true)}
      className={cn(
        "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-[#003839] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#00494a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] dark:bg-[#00a3a7] dark:text-[#06292a] dark:hover:bg-[#19b5b8]",
        wide && "h-11 w-full",
      )}>
      <CirclePlus className="h-4 w-4" aria-hidden="true" /> Add manual timesheet
    </button>
  );
  const emptyDay = !stripShifts.error && !loadingDay && dayShifts.length === 0;

  return (
    <div className="flex min-h-[calc(100vh-200px)] flex-col">
      <h1 className="sr-only">Shift management</h1>

      <section aria-label="Schedule" className="flex flex-1 flex-col gap-4 rounded-[20px] bg-white p-4 shadow-[0_1px_2px_rgba(16,40,44,0.06)] sm:p-6 dark:bg-[#1b232b]">
        <DayStrip windowStart={windowStart} days={STRIP_DAYS} selected={selectedDay} onSelect={selectDay}/>

        {currentShift && (
          <CurrentShiftCard
            shift={currentShift}
            minutesLeft={timeRemaining}
            userLocation={userLocation}
            locationError={locationError}
            busy={actionBusy}
            onAction={handleShiftAction}
            onStartTrip={tripPanel.open}
            onOpenSheet={() => openOutingSheet(currentShift)}
          />
        )}

        {stripShifts.error ? (
          <p role="alert" className="flex-1 py-16 text-center text-sm text-[#b3371c] dark:text-[#f3a08c]">
            We couldn't load your shifts.{' '}
            <button type="button" onClick={stripShifts.reload} className="cursor-pointer font-semibold underline">Try again</button>
          </p>
        ) : loadingDay ? (
          <div className="flex-1"><DayTimelineSkeleton/></div>
        ) : emptyDay ? (
          <div className="mx-auto flex max-w-[400px] flex-1 flex-col items-center justify-center py-16 text-center">
            <CalendarDays className="h-9 w-9 text-[#8a979d]" strokeWidth={1.5} aria-hidden="true" />
            <p className="mt-2 text-base font-semibold text-[#5d6b73] dark:text-[#c9d3d6]">
              {isToday ? 'No shifts scheduled yet' : `No shifts on ${format(selectedDay, 'EEEE, MMM d')}`}
            </p>
            <p className="mt-1.5 text-[13px] text-[#8a979d] dark:text-[#9aa4a8]">
              Your assigned shifts will appear here once they're scheduled. Check back later for updates to your schedule.
            </p>
            <div className="mt-5 w-full">{timesheetButton(true)}</div>
          </div>
        ) : (
          <div className="flex-1">
            <DayTimeline shifts={dayShifts} showNow={isToday} onOpen={openCard}/>
          </div>
        )}

        {!loadingDay && !emptyDay && <div className="flex justify-end">{timesheetButton(false)}</div>}
      </section>

      <ShiftDetailsDialog
        shift={openShift}
        onClose={() => setOpenShift(null)}
        actionLabel={isOpenShiftCurrent ? shiftActionLabel(currentShift) : undefined}
        onAction={isOpenShiftCurrent ? handleShiftAction : undefined}
        actionDisabled={clockInLocked}
        onNote={note => { void openNote(note); }}
        noteStartingShiftId={noteStartingShiftId}
        onAddHours={() => { setOpenShift(null); setTimesheetOpen(true); }}
        upNext={openShift !== null && openShift.id === upNextId}
        userPosition={userCoords}
        viewer={{ agencyId: user?.agencyId, viewerId: user?.uid, employeeId: user?.profile?.id }}
      />

      <ManualTimesheetDialog open={timesheetOpen} onOpenChange={setTimesheetOpen} onSubmitted={reloadShifts} />

      {selectedNoteShift && user?.agencyId && user?.uid ? <ShiftNoteStatus key={`${user.uid}:${user.agencyId}:${selectedNoteShift}`} shiftId={selectedNoteShift} agencyId={user.agencyId} viewerId={user.uid} employeeId={user.profile?.id} /> : null}

      <ClockOutModal
        isOpen={showClockOutModal}
        onConfirm={handleClockOutConfirm}
        onCancel={() => setShowClockOutModal(false)}
        isLoading={actionBusy}
      />

      <PersonalCareNoteModal
        isOpen={showPersonalCareModal}
        activityLogId={personalCareActivityLogId}
        onClose={() => {
          setShowPersonalCareModal(false);
          setPersonalCareActivityLogId(null);
        }}
        onSubmitted={() => {
          setShowPersonalCareModal(false);
          setPersonalCareActivityLogId(null);
        }}
      />

      <ClockInModal
        isOpen={showClockInModal}
        onConfirm={handleClockInConfirm}
        onCancel={() => setShowClockInModal(false)}
        isLoading={actionBusy}
      />

      <LocationErrorModal
        isOpen={showLocationErrorModal}
        onClose={() => setShowLocationErrorModal(false)}
        userLocation={userLocation}
        locationDistance={locationDistance ?? 0}
        shiftLocation={formatShiftLocation(currentShift?.location) || ''}
      />
    </div>
  );
}
