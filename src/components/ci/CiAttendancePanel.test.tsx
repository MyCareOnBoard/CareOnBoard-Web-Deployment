import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CiAttendancePanel } from "./CiAttendancePanel";
import { CiWeekList, CiWeeklyLogGrid } from "./CiWeeklyLogGrid";
import { setLiveTrip } from "@/components/movements/liveTrip";
import type { Movement } from "@/lib/api/movements";

const api = vi.hoisted(() => ({
  listSessions: vi.fn(),
  saveAttendance: vi.fn(),
  weeklyStatus: vi.fn(),
  getSession: vi.fn(),
  completeSession: vi.fn(),
  getSettings: vi.fn(),
}));
const auth = vi.hoisted(() => ({ user: { uid: "u1", profile: { id: "e1" } } as { uid: string; profile: { id: string } } }));
const toastSpy = vi.hoisted(() => vi.fn());
const viewerZoneMock = vi.hoisted(() => ({ value: "America/New_York" }));
vi.mock("@/lib/api/ci-tracker", async () => ({
  ...(await vi.importActual<typeof import("@/lib/api/ci-tracker")>("@/lib/api/ci-tracker")),
  ciApi: api,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));
// Expected times are New York wall clock by default; pin the viewer so the suite passes on any machine zone.
vi.mock("@/lib/shift-time", async (orig) => ({ ...(await orig<typeof import("@/lib/shift-time")>()), viewerTimeZone: () => viewerZoneMock.value }));
const shifts = vi.hoisted(() => ({ clockIn: vi.fn(), clockOut: vi.fn() }));
vi.mock("@/lib/api/shifts", () => shifts);
vi.mock("@/utils/auth/context/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("@/pages/userPanel/mileage/components/MileageMap", () => ({ default: () => <div data-testid="live-map" /> }));

const entry = (clientId: string, clientRef: string, shift: { clockedInAt?: string; clockedOutAt?: string } | null = null) => ({
  clientId, clientRef, shiftId: `s-${clientId}`, attendance: "scheduled", absenceReason: null, signIn: null, signOut: null,
  markedAt: null, noteState: null, goalsApproved: true,
  shift: shift ? { signInMethod: "attendance", clockedInAt: shift.clockedInAt ?? null, clockedOutAt: shift.clockedOutAt ?? null, clockMethod: null, shiftStatus: null } : null,
});
const session = {
  id: "o1", program: "ci", date: "2026-11-23", startTime: "10:00", endTime: "13:00", timeZone: "America/New_York", serviceCode: "H2015-CI",
  location: { name: "Central library" }, leadEmployeeId: "e1", employeeIds: ["e1", "e2", "e3"], status: "scheduled", notes: "", cancelReason: null,
  staffNames: { e1: "Ama Boateng", e2: "Kofi Asare", e3: "Efua Owusu" } as Record<string, string>,
  staffAttendance: {} as Record<string, { signIn: string | null; signOut: string | null }>,
  roster: [entry("c1", "ABC123"), entry("c2", "DEF456")], counts: { total: 2, attended: 0, absent: 0, scheduled: 2 },
};
const trip = (patch: Partial<Movement> = {}): Movement => ({
  id: "m1", employeeId: "e1", status: "active", clients: [{ clientId: "c1", clientRef: "ABC123", shiftId: "s-c1", droppedOffAt: null }],
  sessionId: "o1", program: "ci", purposeCode: "community", purposeLabel: "Community outing", purposeNote: "", destination: null,
  expectedReturnAt: null, startedAt: new Date(Date.now() - 14 * 60000).toISOString(), endedAt: null, endedReason: null, lastPoint: null,
  distanceMeters: 3218.688, pointCount: 0, report: null, ...patch,
});
const renderPanel = (props: Partial<Parameters<typeof CiAttendancePanel>[0]> = {}) =>
  render(<MemoryRouter><CiAttendancePanel program="ci" date="2026-11-23" view="attendance" onClose={vi.fn()} {...props} /></MemoryRouter>);

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  toastSpy.mockReset();
  shifts.clockIn.mockReset();
  shifts.clockOut.mockReset();
  viewerZoneMock.value = "America/New_York";
  auth.user = { uid: "u1", profile: { id: "e1" } };
  api.listSessions.mockResolvedValue([session]);
  api.getSettings.mockResolvedValue({ allowGroupRespite: false });
  api.saveAttendance.mockImplementation(async (_id: string, marks: unknown[]) => ({ ...session, marks }));
  api.weeklyStatus.mockResolvedValue({
    weekStart: "2026-11-23", weekEnd: "2026-11-29", dueAt: null,
    rows: [{ id: "w1", clientId: "c1", clientRef: "ABC123", program: "ci", weekStart: "2026-11-23", weekEnd: "2026-11-29", dueAt: null,
      days: { "2026-11-23": "missing" }, state: "due_soon", daysAttended: 1, logsRequired: 1, logsSubmitted: 0, logsApproved: 0,
      missingDates: ["2026-11-23"], incompleteDates: [], flags: [], goalsApproved: true }],
  });
});
afterEach(() => { act(() => setLiveTrip({ trip: null, ended: null })); });

const primaryActions = () => screen.queryAllByRole("button", { name: /^(Sign everyone in|Sign in the other \d+|Sign out everyone)$/ });

