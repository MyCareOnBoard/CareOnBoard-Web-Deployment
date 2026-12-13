import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CiAttendancePanel } from "./CiAttendancePanel";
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
vi.mock("@/lib/api/ci-tracker", async () => ({
  ...(await vi.importActual<typeof import("@/lib/api/ci-tracker")>("@/lib/api/ci-tracker")),
  ciApi: api,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
// Expected times are New York wall clock; pin the viewer so the suite passes on any machine zone.
vi.mock("@/lib/shift-time", async (orig) => ({ ...(await orig<typeof import("@/lib/shift-time")>()), viewerTimeZone: () => "America/New_York" }));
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

    fireEvent.click(screen.getAllByText("Did not attend", { selector: "button" })[1]);
    const confirm = screen.getByText("Mark did not attend");
    expect(confirm).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Illness"));
    fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: "Sick" } });
    fireEvent.click(confirm);
    fireEvent.change(screen.getByLabelText("Sign in time for Client ABC123"), { target: { value: "10:05" } });
    expect(screen.getByText("2 unsaved changes")).toBeInTheDocument();
    expect(screen.getByText("1 of 4 signed in")).toBeInTheDocument();
    fireEvent.click(saveButton);

    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(1));
    const marks = api.saveAttendance.mock.calls[0][1] as Array<{ clientId: string; attendance: string; signIn: string | null; absenceReason: string | null; absenceReasonCode?: string | null }>;
    expect(marks.find((m) => m.clientId === "c1")).toMatchObject({ attendance: "attended", signIn: "10:05" });
    expect(marks.find((m) => m.clientId === "c2")).toMatchObject({ attendance: "absent", absenceReason: "Sick", absenceReasonCode: "illness" });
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

  it("lists clients as table rows, never by name", async () => {
    renderPanel();
    const table = await screen.findByRole("table", { name: "Clients" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(within(rows[1]).getByText("Client ABC123")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Not arrived")).toBeInTheDocument();
    expect(within(rows[1]).getByLabelText("Sign out time for Client ABC123")).toBeInTheDocument();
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

  it("lets the lead complete the shift only once everyone is signed out", async () => {
    api.listSessions.mockResolvedValueOnce([{ ...session, status: "in_progress", readyToComplete: false }]);
    const { unmount } = renderPanel();
    expect(await screen.findByRole("button", { name: "Complete shift" })).toBeDisabled();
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
});

it("keeps recorded EVV times read-only and uses the returned attendance correction", async () => {
  const clocks = { clockedInAt: "2026-11-23T15:02:00Z", clockedOutAt: "2026-11-23T18:00:00Z" };
  const attendance = entry("c1", "ABC123", clocks);
  const evv = { ...entry("c2", "DEF456", clocks), shift: { ...attendance.shift, signInMethod: "clock", ...clocks } };
  api.listSessions.mockResolvedValue([{ ...session, roster: [attendance, evv] }]);
  api.saveAttendance.mockResolvedValue({ ...session, roster: [entry("c1", "ABC123", { ...clocks, clockedOutAt: "2026-11-23T17:46:00Z" }), evv] });
  renderPanel();
  const editable = await screen.findByLabelText("Sign out time for Client ABC123");
  expect(screen.queryByLabelText("Sign in time for Client DEF456")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Sign out time for Client DEF456")).not.toBeInTheDocument();
  expect(screen.getAllByTitle("Correct EVV times with a manual timesheet")).toHaveLength(2);
  fireEvent.change(editable, { target: { value: "12:45" } });
  fireEvent.click(screen.getByRole("button", { name: "Save attendance" }));
  await waitFor(() => expect(editable).toHaveValue("12:46"));
  const [, marks] = api.saveAttendance.mock.calls[0];
  expect(marks).toEqual([expect.objectContaining({ clientId: "c1", signOut: "12:45", attendance: "attended" })]);
  expect(marks[0]).not.toHaveProperty("signIn");
});