describe("CiAttendancePanel", () => {
  it("takes attendance by client reference, with did-not-attend and save", async () => {
    renderPanel();
    expect(await screen.findByText("Client ABC123")).toBeInTheDocument();
    expect(screen.getByText("Central library")).toBeInTheDocument();
    expect(screen.getByText("0 of 5 signed in")).toBeInTheDocument();
    const saveButton = screen.getByText("Save attendance");
    expect(saveButton).toBeDisabled();
    expect(screen.getByText("No changes yet")).toBeInTheDocument();
    expect(screen.queryByText("Clients are shown by reference number only.")).not.toBeInTheDocument();
    expect(screen.queryByText("Mark all present")).not.toBeInTheDocument();
    // Staff sheet client time cells are read-only (tap-to-clock, no manual time inputs).
    expect(screen.queryByLabelText("Sign in time for Client ABC123")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Sign out time for Client ABC123")).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByText("Did not attend", { selector: "button" })[1]);
    const confirm = screen.getByText("Mark did not attend");
    expect(confirm).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Illness"));
    fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: "Sick" } });
    fireEvent.click(confirm);
    expect(screen.getByText("1 unsaved change")).toBeInTheDocument();
    expect(screen.getByText("0 of 4 signed in")).toBeInTheDocument();
    fireEvent.click(saveButton);

    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(1));
    const marks = api.saveAttendance.mock.calls[0][1] as Array<{ clientId: string; attendance: string; signIn: string | null; signOut: string | null; absenceReason: string | null; absenceReasonCode?: string | null }>;
    expect(marks).toEqual([
      expect.objectContaining({ clientId: "c2", attendance: "absent", absenceReason: "Sick", absenceReasonCode: "illness", signIn: null, signOut: null }),
    ]);
  });

  it("shows each client's note status once the outing is completed, with note buttons for the lead only", async () => {
    const out = { clockedInAt: "2026-11-23T15:02:00Z", clockedOutAt: "2026-11-23T18:00:00Z" };
    const done = {
      ...session, status: "completed", roster: [
        { ...entry("c1", "ABC123", out), noteState: "missing", noteShiftId: "ci_o1_c1" },
        { ...entry("c2", "DEF456", out), noteState: "needs_correction", noteShiftId: "ci_o1_c2" },
        { ...entry("c3", "GHI789"), attendance: "absent", noteState: null, noteShiftId: null },
        { ...entry("c4", "JKL012", out), noteState: "submitted", noteShiftId: "ci_o1_c4" },
      ],
    };
    api.listSessions.mockResolvedValueOnce([done]);
    const lead = renderPanel();
    expect(await screen.findByRole("button", { name: "Write note for Client ABC123" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Correct note for Client DEF456" })).toBeInTheDocument();
    expect(screen.getByText("Needs correction")).toBeInTheDocument();
    expect(screen.getByText("Submitted")).toBeInTheDocument();
    expect(screen.getByText("Not needed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /note for Client (GHI789|JKL012)/ })).not.toBeInTheDocument();
    lead.unmount();

    auth.user = { uid: "u2", profile: { id: "e2" } };
    api.listSessions.mockResolvedValueOnce([done]);
    renderPanel();
    expect(await screen.findByText("Needs correction")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /note for Client/ })).not.toBeInTheDocument();
  });

  it("shows no note status before the outing is completed", async () => {
    api.listSessions.mockResolvedValueOnce([{ ...session, roster: [{ ...entry("c1", "ABC123"), noteState: "missing", noteShiftId: "ci_o1_c1" }] }]);
    renderPanel();
    await screen.findByText("Client ABC123");
    expect(screen.queryByText("Not started")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /note for Client/ })).not.toBeInTheDocument();
  });

  it("lists clients as table rows, never by name, with read-only times and tap actions", async () => {
    renderPanel();
    const table = await screen.findByRole("table", { name: "Clients" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(within(rows[1]).getByText("Client ABC123")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Not arrived")).toBeInTheDocument();
    expect(within(rows[1]).queryByLabelText("Sign in time for Client ABC123")).not.toBeInTheDocument();
    expect(within(rows[1]).queryByLabelText("Sign out time for Client ABC123")).not.toBeInTheDocument();
    expect(within(rows[1]).getAllByText("—")).toHaveLength(2);
    expect(within(rows[1]).getByRole("button", { name: "Sign in Client ABC123" })).toBeInTheDocument();
    expect(within(rows[1]).getByRole("button", { name: "Did not attend" })).toBeInTheDocument();
  });

  it("offers one primary action that follows the stage", async () => {
    renderPanel();
    await screen.findByText("Client ABC123");
    expect(primaryActions().map((b) => b.textContent)).toEqual(["Sign everyone in"]);
  });

  it("counts staff with clients: signs in the rest, then everyone out, then shows Completed", async () => {
    const staffIn = { e1: { signIn: "09:55", signOut: null }, e2: { signIn: "09:58", signOut: null }, e3: { signIn: null, signOut: null } };
    api.listSessions.mockResolvedValueOnce([{ ...session, staffAttendance: staffIn, roster: [entry("c1", "ABC123", { clockedInAt: "2026-11-23T15:02:00Z" }), entry("c2", "DEF456")] }]);
    const { unmount } = renderPanel();
    await screen.findByText("Client ABC123");
    // The lead signs themselves and the clients, never other staff.
    expect(primaryActions().map((b) => b.textContent)).toEqual(["Sign in the other 1"]);
    expect(screen.getByText("3 of 5 signed in")).toBeInTheDocument();
    unmount();

    const allIn = { e1: { signIn: "09:55", signOut: null }, e2: { signIn: "09:58", signOut: null }, e3: { signIn: "10:00", signOut: null } };
    api.listSessions.mockResolvedValueOnce([{ ...session, staffAttendance: allIn, roster: [entry("c1", "ABC123", { clockedInAt: "2026-11-23T15:02:00Z" }), entry("c2", "DEF456", { clockedInAt: "2026-11-23T15:03:00Z" })] }]);
    const second = renderPanel();
    await screen.findByText("Client ABC123");
    expect(primaryActions().map((b) => b.textContent)).toEqual(["Sign out everyone"]);
    second.unmount();

    const allOut = { e1: { signIn: "09:55", signOut: "13:05" }, e2: { signIn: "09:58", signOut: "13:05" }, e3: { signIn: "10:00", signOut: "13:05" } };
    const out = { clockedInAt: "2026-11-23T15:02:00Z", clockedOutAt: "2026-11-23T18:00:00Z" };
    api.listSessions.mockResolvedValueOnce([{ ...session, status: "completed", staffAttendance: allOut, roster: [entry("c1", "ABC123", out), entry("c2", "DEF456", out)] }]);
    renderPanel();
    await screen.findByText("Client ABC123");
    expect(within(screen.getByRole("region", { name: "Progress" })).getByText("Completed")).toBeInTheDocument();
    expect(primaryActions()).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Complete shift" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save attendance" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Sign out time for Client ABC123")).not.toBeInTheDocument();
  });

  it("lets the lead complete the shift only once the lead and present clients are signed out", async () => {
    api.listSessions.mockResolvedValueOnce([{ ...session, status: "in_progress", readyToComplete: false }]);
    const { unmount } = renderPanel();
    const disabled = await screen.findByRole("button", { name: "Complete shift" });
    expect(disabled).toBeDisabled();
    expect(disabled).toHaveAttribute("title", "Sign out the lead, present clients, and any signed-in support staff first");
    unmount();

    api.completeSession.mockResolvedValue({ ...session, status: "completed", completedAt: "2026-11-23T18:10:00Z" });
    api.listSessions.mockResolvedValueOnce([{ ...session, status: "in_progress", readyToComplete: true }]);
    const second = renderPanel();
    const complete = await screen.findByRole("button", { name: "Complete shift" });
    expect(complete).toBeEnabled();
    fireEvent.click(complete);
    await waitFor(() => expect(api.completeSession).toHaveBeenCalledWith("o1"));
    expect(await screen.findByText(/Attendance is locked/)).toBeInTheDocument();
    second.unmount();

    auth.user = { uid: "u2", profile: { id: "e2" } };
    api.listSessions.mockResolvedValueOnce([{ ...session, status: "in_progress", readyToComplete: true }]);
    renderPanel();
    await screen.findByText("Client ABC123");
    expect(screen.queryByRole("button", { name: "Complete shift" })).not.toBeInTheDocument();
  });

  it("signs the lead in, then the clients' shifts, from the main button", async () => {
    shifts.clockIn.mockResolvedValue({});
    api.saveAttendance.mockImplementation(async (_id: string, _marks: unknown[], _guests: unknown, staff: Array<{ employeeId: string; signIn: string }>) =>
      ({ ...session, staffAttendance: Object.fromEntries(staff.map((s) => [s.employeeId, { signIn: s.signIn, signOut: null }])) }));
    api.getSession.mockResolvedValue(session);
    api.listSessions.mockResolvedValueOnce([{ ...session, roster: [entry("c1", "ABC123", {}), entry("c2", "DEF456", {})] }]);
    renderPanel();
    await screen.findByText("Client ABC123");
    fireEvent.click(screen.getByText("Sign everyone in"));
    await waitFor(() => expect(shifts.clockIn).toHaveBeenCalledTimes(2));
    const [, marks, guests, staff] = api.saveAttendance.mock.calls[0];
    expect(marks).toEqual([]);
    expect(guests).toBeUndefined();
    expect((staff as Array<{ employeeId: string }>).map((s) => s.employeeId)).toEqual(["e1"]);
    expect(shifts.clockIn).toHaveBeenCalledWith("s-c1", { attendance: true });
  });

  it("per-staff outing: signs clients in as roster marks, never by clocking a client shift", async () => {
    const perStaff = { ...session, shiftModel: "perStaff" as const, roster: [{ ...entry("c1", "ABC123"), shiftId: null }, { ...entry("c2", "DEF456"), shiftId: null }] };
    api.listSessions.mockResolvedValueOnce([perStaff]);
    api.saveAttendance.mockImplementation(async () => perStaff);
    renderPanel();
    await screen.findByText("Client ABC123");
    expect(screen.queryByText("Everyone is already signed in")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Sign everyone in"));
    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(2));
    expect(shifts.clockIn).not.toHaveBeenCalled();
    const marks = api.saveAttendance.mock.calls[1][1] as Array<{ clientId: string; attendance: string; signIn: string | null; signOut: string | null }>;
    expect(marks.map((m) => [m.clientId, m.attendance, !!m.signIn, m.signOut])).toEqual([["c1", "attended", true, null], ["c2", "attended", true, null]]);
  });

  it("lets each staff member act only on their own row; support staff can't change clients", async () => {
    const { unmount } = renderPanel();
    let staff = await screen.findByRole("table", { name: "Staff" });
    expect(within(staff).getAllByText("Support")).toHaveLength(2);
    expect(within(staff).getByText("Lead")).toBeInTheDocument();
    expect(within(staff).getByText("You")).toBeInTheDocument();
    expect(within(staff).getByText("Kofi Asare")).toBeInTheDocument();
    expect(within(staff).getAllByRole("button", { name: "Sign in" })).toHaveLength(1);
    unmount();

    auth.user = { uid: "u2", profile: { id: "e2" } };
    renderPanel();
    staff = await screen.findByRole("table", { name: "Staff" });
    const rows = within(staff).getAllByRole("row");
    expect(within(staff).getAllByRole("button", { name: "Sign in" })).toHaveLength(1);
    expect(within(rows[2]).getByText("You")).toBeInTheDocument();
    expect(within(rows[2]).getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Sign in time for Client ABC123")).not.toBeInTheDocument();
    expect(screen.queryByText("Did not attend", { selector: "button" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Guest name")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save attendance" })).not.toBeInTheDocument();
    fireEvent.click(within(rows[2]).getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(1));
    const [, , , staffRows] = api.saveAttendance.mock.calls[0] as [string, unknown[], unknown, Array<{ employeeId: string; signIn: string; signOut: null }>];
    expect(staffRows).toEqual([{ employeeId: "e2", signIn: expect.stringMatching(/^\d{2}:\d{2}$/), signOut: null }]);
  });

  it("signs a staff member in at the time of the tap, not when the sheet was drawn", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-11-23T15:00:00Z"));
      renderPanel();
      const staff = await screen.findByRole("table", { name: "Staff" });
      vi.setSystemTime(new Date("2026-11-23T15:25:00Z"));
      fireEvent.click(within(staff).getAllByRole("button", { name: "Sign in" })[0]);
      await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(1));
      const [, , , staffRows] = api.saveAttendance.mock.calls[0] as [string, unknown[], unknown, Array<{ signIn: string }>];
      expect(staffRows[0].signIn).toBe("10:25");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps Start trip on when switching to this week's logs", async () => {
    api.listSessions.mockResolvedValue([{ ...session, roster: [entry("c1", "ABC123", { clockedInAt: "2026-11-23T15:02:00Z" }), entry("c2", "DEF456")] }]);
    renderPanel();
    await screen.findByText("Client ABC123");
    await waitFor(() => expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("aria-disabled", "false"));
    fireEvent.click(screen.getByRole("tab", { name: "This week's logs" }));
    await screen.findByText("0 of 1 logs submitted");
    expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("aria-disabled", "false");
  });

  it("always shows Start trip, and the live trip with its map while one runs", async () => {
    api.listSessions.mockResolvedValueOnce([{ ...session, roster: [entry("c1", "ABC123", { clockedInAt: "2026-11-23T15:02:00Z" }), entry("c2", "DEF456")] }]);
    renderPanel();
    await screen.findByText("Client ABC123");
    expect(screen.getByRole("button", { name: "Start trip" })).toBeInTheDocument();

    act(() => setLiveTrip({ trip: trip(), position: { lat: 40.7, lng: -74.1 }, path: [] }));
    expect(screen.getByRole("button", { name: /Trip · 14 min/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open trip" })).toBeInTheDocument();
    expect(screen.getByTestId("live-map")).toBeInTheDocument();
    expect(screen.getByText("2.0 mi")).toBeInTheDocument();

    act(() => setLiveTrip({ trip: null, ended: trip({ status: "ended", endedAt: new Date().toISOString() }) }));
    expect(screen.getByRole("button", { name: "Start trip" })).toBeInTheDocument();
    expect(screen.getByText("Trip ended")).toBeInTheDocument();
    expect(screen.getByText("Report attached to the shift's notes")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start another trip" }));
    expect(screen.queryByText("Trip ended")).not.toBeInTheDocument();
  });

  it("keeps Start trip off until a client is signed in, but never the running trip", async () => {
    const Search = () => <output data-testid="search">{useLocation().search}</output>;
    const { unmount } = render(<MemoryRouter><CiAttendancePanel program="ci" date="2026-11-23" view="attendance" onClose={vi.fn()} /><Search /></MemoryRouter>);
    await screen.findByText("Client ABC123");
    const start = screen.getByRole("button", { name: "Start trip" });
    expect(start).toHaveAttribute("aria-disabled", "true");
    expect(start).toHaveAttribute("title", "Sign in a client to start a trip");
    fireEvent.click(start);
    expect(screen.getByTestId("search")).toHaveTextContent("");
    unmount();

    api.listSessions.mockResolvedValueOnce([{ ...session, roster: [entry("c1", "ABC123", { clockedInAt: "2026-11-23T15:02:00Z" }), entry("c2", "DEF456")] }]);
    renderPanel();
    await screen.findByText("Client ABC123");
    await waitFor(() => expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("aria-disabled", "false"));
    expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("title", "Start trip");
  });

  it("keeps Start trip off when only guests are signed in", async () => {
    renderPanel();
    await screen.findByText("Client ABC123");
    fireEvent.change(screen.getByLabelText("Guest name"), { target: { value: "Sam" } });
    fireEvent.click(screen.getByRole("button", { name: "Add guest" }));
    expect(screen.getByText("Sam")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("aria-disabled", "true");
  });

  it("enables the trip button while a trip runs even with nobody signed in", async () => {
    renderPanel();
    await screen.findByText("Client ABC123");
    act(() => setLiveTrip({ trip: trip(), position: { lat: 40.7, lng: -74.1 }, path: [] }));
    expect(screen.getByRole("button", { name: /Trip · 14 min/ })).not.toHaveAttribute("aria-disabled");
  });

  it("shows skeletons shaped like the outing while it loads", async () => {
    let resolve: (list: unknown[]) => void = () => undefined;
    api.listSessions.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
    renderPanel();
    expect(screen.getByRole("status", { name: "Loading outings" })).toBeInTheDocument();
    expect(screen.queryByText("Client ABC123")).not.toBeInTheDocument();
    await act(async () => resolve([session]));
    expect(await screen.findByText("Client ABC123")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Loading outings" })).not.toBeInTheDocument();
  });

  it("shows week skeletons while this week's logs load", async () => {
    api.weeklyStatus.mockReturnValueOnce(new Promise(() => undefined));
    renderPanel({ view: "week" });
    expect(await screen.findByRole("status", { name: "Loading this week's logs" })).toBeInTheDocument();
  });

  it("hides the program switcher when opened for an outing", async () => {
    api.getSettings.mockResolvedValue({ allowGroupRespite: true });
    const { unmount } = renderPanel({ onSwitchProgram: vi.fn() });
    await screen.findByText("Client ABC123");
    await waitFor(() => expect(screen.getByRole("tablist", { name: "Program" })).toBeInTheDocument());
    unmount();
    renderPanel({ onSwitchProgram: vi.fn(), sessionId: "o1" });
    await screen.findByText("Client ABC123");
    await waitFor(() => expect(api.getSettings).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("tablist", { name: "Program" })).not.toBeInTheDocument();
  });

  it("adds guests who aren't clients and sends them with the save", async () => {
    renderPanel();
    await screen.findByText("Client ABC123");
    fireEvent.change(screen.getByLabelText("Guest name"), { target: { value: "  Sam (sister) " } });
    fireEvent.click(screen.getByRole("button", { name: "Add guest" }));
    fireEvent.change(screen.getByLabelText("Guest name"), { target: { value: "Peer" } });
    fireEvent.click(screen.getByRole("button", { name: "Add guest" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove guest Peer" }));
    expect(screen.getByText("Sam (sister)")).toBeInTheDocument();
    expect(screen.getByText(/2 clients · 1 guest/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save attendance" }));
    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(1));
    const [, marks, guests] = api.saveAttendance.mock.calls[0] as [string, unknown[], Array<{ name: string; present: boolean }>];
    expect(marks).toEqual([]);
    expect(guests).toHaveLength(1);
    expect(guests[0]).toMatchObject({ name: "Sam (sister)", present: true });
  });

  it("opens on this week's logs when asked", async () => {
    renderPanel({ view: "week" });
    expect(await screen.findByText("Client ABC123")).toBeInTheDocument();
    expect(screen.getByText("0 of 1 logs submitted")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "This week's logs" })).toHaveAttribute("aria-selected", "true");
    expect(api.weeklyStatus).toHaveBeenCalledWith({ weekStart: "2026-11-23", program: "ci" }, expect.anything());
  });

  it("stays closed without a program", () => {
    render(<MemoryRouter><CiAttendancePanel program={null} date={null} view="attendance" onClose={vi.fn()} /></MemoryRouter>);
    expect(screen.queryByText("Community inclusion")).not.toBeInTheDocument();
  });

  it("per-staff client tap Sign in and Sign out reads time on click and hides Did not attend", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-11-23T15:00:00Z")); // 10:00 Eastern
      const perStaff = {
        ...session,
        shiftModel: "perStaff" as const,
        roster: [
          { ...entry("c1", "ABC123"), shiftId: null },
          { ...entry("c2", "DEF456"), shiftId: null },
        ],
      };
      api.listSessions.mockResolvedValueOnce([perStaff]);
      api.saveAttendance
        .mockResolvedValueOnce({
          ...perStaff,
          roster: [
            { ...perStaff.roster[0], attendance: "attended", signIn: "10:18", signOut: null },
            perStaff.roster[1],
          ],
        })
        .mockResolvedValueOnce({
          ...perStaff,
          roster: [
            { ...perStaff.roster[0], attendance: "attended", signIn: "10:18", signOut: "11:05" },
            perStaff.roster[1],
          ],
        });

      renderPanel();
      const table = await screen.findByRole("table", { name: "Clients" });
      let row1 = within(table).getAllByRole("row")[1];
      expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("aria-disabled", "true");

      // Advance time between render and tap: Sign in must record 10:18, not 10:00.
      vi.setSystemTime(new Date("2026-11-23T15:18:00Z"));
      fireEvent.click(within(row1).getByRole("button", { name: "Sign in Client ABC123" }));
      await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(1));
      expect(api.saveAttendance).toHaveBeenNthCalledWith(1, "o1", [
        { clientId: "c1", attendance: "attended", absenceReason: null, absenceReasonCode: null, signIn: "10:18", signOut: null },
      ]);

      row1 = within(table).getAllByRole("row")[1];
      expect(within(row1).getByText("Signed in")).toBeInTheDocument();
      expect(within(row1).getByText("10:18 AM")).toBeInTheDocument();
      expect(within(row1).queryByRole("button", { name: "Did not attend" })).not.toBeInTheDocument();
      expect(within(row1).getByRole("button", { name: "Sign out Client ABC123" })).toBeInTheDocument();
      expect(within(row1).getByRole("button", { name: "Undo sign-in for Client ABC123" })).toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("aria-disabled", "false"));

      // Advance time again and tap Sign out.
      vi.setSystemTime(new Date("2026-11-23T16:05:00Z")); // 11:05 Eastern
      fireEvent.click(within(row1).getByRole("button", { name: "Sign out Client ABC123" }));
      await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(2));
      expect(api.saveAttendance).toHaveBeenNthCalledWith(2, "o1", [
        { clientId: "c1", attendance: "attended", absenceReason: null, absenceReasonCode: null, signIn: "10:18", signOut: "11:05" },
      ]);

      row1 = within(table).getAllByRole("row")[1];
      expect(within(row1).getByText("Signed out")).toBeInTheDocument();
      expect(within(row1).getByText("11:05 AM")).toBeInTheDocument();
      expect(within(row1).queryByRole("button", { name: "Did not attend" })).not.toBeInTheDocument();
      expect(within(row1).queryByRole("button", { name: "Sign out Client ABC123" })).not.toBeInTheDocument();
      expect(within(row1).getByRole("button", { name: "Undo sign-out for Client ABC123" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("legacy linked-shift client tap Sign in and Sign out clocks the client shift and refreshes", async () => {
    shifts.clockIn.mockReset();
    shifts.clockOut.mockReset();
    shifts.clockIn.mockResolvedValue({});
    shifts.clockOut.mockResolvedValue({});
    const initial = { ...session, roster: [entry("c1", "ABC123", {}), entry("c2", "DEF456", {})] };
    const signedInSession = { ...session, roster: [entry("c1", "ABC123", { clockedInAt: "2026-11-23T15:02:00Z" }), entry("c2", "DEF456", {})] };
    const signedOutSession = { ...session, roster: [entry("c1", "ABC123", { clockedInAt: "2026-11-23T15:02:00Z", clockedOutAt: "2026-11-23T18:00:00Z" }), entry("c2", "DEF456", {})] };
    api.listSessions.mockResolvedValueOnce([initial]);
    api.getSession.mockResolvedValueOnce(signedInSession).mockResolvedValueOnce(signedOutSession);

    renderPanel();
    const table = await screen.findByRole("table", { name: "Clients" });
    fireEvent.click(within(table).getByRole("button", { name: "Sign in Client ABC123" }));
    await waitFor(() => expect(shifts.clockIn).toHaveBeenCalledWith("s-c1", { attendance: true }));
    await waitFor(() => expect(api.getSession).toHaveBeenCalledWith("o1"));

    const signOutBtn = await within(table).findByRole("button", { name: "Sign out Client ABC123" });
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent("10:02 AM");
    fireEvent.click(signOutBtn);
    await waitFor(() => expect(shifts.clockOut).toHaveBeenCalledWith("s-c1", { attendance: true }));
    await waitFor(() => expect(api.getSession).toHaveBeenCalledTimes(2));
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent("1:00 PM");
    expect(within(table).getByRole("button", { name: "Undo sign-out for Client ABC123" })).toBeInTheDocument();
  });

  it("clamps per-staff Sign out time to signIn when device clock is earlier than signIn", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-11-23T15:10:00Z")); // 10:10 Eastern, earlier than 10:30 signIn
      const perStaff = {
        ...session,
        shiftModel: "perStaff" as const,
        roster: [{ ...entry("c1", "ABC123"), shiftId: null, attendance: "attended" as const, signIn: "10:30", signOut: null }],
      };
      api.listSessions.mockResolvedValueOnce([perStaff]);
      api.saveAttendance.mockResolvedValueOnce({ ...perStaff, roster: [{ ...perStaff.roster[0], signOut: "10:30" }] });

      renderPanel();
      const table = await screen.findByRole("table", { name: "Clients" });
      fireEvent.click(within(table).getByRole("button", { name: "Sign out Client ABC123" }));
      await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledWith("o1", [
        { clientId: "c1", attendance: "attended", absenceReason: null, absenceReasonCode: null, signIn: "10:30", signOut: "10:30" },
      ]));
    } finally {
      vi.useRealTimers();
    }
  });

  it("undoes sign-out and sign-in immediately for per-staff and non-EVV clients", async () => {
    const perStaffOut = {
      ...session,
      shiftModel: "perStaff" as const,
      roster: [{ ...entry("c1", "ABC123"), shiftId: null, attendance: "attended" as const, signIn: "10:02", signOut: "13:00" }],
    };
    const perStaffIn = {
      ...perStaffOut,
      roster: [{ ...perStaffOut.roster[0], signOut: null }],
    };
    const perStaffNone = {
      ...perStaffOut,
      roster: [{ ...perStaffOut.roster[0], attendance: "scheduled" as const, signIn: null, signOut: null }],
    };
    api.listSessions.mockResolvedValueOnce([perStaffOut]);
    api.saveAttendance.mockResolvedValueOnce(perStaffIn).mockResolvedValueOnce(perStaffNone);

    const { unmount } = renderPanel();
    const table = await screen.findByRole("table", { name: "Clients" });
    expect(within(table).queryByRole("button", { name: "Did not attend" })).not.toBeInTheDocument();

    fireEvent.click(within(table).getByRole("button", { name: "Undo sign-out for Client ABC123" }));
    await waitFor(() => expect(api.saveAttendance).toHaveBeenNthCalledWith(1, "o1", [
      { clientId: "c1", attendance: "attended", absenceReason: null, absenceReasonCode: null, signIn: "10:02", signOut: null },
    ]));
    expect(await within(table).findByRole("button", { name: "Undo sign-in for Client ABC123" })).toBeInTheDocument();
    expect(within(table).queryByRole("button", { name: "Did not attend" })).not.toBeInTheDocument();

    fireEvent.click(within(table).getByRole("button", { name: "Undo sign-in for Client ABC123" }));
    await waitFor(() => expect(api.saveAttendance).toHaveBeenNthCalledWith(2, "o1", [
      { clientId: "c1", attendance: "scheduled", absenceReason: null, absenceReasonCode: null, signIn: null, signOut: null },
    ]));
    expect(await within(table).findByRole("button", { name: "Did not attend" })).toBeInTheDocument();
    expect(within(table).getByText("Not arrived")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("aria-disabled", "true"));
    unmount();

    // Non-EVV linked shift (clockedInAt/clockedOutAt on shift, signIn/signOut null on entry).
    const linkedOut = { ...session, roster: [entry("c1", "ABC123", { clockedInAt: "2026-11-23T15:02:00Z", clockedOutAt: "2026-11-23T18:00:00Z" })] };
    const linkedIn = { ...session, roster: [entry("c1", "ABC123", { clockedInAt: "2026-11-23T15:02:00Z" })] };
    const linkedNone = { ...session, roster: [entry("c1", "ABC123", {})] };
    api.listSessions.mockResolvedValueOnce([linkedOut]);
    api.saveAttendance.mockResolvedValueOnce(linkedIn).mockResolvedValueOnce(linkedNone);

    renderPanel();
    const linkedTable = await screen.findByRole("table", { name: "Clients" });
    fireEvent.click(within(linkedTable).getByRole("button", { name: "Undo sign-out for Client ABC123" }));
    await waitFor(() => expect(api.saveAttendance).toHaveBeenNthCalledWith(3, "o1", [
      { clientId: "c1", attendance: "attended", absenceReason: null, absenceReasonCode: null, signIn: "10:02", signOut: null },
    ]));
    fireEvent.click(await within(linkedTable).findByRole("button", { name: "Undo sign-in for Client ABC123" }));
    await waitFor(() => expect(api.saveAttendance).toHaveBeenNthCalledWith(4, "o1", [
      { clientId: "c1", attendance: "scheduled", absenceReason: null, absenceReasonCode: null, signIn: null, signOut: null },
    ]));
    expect(await within(linkedTable).findByRole("button", { name: "Did not attend" })).toBeInTheDocument();
  });

  it("resets Did not attend via Mark present (dropping unsaved draft or resetting saved absence to scheduled)", async () => {
    renderPanel();
    const table = await screen.findByRole("table", { name: "Clients" });
    fireEvent.click(within(table).getAllByRole("button", { name: "Did not attend" })[0]);
    fireEvent.click(screen.getByLabelText("Illness"));
    fireEvent.click(screen.getByRole("button", { name: "Mark did not attend" }));
    expect(screen.getByText("1 unsaved change")).toBeInTheDocument();

    // Unsaved draft absence: Mark present drops the draft cleanly without leaving unsaved changes.
    fireEvent.click(within(table).getByRole("button", { name: "Mark present" }));
    expect(screen.getByText("No changes yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save attendance" })).toBeDisabled();
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent("Not arrived");
    expect(within(table).getByRole("button", { name: "Sign in Client ABC123" })).toBeInTheDocument();
    expect(api.saveAttendance).not.toHaveBeenCalled();

    // Server-saved absence: Mark present queues a reset to scheduled, shows Save to sign in hint, and keeps Start trip disabled.
    const savedAbsent = {
      ...session,
      roster: [{ ...entry("c1", "ABC123"), attendance: "absent" as const, absenceReasonCode: "illness" as const, absenceReason: "Sick" }],
    };
    api.listSessions.mockResolvedValueOnce([savedAbsent]);
    renderPanel();
    const markBtns = await screen.findAllByRole("button", { name: "Mark present" });
    fireEvent.click(markBtns[0]);
    expect(screen.getByText("Save to sign in")).toBeInTheDocument();
    const saveBtns = screen.getAllByRole("button", { name: "Save attendance" });
    const enabledSave = saveBtns.find((b) => !(b as HTMLButtonElement).disabled)!;
    fireEvent.click(enabledSave);
    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledWith("o1", [
      expect.objectContaining({ clientId: "c1", attendance: "scheduled", absenceReason: null, absenceReasonCode: null, signIn: null, signOut: null }),
    ], undefined));
  });

  it("disables Did not attend and Mark present while clocking or saving", async () => {
    let resolveSave: (value: unknown) => void = () => undefined;
    const mixed = {
      ...session,
      shiftModel: "perStaff" as const,
      roster: [
        { ...entry("c1", "ABC123"), shiftId: null },
        { ...entry("c2", "DEF456"), shiftId: null, attendance: "absent" as const, absenceReasonCode: "illness" as const, absenceReason: "Sick" },
      ],
    };
    api.listSessions.mockResolvedValueOnce([mixed]);
    api.saveAttendance.mockReturnValueOnce(new Promise((r) => { resolveSave = r; }));

    renderPanel();
    const table = await screen.findByRole("table", { name: "Clients" });
    const dnaBtn = within(table).getByRole("button", { name: "Did not attend" });
    const markPresentBtn = within(table).getByRole("button", { name: "Mark present" });
    expect(dnaBtn).toBeEnabled();
    expect(markPresentBtn).toBeEnabled();

    fireEvent.click(within(table).getByRole("button", { name: "Sign in Client ABC123" }));
    expect(dnaBtn).toBeDisabled();
    expect(markPresentBtn).toBeDisabled();

    await act(async () => resolveSave({
      ...mixed,
      roster: [{ ...mixed.roster[0], attendance: "attended", signIn: "10:00", signOut: null }, mixed.roster[1]],
    }));
    await waitFor(() => expect(markPresentBtn).toBeEnabled());
  });

  it("allows signing out a legacy signed-in row without a shiftId via roster mark", async () => {
    shifts.clockOut.mockReset();
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-11-23T16:15:00Z")); // 11:15 Eastern
      const shiftlessLegacy = {
        ...session,
        roster: [{ ...entry("c1", "ABC123"), shiftId: null, attendance: "attended" as const, signIn: "10:00", signOut: null }],
      };
      api.listSessions.mockResolvedValueOnce([shiftlessLegacy]);
      api.saveAttendance.mockResolvedValueOnce({
        ...shiftlessLegacy,
        roster: [{ ...shiftlessLegacy.roster[0], signOut: "11:15" }],
      });

      renderPanel();
      const table = await screen.findByRole("table", { name: "Clients" });
      const signOutBtn = within(table).getByRole("button", { name: "Sign out Client ABC123" });
      fireEvent.click(signOutBtn);

      await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledWith("o1", [
        { clientId: "c1", attendance: "attended", absenceReason: null, absenceReasonCode: null, signIn: "10:00", signOut: "11:15" },
      ]));
      expect(shifts.clockOut).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("preserves late/left_early attendance when signing out on per-staff outings", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-11-23T16:30:00Z")); // 11:30 Eastern
      const perStaffLate = {
        ...session,
        shiftModel: "perStaff" as const,
        roster: [
          { ...entry("c1", "ABC123"), shiftId: null, attendance: "late" as const, signIn: "10:20", signOut: null },
        ],
      };
      api.listSessions.mockResolvedValueOnce([perStaffLate]);
      api.saveAttendance.mockResolvedValueOnce({
        ...perStaffLate,
        roster: [{ ...perStaffLate.roster[0], signOut: "11:30" }],
      });

      renderPanel();
      const table = await screen.findByRole("table", { name: "Clients" });
      fireEvent.click(within(table).getByRole("button", { name: "Sign out Client ABC123" }));
      await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledWith("o1", [
        { clientId: "c1", attendance: "late", absenceReason: null, absenceReasonCode: null, signIn: "10:20", signOut: "11:30" },
      ]));
    } finally {
      vi.useRealTimers();
    }
  });
});

it("keeps client times read-only, preserves EVV tooltips, and hides undo/absent actions on EVV-clocked rows", async () => {
  const clocks = { clockedInAt: "2026-11-23T15:02:00Z", clockedOutAt: "2026-11-23T18:00:00Z" };
  const nonEvvOut = entry("c1", "ABC123", clocks);
  const evvIn = { ...entry("c2", "DEF456", { clockedInAt: clocks.clockedInAt }), shift: { signInMethod: "clock" as const, clockedInAt: clocks.clockedInAt, clockedOutAt: null, clockMethod: "gps", shiftStatus: "in_progress" } };
  const evvOut = { ...entry("c3", "GHI789", clocks), shift: { signInMethod: "clock" as const, ...clocks, clockMethod: "gps", shiftStatus: "completed" } };
  api.listSessions.mockResolvedValue([{ ...session, roster: [nonEvvOut, evvIn, evvOut] }]);
  renderPanel();
  const table = await screen.findByRole("table", { name: "Clients" });
  const rows = within(table).getAllByRole("row");

  // No manual time inputs for any client on the staff sheet.
  expect(screen.queryByLabelText(/Sign (in|out) time for Client/)).not.toBeInTheDocument();

  // Non-EVV signed-out row shows formatted times + Undo sign-out, no Did not attend.
  expect(rows[1]).toHaveTextContent("10:02 AM");
  expect(rows[1]).toHaveTextContent("1:00 PM");
  expect(within(rows[1]).getByRole("button", { name: "Undo sign-out for Client ABC123" })).toBeInTheDocument();
  expect(within(rows[1]).queryByRole("button", { name: "Did not attend" })).not.toBeInTheDocument();

  // EVV signed-in row shows EVV tooltip + Sign out, no Undo sign-in, no Did not attend.
  expect(within(rows[2]).getAllByTitle("Correct EVV times with a manual timesheet")).toHaveLength(1);
  expect(within(rows[2]).getByRole("button", { name: "Sign out Client DEF456" })).toBeInTheDocument();
  expect(within(rows[2]).queryByRole("button", { name: /Undo sign-in/ })).not.toBeInTheDocument();
  expect(within(rows[2]).queryByRole("button", { name: "Did not attend" })).not.toBeInTheDocument();

  // EVV signed-out row shows EVV tooltips on both times and NO action buttons.
  expect(within(rows[3]).getAllByTitle("Correct EVV times with a manual timesheet")).toHaveLength(2);
  expect(within(rows[3]).queryByRole("button")).not.toBeInTheDocument();
});

describe("Dec 16 live outing regressions", () => {
  it("Bug 2: disables Start trip and Start another trip when clients are signed out, outing is completed, or viewer is support staff", async () => {
    const out = { clockedInAt: "2026-11-23T15:02:00Z", clockedOutAt: "2026-11-23T18:00:00Z" };
    // All clients signed out -> Start trip disabled, Start another trip disabled with tooltip.
    api.listSessions.mockResolvedValueOnce([{ ...session, roster: [entry("c1", "ABC123", out), entry("c2", "DEF456", out)] }]);
    const first = renderPanel();
    await screen.findByText("Client ABC123");
    await waitFor(() => expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("aria-disabled", "true"));
    expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("title", "Sign in a client to start a trip");
    act(() => setLiveTrip({ trip: null, ended: trip({ status: "ended", endedAt: new Date().toISOString() }) }));
    const anotherDisabled = screen.getByRole("button", { name: "Start another trip" });
    expect(anotherDisabled).toBeDisabled();
    expect(anotherDisabled).toHaveAttribute("title", "Sign in a client to start a trip");
    first.unmount();

    // Completed outing -> Start trip disabled with "Outing is completed" and Start another trip hidden.
    api.listSessions.mockResolvedValueOnce([{ ...session, status: "completed", roster: [entry("c1", "ABC123", { clockedInAt: "2026-11-23T15:02:00Z" })] }]);
    const second = renderPanel();
    await screen.findByText("Client ABC123");
    await waitFor(() => expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("aria-disabled", "true"));
    expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("title", "Outing is completed");
    act(() => setLiveTrip({ trip: null, ended: trip({ status: "ended", endedAt: new Date().toISOString() }) }));
    expect(screen.queryByRole("button", { name: "Start another trip" })).not.toBeInTheDocument();
    second.unmount();

    // Support staff (!viewerIsLead) even with a signed-in client -> Start trip disabled with lead-only tooltip.
    auth.user = { uid: "u2", profile: { id: "e2" } };
    api.listSessions.mockResolvedValueOnce([{ ...session, roster: [entry("c1", "ABC123", { clockedInAt: "2026-11-23T15:02:00Z" })] }]);
    const third = renderPanel();
    await screen.findByText("Client ABC123");
    await waitFor(() => expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("aria-disabled", "true"));
    expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("title", "Only the lead can start a trip");
    act(() => setLiveTrip({ trip: null, ended: trip({ status: "ended", endedAt: new Date().toISOString() }) }));
    const anotherSupport = screen.getByRole("button", { name: "Start another trip" });
    expect(anotherSupport).toBeDisabled();
    expect(anotherSupport).toHaveAttribute("title", "Only the lead can start a trip");
    third.unmount();

    // Lead with client marked present without explicit clock times and without signOut -> Start trip enabled.
    auth.user = { uid: "u1", profile: { id: "e1" } };
    api.listSessions.mockResolvedValueOnce([{ ...session, roster: [{ ...entry("c1", "ABC123"), attendance: "attended" as const, signIn: null, signOut: null }] }]);
    renderPanel();
    await screen.findByText("Client ABC123");
    await waitFor(() => expect(screen.getByRole("button", { name: "Start trip" })).toHaveAttribute("aria-disabled", "false"));
  });

  it("Bug 3: labels viewer timezone when outside Eastern, formats Completed at via viewerTimeZone, and shows zone on weekly logs due", async () => {
    viewerZoneMock.value = "Europe/London";
    const done = {
      ...session,
      status: "completed" as const,
      completedAt: "2026-11-23T18:10:00Z", // 1:10 PM EST / 6:10 PM GMT
      roster: [entry("c1", "ABC123", { clockedInAt: "2026-11-23T15:02:00Z", clockedOutAt: "2026-11-23T18:00:00Z" })],
    };
    api.listSessions.mockResolvedValueOnce([done]);
    const gmt = renderPanel();
    await screen.findByText("Client ABC123");
    expect(screen.getByText("3:00 PM – 6:00 PM GMT")).toBeInTheDocument();
    expect(screen.getByText("Times in GMT")).toBeInTheDocument();
    expect(screen.getByText("Completed at 6:10 PM GMT. Attendance is locked.")).toBeInTheDocument();
    gmt.unmount();

    // When viewer IS in Eastern, no extra "Times in ..." pill and Completed at uses viewerTimeZone (1:10 PM).
    viewerZoneMock.value = "America/New_York";
    api.listSessions.mockResolvedValueOnce([done]);
    const est = renderPanel();
    await screen.findByText("Client ABC123");
    expect(screen.getByText("10:00 AM – 1:00 PM")).toBeInTheDocument();
    expect(screen.queryByText(/^Times in /)).not.toBeInTheDocument();
    expect(screen.getByText("Completed at 1:10 PM. Attendance is locked.")).toBeInTheDocument();
    est.unmount();

    // Weekly log grid and week list both show the agency compliance deadline in Eastern time with zone label.
    viewerZoneMock.value = "Europe/London";
    const weekWithDue = {
      weekStart: "2026-12-14", weekEnd: "2026-12-20", dueAt: "2026-12-21T22:00:00Z",
      rows: [{
        id: "w-flag", clientId: "c1", clientRef: "ABC123", program: "ci" as const,
        weekStart: "2026-12-14", weekEnd: "2026-12-20", dueAt: "2026-12-21T22:00:00Z",
        days: { "2026-12-14": "submitted" as const }, state: "on_track" as const,
        daysAttended: 1, logsRequired: 1, logsSubmitted: 1, logsApproved: 0,
        missingDates: [], incompleteDates: [], goalCoverage: {},
        flags: [{ code: "note_needs_review", date: "2026-12-14" }],
        responsibleEmployeeIds: [], shiftIds: [], locations: [], goalsApproved: true,
      }],
    };
    const { container: gridContainer, unmount: unmountGrid } = render(<MemoryRouter><CiWeeklyLogGrid week={weekWithDue} /></MemoryRouter>);
    expect(gridContainer.textContent).toMatch(/logs due .*(EST|GMT-5)/);
    expect(within(gridContainer).getByTitle("Activity log needs review")).toBeInTheDocument();
    unmountGrid();

    const { container: listContainer } = render(<MemoryRouter><CiWeekList week={weekWithDue} /></MemoryRouter>);
    expect(listContainer.textContent).toMatch(/logs due .*(EST|GMT-5)/);
  });

  it("Bug 5: reports accurate combined people count, staff-only toast, client-only toast, and partial failure toast", async () => {
    // Lead + 3 clients signed out together on per-staff outing -> "Signed out 4 people" (one toast).
    const perStaffIn = {
      ...session,
      shiftModel: "perStaff" as const,
      staffAttendance: { e1: { signIn: "09:55", signOut: null } },
      roster: [
        { ...entry("c1", "ABC123"), shiftId: null, attendance: "attended" as const, signIn: "10:00", signOut: null },
        { ...entry("c2", "DEF456"), shiftId: null, attendance: "attended" as const, signIn: "10:00", signOut: null },
        { ...entry("c3", "GHI789"), shiftId: null, attendance: "attended" as const, signIn: "10:00", signOut: null },
      ],
    };
    api.listSessions.mockResolvedValueOnce([perStaffIn]);
    api.saveAttendance.mockImplementation(async () => perStaffIn);
    const first = renderPanel();
    await screen.findByText("Client ABC123");
    fireEvent.click(screen.getByRole("button", { name: "Sign out everyone" }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy).toHaveBeenCalledWith({ title: "Signed out 4 people" });
    first.unmount();

    // Staff-only action (support staff signing themselves in from the main button) -> "Signed in".
    toastSpy.mockReset();
    auth.user = { uid: "u2", profile: { id: "e2" } };
    api.listSessions.mockResolvedValueOnce([session]);
    api.saveAttendance.mockResolvedValueOnce({ ...session, staffAttendance: { e2: { signIn: "10:00", signOut: null } } });
    const second = renderPanel();
    await screen.findByText("Client ABC123");
    const progressRegion = screen.getByRole("region", { name: "Progress" });
    fireEvent.click(within(progressRegion).getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy).toHaveBeenCalledWith({ title: "Signed in" });
    second.unmount();

    // Client-only single tap preserves "Signed in 1 client".
    toastSpy.mockReset();
    auth.user = { uid: "u1", profile: { id: "e1" } };
    const perStaffNone = { ...session, shiftModel: "perStaff" as const, roster: [{ ...entry("c1", "ABC123"), shiftId: null }] };
    api.listSessions.mockResolvedValueOnce([perStaffNone]);
    api.saveAttendance.mockResolvedValueOnce({ ...perStaffNone, roster: [{ ...perStaffNone.roster[0], attendance: "attended", signIn: "10:00" }] });
    const third = renderPanel();
    const table = await screen.findByRole("table", { name: "Clients" });
    fireEvent.click(within(table).getByRole("button", { name: "Sign in Client ABC123" }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy).toHaveBeenCalledWith({ title: "Signed in 1 client" });
    third.unmount();

    // Legacy combined sign-in with partial client failure reports total including staff with destructive variant.
    toastSpy.mockReset();
    shifts.clockIn.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("boom"));
    api.getSession.mockResolvedValue(session);
    api.saveAttendance.mockResolvedValueOnce({ ...session, staffAttendance: { e1: { signIn: "10:00", signOut: null } } });
    api.listSessions.mockResolvedValueOnce([{ ...session, roster: [entry("c1", "ABC123", {}), entry("c2", "DEF456", {})] }]);
    renderPanel();
    await screen.findByText("Client ABC123");
    fireEvent.click(screen.getByRole("button", { name: "Sign everyone in" }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledTimes(1));
    expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({
      title: "Signed in 2 of 3",
      variant: "destructive",
    }));
  });

  it("Bug 6: anchors Previous/Next week in WeekBody to week.weekStart without jumping to mid-week dates", async () => {
    let resolvePrev: (w: unknown) => void = () => undefined;
    let resolveNext: (w: unknown) => void = () => undefined;
    api.weeklyStatus
      .mockResolvedValueOnce({ weekStart: "2026-12-14", weekEnd: "2026-12-20", dueAt: null, rows: [] })
      .mockReturnValueOnce(new Promise((r) => { resolvePrev = r; }))
      .mockReturnValueOnce(new Promise((r) => { resolveNext = r; }));

    renderPanel({ date: "2026-12-16", view: "week" });
    await waitFor(() => expect(api.weeklyStatus).toHaveBeenCalledWith({ weekStart: "2026-12-16", program: "ci" }, expect.anything()));
    expect(await screen.findByText(/Week of .*14/)).toBeInTheDocument();

    // Stepping back from Week of Dec 14 (with Wed initialDate Dec 16) anchors to Dec 7, never flashing Dec 9.
    fireEvent.click(screen.getByRole("button", { name: "Previous week" }));
    expect(screen.getByText(/Week of .*7/)).toBeInTheDocument();
    expect(screen.queryByText(/Week of .*9/)).not.toBeInTheDocument();
    await waitFor(() => expect(api.weeklyStatus).toHaveBeenNthCalledWith(2, { weekStart: "2026-12-07", program: "ci" }, expect.anything()));
    await act(async () => resolvePrev({ weekStart: "2026-12-07", weekEnd: "2026-12-13", dueAt: null, rows: [] }));
    expect(screen.getByText(/Week of .*7/)).toBeInTheDocument();

    // Stepping forward anchors to Dec 14, never flashing Dec 16.
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.getByText(/Week of .*14/)).toBeInTheDocument();
    expect(screen.queryByText(/Week of .*16/)).not.toBeInTheDocument();
    await waitFor(() => expect(api.weeklyStatus).toHaveBeenNthCalledWith(3, { weekStart: "2026-12-14", program: "ci" }, expect.anything()));
    await act(async () => resolveNext({ weekStart: "2026-12-14", weekEnd: "2026-12-20", dueAt: null, rows: [] }));
    expect(screen.getByText(/Week of .*14/)).toBeInTheDocument();
  });

  it("M4: prompts before discarding unsaved attendance or guest drafts on date and outing switches", async () => {
    const secondOuting = {
      ...session,
      id: "o2",
      startTime: "14:00",
      endTime: "16:00",
      location: { name: "Riverside park" },
      roster: [entry("c3", "GHI789")],
    };
    const nextDayOuting = {
      ...session,
      id: "o3",
      date: "2026-11-24",
      location: { name: "Art museum" },
      roster: [entry("c4", "JKL012")],
    };
    api.listSessions
      .mockResolvedValueOnce([session, secondOuting])
      .mockResolvedValueOnce([nextDayOuting]);

    const confirmSpy = vi.spyOn(window, "confirm");
    try {
      renderPanel();
      expect(await screen.findByText("Client ABC123")).toBeInTheDocument();

      // Create an unsaved attendance draft (does not change guests.length or canStartTrip, testing non-stale dirty state in header).
      fireEvent.click(screen.getAllByText("Did not attend", { selector: "button" })[0]);
      fireEvent.click(screen.getByLabelText("Illness"));
      fireEvent.click(screen.getByRole("button", { name: "Mark did not attend" }));
      expect(screen.getByText("1 unsaved change")).toBeInTheDocument();

      // Cancelling confirm on Previous day, Next day, and Date input keeps current date and unsaved draft.
      confirmSpy.mockReturnValueOnce(false);
      fireEvent.click(screen.getByRole("button", { name: "Previous day" }));
      expect(confirmSpy).toHaveBeenLastCalledWith("Leave without saving this attendance?");
      expect(screen.getByLabelText("Date")).toHaveValue("2026-11-23");
      expect(screen.getByText("1 unsaved change")).toBeInTheDocument();
      expect(api.listSessions).toHaveBeenCalledTimes(1);

      confirmSpy.mockReturnValueOnce(false);
      fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-11-25" } });
      expect(screen.getByLabelText("Date")).toHaveValue("2026-11-23");
      expect(screen.getByText("1 unsaved change")).toBeInTheDocument();

      // Clicking the already-selected outing tab does not prompt or clear drafts.
      const outingTabs = screen.getByRole("tablist", { name: "Outings" });
      confirmSpy.mockClear();
      fireEvent.click(within(outingTabs).getByRole("tab", { name: /Central library/ }));
      expect(confirmSpy).not.toHaveBeenCalled();
      expect(screen.getByText("1 unsaved change")).toBeInTheDocument();

      // Cancelling confirm on another outing tab preserves current outing and draft.
      confirmSpy.mockReturnValueOnce(false);
      fireEvent.click(within(outingTabs).getByRole("tab", { name: /Riverside park/ }));
      expect(confirmSpy).toHaveBeenLastCalledWith("Leave without saving this attendance?");
      expect(screen.getByText("Client ABC123")).toBeInTheDocument();
      expect(screen.getByText("1 unsaved change")).toBeInTheDocument();

      // Accepting confirm on another outing tab switches outing and clears draft.
      confirmSpy.mockReturnValueOnce(true);
      fireEvent.click(within(outingTabs).getByRole("tab", { name: /Riverside park/ }));
      expect(screen.getByText("Client GHI789")).toBeInTheDocument();
      expect(screen.getByText("No changes yet")).toBeInTheDocument();

      // Create an unsaved guest draft, cancel Next day (preserves guest), then accept Next day (navigates and clears).
      fireEvent.change(screen.getByLabelText("Guest name"), { target: { value: "Sam" } });
      fireEvent.click(screen.getByRole("button", { name: "Add guest" }));
      expect(screen.getByText("Sam")).toBeInTheDocument();
      expect(screen.getByText("1 unsaved change")).toBeInTheDocument();

      confirmSpy.mockReturnValueOnce(false);
      fireEvent.click(screen.getByRole("button", { name: "Next day" }));
      expect(screen.getByLabelText("Date")).toHaveValue("2026-11-23");
      expect(screen.getByText("Sam")).toBeInTheDocument();

      confirmSpy.mockReturnValueOnce(true);
      fireEvent.click(screen.getByRole("button", { name: "Next day" }));
      expect(await screen.findByText("Client JKL012")).toBeInTheDocument();
      expect(screen.getByLabelText("Date")).toHaveValue("2026-11-24");
      expect(api.listSessions).toHaveBeenLastCalledWith({ from: "2026-11-24", to: "2026-11-24", program: "ci" }, expect.anything());
      expect(screen.getByText("No changes yet")).toBeInTheDocument();
    } finally {
      confirmSpy.mockRestore();
    }
  });

  it("allows completing a shift when readyToComplete is true even with empty staffAttendance", async () => {
    const out = { clockedInAt: "2026-11-23T15:02:00Z", clockedOutAt: "2026-11-23T18:00:00Z" };
    const readyViaEvv = {
      ...session,
      status: "in_progress" as const,
      staffAttendance: {},
      readyToComplete: true,
      roster: [entry("c1", "ABC123", out), entry("c2", "DEF456", out)],
    };
    api.listSessions.mockResolvedValueOnce([readyViaEvv]);
    api.completeSession.mockResolvedValueOnce({ ...readyViaEvv, status: "completed", completedAt: "2026-11-23T18:10:00Z" });

    renderPanel();
    const completeBtn = await screen.findByRole("button", { name: "Complete shift" });
    expect(completeBtn).toBeEnabled();

    // Unsaved draft disables Complete shift until cleared.
    fireEvent.change(screen.getByLabelText("Guest name"), { target: { value: "Guest" } });
    fireEvent.click(screen.getByRole("button", { name: "Add guest" }));
    expect(completeBtn).toBeDisabled();
    expect(completeBtn).toHaveAttribute("title", "Save attendance first");

    fireEvent.click(screen.getByRole("button", { name: "Undo changes" }));
    expect(completeBtn).toBeEnabled();

    fireEvent.click(completeBtn);
    await waitFor(() => expect(api.completeSession).toHaveBeenCalledWith("o1"));
  });
});
