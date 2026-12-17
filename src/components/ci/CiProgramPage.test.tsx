import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  listSessions: vi.fn(),
  saveAttendance: vi.fn(),
  completeSession: vi.fn(),
  dashboard: vi.fn(),
  programShifts: vi.fn(),
  markShiftAttendance: vi.fn(),
  getSettings: vi.fn(),
  saveSettings: vi.fn(),
  listLocations: vi.fn(),
}));

const childCallbacks = vi.hoisted(() => ({
  oneToOneOnChanged: undefined as (() => void) | undefined,
  settingsOnSaved: undefined as ((settings: unknown) => void) | undefined,
}));

vi.mock("@/lib/api/ci-tracker", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/ci-tracker")>();
  return {
    ...actual,
    ciApi: { ...actual.ciApi, ...api },
    listProgramStaff: vi.fn().mockResolvedValue([{ id: "e1", fullName: "Ama Boateng" }]),
  };
});
// Times show on the viewer's clock; tests default to an Eastern viewer so stored times read as-is.
const viewer = vi.hoisted(() => ({ zone: "America/New_York" }));
vi.mock("@/lib/shift-time", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/shift-time")>()),
  viewerTimeZone: () => viewer.zone,
}));
vi.mock("@/utils/auth", () => ({ useAuth: () => ({ user: { agencyId: "agency-1", userType: "agency" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/hooks/useEffectiveAgencyMode", () => ({ useEffectiveAgencyMode: () => "ddd" }));
vi.mock("@/components/ci/CiOneToOneSheet", () => ({
  CiOneToOneSheet: ({ onChanged }: { onChanged?: () => void }) => {
    childCallbacks.oneToOneOnChanged = onChanged;
    return null;
  },
}));
vi.mock("@/components/movements/AgencyTrips", () => ({ AgencyTrips: () => null }));
vi.mock("@/components/ci/CiWeeklyLogGrid", () => ({
  CiWeeklyLogGrid: ({ week }: { week: { weekStart: string; rows: Array<{ clientRef: string }> } | null }) => (
    <div data-testid="weekly-log-grid">{week ? `${week.weekStart}:${week.rows.map((r) => r.clientRef).join(",")}` : "loading-week"}</div>
  ),
}));
vi.mock("@/pages/shared/notes/SubmittedNoteModal", () => ({
  default: ({ submissionId, readOnly }: { submissionId: string; readOnly: boolean }) => <div role="dialog" aria-label="Submitted note">{`${submissionId}:${readOnly ? "read-only" : "editable"}`}</div>,
}));
vi.mock("@/components/ci/CiAddClientPanel", () => ({ CiAddClientPanel: () => null }));
vi.mock("@/components/ci/CiSettingsDialog", () => ({
  CiSettingsDialog: ({ onSaved }: { onSaved?: (settings: unknown) => void }) => {
    childCallbacks.settingsOnSaved = onSaved;
    return null;
  },
}));

import { CiProgramPage } from "./CiProgramPage";
import type { CiDashboard, CiRosterEntry, CiSession, CiSettings } from "@/lib/api/ci-tracker";

const makeEntry = (overrides: Partial<CiRosterEntry> = {}): CiRosterEntry => ({
  clientId: "c1",
  clientRef: "ABC123",
  clientName: "Alice Adams",
  shiftId: "s-c1",
  attendance: "scheduled",
  absenceReason: null,
  absenceReasonCode: null,
  signIn: null,
  signOut: null,
  markedAt: null,
  noteState: null,
  goalsApproved: true,
  shift: null,
  ...overrides,
});

const makeSession = (roster: CiRosterEntry[], overrides: Partial<CiSession> = {}): CiSession => ({
  id: "o1",
  program: "ci",
  date: "2026-12-10",
  startTime: "09:00",
  endTime: "12:00",
  timeZone: "America/New_York",
  serviceCode: "H2015-CI",
  location: { name: "Central park" },
  leadEmployeeId: "e1",
  employeeIds: ["e1"],
  status: "in_progress",
  notes: "",
  cancelReason: null,
  roster,
  guests: [],
  counts: { total: roster.length, attended: 0, absent: 0, scheduled: roster.length },
  ...overrides,
});

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/agency/community-inclusion?date=2026-12-10"]}>
      <CiProgramPage program="ci" />
    </MemoryRouter>,
  );

describe("CiProgramPage attendance actions", () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    childCallbacks.oneToOneOnChanged = undefined;
    childCallbacks.settingsOnSaved = undefined;
    api.dashboard.mockResolvedValue(null);
    viewer.zone = "America/New_York";
  });

  it("shows outing, attendance and staff times on the viewer's clock with the zone, and each staff member's state", async () => {
    viewer.zone = "UTC";
    const completed = makeSession([
      makeEntry({ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null, attendance: "attended", signIn: "10:02", signOut: "13:00" }),
    ], {
      status: "completed",
      shiftModel: "perStaff",
      employeeIds: ["e1", "e2"],
      staffNames: { e1: "Ama Boateng", e2: "Kofi Mensah" },
      staffShiftClock: { e1: { clockedInAt: "2026-12-10T15:00:00Z", clockedOutAt: "2026-12-10T18:05:00Z" } },
    });
    api.listSessions.mockResolvedValue([completed]);

    renderPage();
    await screen.findByText("Alice Adams");
    const table = screen.getByRole("table");

    // 09:00-12:00 Eastern on 10 Dec is 14:00-17:00 UTC.
    expect(screen.getByText("2:00 PM – 5:00 PM UTC")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Central park · 2:00 PM UTC" })).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: "Attendance (UTC)" })).toBeInTheDocument();
    expect(within(table).getByText("3:02 PM")).toBeInTheDocument();
    expect(within(table).getByText("6:00 PM")).toBeInTheDocument();
    // The lead signed out; the support staff member never signed in, which blocks nothing.
    expect(screen.getByText("Signed out 6:05 PM")).toBeInTheDocument();
    expect(screen.getByText(/Kofi Mensah/)).toBeInTheDocument();
    expect(screen.getByText("Did not sign in")).toBeInTheDocument();
  });

  it("saves a time typed on the viewer's clock as the outing's Eastern time", async () => {
    viewer.zone = "UTC";
    const s = makeSession([makeEntry({ clientId: "c1", clientName: "Alice Adams", shiftId: null, attendance: "attended", signIn: "10:02" })], { shiftModel: "perStaff" });
    api.listSessions.mockResolvedValue([s]);
    api.saveAttendance.mockResolvedValue(s);

    renderPage();
    const input = await screen.findByLabelText("Sign in time for Alice Adams");
    expect(input).toHaveValue("15:02");
    fireEvent.change(input, { target: { value: "15:30" } });
    fireEvent.click(screen.getByRole("button", { name: "Save attendance" }));

    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalled());
    expect(api.saveAttendance.mock.calls[0][1][0]).toMatchObject({ clientId: "c1", signIn: "10:30" });
  });

  it("keeps non-EVV time inputs editable and EVV-clocked times read-only with state-driven row actions", async () => {
    const clocks = { clockedInAt: "2026-12-10T15:02:00Z", clockedOutAt: "2026-12-10T18:00:00Z" };
    const roster: CiRosterEntry[] = [
      makeEntry({ clientId: "c1", clientRef: "AAA111", clientName: "Not Arrived" }),
      makeEntry({
        clientId: "c2",
        clientRef: "BBB222",
        clientName: "NonEvv In",
        attendance: "attended",
        shift: { signInMethod: "attendance", clockedInAt: clocks.clockedInAt, clockedOutAt: null, clockMethod: null, shiftStatus: "in_progress" },
      }),
      makeEntry({
        clientId: "c3",
        clientRef: "CCC333",
        clientName: "NonEvv Out",
        attendance: "attended",
        shift: { signInMethod: "attendance", ...clocks, clockMethod: null, shiftStatus: "completed" },
      }),
      makeEntry({
        clientId: "c4",
        clientRef: "DDD444",
        clientName: "Evv In",
        attendance: "attended",
        shift: { signInMethod: "clock", clockedInAt: clocks.clockedInAt, clockedOutAt: null, clockMethod: "gps", shiftStatus: "in_progress" },
      }),
      makeEntry({
        clientId: "c5",
        clientRef: "EEE555",
        clientName: "Evv Out",
        attendance: "attended",
        shift: { signInMethod: "clock", ...clocks, clockMethod: "gps", shiftStatus: "completed" },
      }),
      makeEntry({
        clientId: "c6",
        clientRef: "FFF666",
        clientName: "Absent Client",
        attendance: "absent",
        absenceReasonCode: "illness",
        absenceReason: "Flu",
      }),
    ];
    api.listSessions.mockResolvedValue([makeSession(roster)]);

    renderPage();
    await screen.findByText("Not Arrived");
    const rows = screen.getAllByRole("row");

    // Not arrived: Sign in button + enabled Did not attend.
    expect(within(rows[1]).getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(within(rows[1]).getByRole("button", { name: "Did not attend" })).toBeEnabled();

    // Non-EVV signed in: editable Sign in input, Sign out button, Undo sign-in, no Did not attend.
    expect(within(rows[2]).getByLabelText("Sign in time for NonEvv In")).toHaveValue("10:02");
    expect(within(rows[2]).getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(within(rows[2]).getByRole("button", { name: "Undo sign-in" })).toBeInTheDocument();
    expect(within(rows[2]).queryByRole("button", { name: "Did not attend" })).not.toBeInTheDocument();

    // Non-EVV signed out: editable Sign in & Sign out inputs, Undo sign-out, no Did not attend.
    expect(within(rows[3]).getByLabelText("Sign in time for NonEvv Out")).toHaveValue("10:02");
    expect(within(rows[3]).getByLabelText("Sign out time for NonEvv Out")).toHaveValue("13:00");
    expect(within(rows[3]).getByRole("button", { name: "Undo sign-out" })).toBeInTheDocument();
    expect(within(rows[3]).queryByRole("button", { name: "Did not attend" })).not.toBeInTheDocument();

    // EVV signed in: read-only Sign in time with tooltip, no Undo sign-in, no Did not attend.
    expect(within(rows[4]).queryByLabelText("Sign in time for Evv In")).not.toBeInTheDocument();
    expect(within(rows[4]).getAllByTitle("Correct EVV times with a manual timesheet")).toHaveLength(1);
    expect(within(rows[4]).queryByRole("button", { name: "Undo sign-in" })).not.toBeInTheDocument();
    expect(within(rows[4]).queryByRole("button", { name: "Did not attend" })).not.toBeInTheDocument();

    // EVV signed out: both times read-only with tooltip, no Undo sign-out or Did not attend.
    expect(within(rows[5]).queryByLabelText(/Sign (in|out) time for Evv Out/)).not.toBeInTheDocument();
    expect(within(rows[5]).getAllByTitle("Correct EVV times with a manual timesheet")).toHaveLength(2);
    expect(within(rows[5]).queryByRole("button")).not.toBeInTheDocument();

    // Absent: Undo button resets to scheduled.
    expect(within(rows[6]).getByRole("button", { name: "Undo" })).toBeInTheDocument();
  });

  it("supports agency time correction, Undo sign-out, Undo sign-in with save gate on Did not attend, and Absent Undo", async () => {
    const base = makeSession([
      makeEntry({ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null, attendance: "attended", signIn: "10:00", signOut: "13:00" }),
      makeEntry({ clientId: "c2", clientRef: "BBB222", clientName: "Bob Brown", shiftId: null, attendance: "absent", absenceReasonCode: "illness", absenceReason: "Sick" }),
      makeEntry({ clientId: "c3", clientRef: "CCC333", clientName: "Cara Clark", shiftId: null, attendance: "scheduled" }),
    ], { shiftModel: "perStaff" });
    const clearedC1 = makeSession([
      makeEntry({ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null, attendance: "scheduled", signIn: null, signOut: null }),
      makeEntry({ clientId: "c2", clientRef: "BBB222", clientName: "Bob Brown", shiftId: null, attendance: "scheduled", signIn: null, signOut: null }),
      base.roster[2],
    ], { shiftModel: "perStaff" });
    api.listSessions.mockResolvedValue([base]);
    api.saveAttendance.mockResolvedValue(clearedC1);

    renderPage();
    await screen.findByText("Alice Adams");
    const rows = () => screen.getAllByRole("row");

    // Edit non-EVV Sign out time directly.
    fireEvent.change(within(rows()[1]).getByLabelText("Sign out time for Alice Adams"), { target: { value: "12:45" } });
    expect(within(rows()[1]).getByLabelText("Sign out time for Alice Adams")).toHaveValue("12:45");

    // Undo sign-out transitions to Signed in with Undo sign-in.
    fireEvent.click(within(rows()[1]).getByRole("button", { name: "Undo sign-out" }));
    expect(within(rows()[1]).getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(within(rows()[1]).getByRole("button", { name: "Undo sign-in" })).toBeInTheDocument();

    // Undo sign-in on a server-signed-in client keeps Did not attend focusable with aria-disabled and accessible hint until saved.
    fireEvent.click(within(rows()[1]).getByRole("button", { name: "Undo sign-in" }));
    const blockedDna = within(rows()[1]).getByRole("button", { name: "Did not attend" });
    expect(blockedDna).not.toBeDisabled();
    expect(blockedDna).toHaveAttribute("aria-disabled", "true");
    expect(blockedDna).toHaveAccessibleDescription("Save attendance to clear sign-in first");
    fireEvent.click(blockedDna);
    expect(screen.queryByRole("group", { name: "Did not attend" })).not.toBeInTheDocument();

    // Absent Undo resets cleanly to scheduled.
    fireEvent.click(within(rows()[2]).getByRole("button", { name: "Undo" }));
    expect(within(rows()[2]).getByRole("button", { name: "Did not attend" })).toBeEnabled();

    // Draft-only Sign in + Undo sign-in on Cara Clark (never signed in on server) keeps Did not attend enabled.
    fireEvent.click(within(rows()[3]).getByRole("button", { name: "Sign in" }));
    expect(within(rows()[3]).getByRole("button", { name: "Undo sign-in" })).toBeInTheDocument();
    fireEvent.click(within(rows()[3]).getByRole("button", { name: "Undo sign-in" }));
    expect(within(rows()[3]).getByRole("button", { name: "Did not attend" })).toBeEnabled();

    // Save attendance persists cleared times and unlocks Did not attend for Alice Adams.
    fireEvent.click(screen.getByRole("button", { name: "Save attendance" }));
    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(1));
    const [, marks] = api.saveAttendance.mock.calls[0] as [string, Array<{ clientId: string; attendance: string; signIn?: string | null; signOut?: string | null; absenceReason?: string | null; absenceReasonCode?: string | null }>];
    expect(marks.find((m) => m.clientId === "c1")).toMatchObject({ attendance: "scheduled", signIn: null, signOut: null });
    expect(marks.find((m) => m.clientId === "c2")).toMatchObject({ attendance: "scheduled", absenceReason: null, absenceReasonCode: null, signIn: null, signOut: null });
    expect(within(rows()[1]).getByRole("button", { name: "Did not attend" })).toBeEnabled();
  });

  it("renders static formatted times and no inline or row action buttons when the outing is completed", async () => {
    const completed = makeSession([
      makeEntry({ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null, attendance: "attended", signIn: "10:02", signOut: "13:00" }),
      makeEntry({ clientId: "c2", clientRef: "BBB222", clientName: "Bob Brown", shiftId: null, attendance: "scheduled", signIn: null, signOut: null }),
      makeEntry({ clientId: "c3", clientRef: "CCC333", clientName: "Cara Clark", shiftId: null, attendance: "absent", absenceReasonCode: "illness" }),
    ], { status: "completed", shiftModel: "perStaff" });
    api.listSessions.mockResolvedValue([completed]);

    renderPage();
    await screen.findByText("Alice Adams");
    const table = screen.getByRole("table");

    expect(within(table).getByText("10:02 AM")).toBeInTheDocument();
    expect(within(table).getByText("1:00 PM")).toBeInTheDocument();
    expect(within(table).queryByLabelText(/Sign (in|out) time for/)).not.toBeInTheDocument();
    expect(within(table).queryByRole("button")).not.toBeInTheDocument();
  });

  it("opens a client's submitted note in place from the Note column; states without a note stay plain", async () => {
    api.listSessions.mockResolvedValue([makeSession([
      makeEntry({ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null, attendance: "attended", signIn: "10:02", signOut: "13:00", noteState: "submitted", noteSubmissionId: "sub-1" }),
      makeEntry({ clientId: "c2", clientRef: "BBB222", clientName: "Bob Brown", shiftId: null, attendance: "attended", signIn: "10:02", signOut: "13:00", noteState: "missing" }),
      makeEntry({ clientId: "c3", clientRef: "CCC333", clientName: "Cara Clark", shiftId: null, attendance: "absent", absenceReasonCode: "illness" }),
    ], { status: "completed", shiftModel: "perStaff" })]);

    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "View note for Alice Adams" }));
    expect(await screen.findByRole("dialog", { name: "Submitted note" })).toHaveTextContent("sub-1:read-only");
    expect(screen.queryByRole("button", { name: /View note for (Bob Brown|Cara Clark)/ })).not.toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText("Not started").closest("button")).toBeNull();
    expect(within(table).getByText("Not needed").closest("button")).toBeNull();
  });

  it("ignores blank intermediate time edits, clears via Undo sign-in, and hides Did not attend for present rows", async () => {
    const s = makeSession([
      makeEntry({ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null, attendance: "attended", signIn: "10:00", signOut: "13:00" }),
      makeEntry({ clientId: "c2", clientRef: "BBB222", clientName: "Bob Brown", shiftId: null, attendance: "attended", signIn: null, signOut: null }),
    ], { shiftModel: "perStaff", readyToComplete: false });
    api.listSessions.mockResolvedValue([s]);
    api.saveAttendance.mockResolvedValue({
      ...s,
      roster: [makeEntry({ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null, attendance: "scheduled" }), s.roster[1]],
    });

    renderPage();
    await screen.findByText("Alice Adams");
    const rows = () => screen.getAllByRole("row");

    // Complete shift tooltip reflects signed-in support staff rule too.
    expect(screen.getByRole("button", { name: "Complete shift" })).toHaveAttribute(
      "title",
      "Sign out the lead, present clients, and any signed-in support staff first",
    );

    // Legacy present without signIn time still never shows Did not attend.
    expect(within(rows()[2]).queryByRole("button", { name: "Did not attend" })).not.toBeInTheDocument();

    // Blank intermediate values (e.g. Chromium backspacing digits) keep inputs mounted and preserve Sign out.
    const signInInput = within(rows()[1]).getByLabelText("Sign in time for Alice Adams");
    const signOutInput = within(rows()[1]).getByLabelText("Sign out time for Alice Adams");
    fireEvent.change(signInInput, { target: { value: "" } });
    expect(within(rows()[1]).getByLabelText("Sign in time for Alice Adams")).toHaveValue("10:00");
    expect(within(rows()[1]).getByLabelText("Sign out time for Alice Adams")).toHaveValue("13:00");
    expect(screen.getByRole("button", { name: "Save attendance" })).toBeDisabled();

    fireEvent.change(signOutInput, { target: { value: "" } });
    expect(within(rows()[1]).getByLabelText("Sign out time for Alice Adams")).toHaveValue("13:00");
    expect(screen.getByRole("button", { name: "Save attendance" })).toBeDisabled();

    // Explicit clearing via Undo sign-out then Undo sign-in resets to scheduled and clears signIn/signOut.
    fireEvent.click(within(rows()[1]).getByRole("button", { name: "Undo sign-out" }));
    fireEvent.click(within(rows()[1]).getByRole("button", { name: "Undo sign-in" }));
    const blockedDna = within(rows()[1]).getByRole("button", { name: "Did not attend" });
    expect(blockedDna).toHaveAttribute("aria-disabled", "true");
    expect(blockedDna).toHaveAccessibleDescription("Save attendance to clear sign-in first");
    fireEvent.click(screen.getByRole("button", { name: "Save attendance" }));
    await waitFor(() => expect(api.saveAttendance).toHaveBeenCalledTimes(1));
    expect(api.saveAttendance.mock.calls[0][1]).toEqual([
      expect.objectContaining({ clientId: "c1", attendance: "scheduled", signIn: null, signOut: null }),
    ]);
  });

  it("prompts before discarding unsaved attendance drafts when switching date or outing", async () => {
    const firstOuting = makeSession(
      [makeEntry({ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null })],
      { id: "o1", shiftModel: "perStaff", location: { name: "Central park" } },
    );
    const secondOuting = makeSession(
      [makeEntry({ clientId: "c2", clientRef: "BBB222", clientName: "Bob Brown", shiftId: null })],
      { id: "o2", shiftModel: "perStaff", startTime: "13:00", endTime: "16:00", location: { name: "Public library" } },
    );
    const nextDayOuting = makeSession(
      [makeEntry({ clientId: "c3", clientRef: "CCC333", clientName: "Cara Clark", shiftId: null })],
      { id: "o3", date: "2026-12-11", shiftModel: "perStaff", location: { name: "Botanical garden" } },
    );
    api.listSessions
      .mockResolvedValueOnce([firstOuting, secondOuting])
      .mockResolvedValueOnce([nextDayOuting]);

    const confirmSpy = vi.spyOn(window, "confirm");
    try {
      renderPage();
      expect(await screen.findByText("Alice Adams")).toBeInTheDocument();

      // Create an unsaved attendance draft.
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
      expect(screen.getByRole("button", { name: "Save attendance" })).toBeEnabled();
      expect(screen.getByLabelText("Sign in time for Alice Adams")).toBeInTheDocument();

      // Cancelling confirm on date navigation preserves date and draft.
      confirmSpy.mockReturnValueOnce(false);
      fireEvent.click(screen.getByRole("button", { name: "Next day" }));
      expect(confirmSpy).toHaveBeenLastCalledWith("Leave without saving this attendance?");
      expect(screen.getByLabelText("Pick a date")).toHaveValue("2026-12-10");
      expect(screen.getByRole("button", { name: "Save attendance" })).toBeEnabled();
      expect(api.listSessions).toHaveBeenCalledTimes(1);

      // Cancelling confirm on date input preserves date and draft.
      confirmSpy.mockReturnValueOnce(false);
      fireEvent.change(screen.getByLabelText("Pick a date"), { target: { value: "2026-12-12" } });
      expect(screen.getByLabelText("Pick a date")).toHaveValue("2026-12-10");
      expect(screen.getByRole("button", { name: "Save attendance" })).toBeEnabled();

      // Cancelling confirm on outing select preserves current outing and draft.
      const outingSelect = screen.getByLabelText("Outing");
      confirmSpy.mockReturnValueOnce(false);
      fireEvent.change(outingSelect, { target: { value: "o2" } });
      expect(outingSelect).toHaveValue("o1");
      expect(screen.getByText("Alice Adams")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save attendance" })).toBeEnabled();

      // Accepting confirm on outing select switches outing and clears draft.
      confirmSpy.mockReturnValueOnce(true);
      fireEvent.change(outingSelect, { target: { value: "o2" } });
      expect(outingSelect).toHaveValue("o2");
      expect(screen.getByText("Bob Brown")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save attendance" })).toBeDisabled();

      // Dirty the second outing, then accept confirm on Next day to navigate and clear draft.
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
      expect(screen.getByRole("button", { name: "Save attendance" })).toBeEnabled();
      confirmSpy.mockReturnValueOnce(true);
      fireEvent.click(screen.getByRole("button", { name: "Next day" }));

      expect(await screen.findByText("Cara Clark")).toBeInTheDocument();
      expect(screen.getByLabelText("Pick a date")).toHaveValue("2026-12-11");
      expect(api.listSessions).toHaveBeenLastCalledWith({ from: "2026-12-11", to: "2026-12-11", program: "ci" });
      expect(screen.getByRole("button", { name: "Save attendance" })).toBeDisabled();
    } finally {
      confirmSpy.mockRestore();
    }
  });
});

const makeDashboard = (weekStart: string, refs: string[]): CiDashboard => ({
  weekStart,
  weekEnd: weekStart,
  dueAt: null,
  summary: {
    sessions: refs.length,
    clients: refs.length,
    states: { on_track: refs.length, due_soon: 0, overdue: 0, complete: 0 },
    logs: { required: refs.length, submitted: 0, approved: 0, missing: refs.length, draft: 0 },
    attendance: { attended: refs.length, absent: 0, notMarked: 0 },
    goalCoverage: null,
    byLocation: {},
    byStaff: {},
  },
  rows: refs.map((clientRef, i) => ({
    id: `w-${weekStart}-${i}`,
    clientId: `c${i + 1}`,
    clientRef,
    program: "ci",
    weekStart,
    weekEnd: weekStart,
    dueAt: null,
    days: {},
    state: "on_track",
    daysAttended: 1,
    logsRequired: 1,
    logsSubmitted: 0,
    logsApproved: 0,
    missingDates: [],
    incompleteDates: [],
    goalCoverage: {},
    flags: [],
    responsibleEmployeeIds: [],
    shiftIds: [],
    locations: [],
    goalsApproved: true,
  })),
});

describe("CiProgramPage weekly log sync", () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    childCallbacks.oneToOneOnChanged = undefined;
    childCallbacks.settingsOnSaved = undefined;
  });

  it("refreshes ciApi.dashboard after completing a shift without flashing loading state", async () => {
    const ready = makeSession(
      [makeEntry({ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null, attendance: "attended", signIn: "09:00", signOut: "12:00" })],
      { shiftModel: "perStaff", readyToComplete: true },
    );
    let resolveRefresh!: (value: CiDashboard) => void;
    api.listSessions.mockResolvedValue([ready]);
    api.completeSession.mockResolvedValue({ ...ready, status: "completed" });
    api.dashboard
      .mockResolvedValueOnce(makeDashboard("2026-12-07", ["OLD111"]))
      .mockReturnValueOnce(new Promise<CiDashboard>((r) => { resolveRefresh = r; }));

    renderPage();
    expect(await screen.findByTestId("weekly-log-grid")).toHaveTextContent("2026-12-07:OLD111");

    fireEvent.click(screen.getByRole("button", { name: "Complete shift" }));
    await waitFor(() => expect(api.completeSession).toHaveBeenCalledWith("o1"));
    await waitFor(() => expect(api.dashboard).toHaveBeenCalledTimes(2));
    // In-place refresh preserves existing week rows until the new payload arrives.
    expect(screen.getByTestId("weekly-log-grid")).toHaveTextContent("2026-12-07:OLD111");

    await act(async () => resolveRefresh(makeDashboard("2026-12-07", ["NEW111"])));
    expect(await screen.findByTestId("weekly-log-grid")).toHaveTextContent("2026-12-07:NEW111");
  });

  it("refreshes ciApi.dashboard on 1-to-1 attendance change (onChanged) and settings save (onSaved)", async () => {
    api.listSessions.mockResolvedValue([]);
    api.dashboard
      .mockResolvedValueOnce(makeDashboard("2026-12-07", ["INIT1"]))
      .mockResolvedValueOnce(makeDashboard("2026-12-07", ["AFTER_1TO1"]))
      .mockResolvedValueOnce(makeDashboard("2026-12-06", ["AFTER_SETTINGS"]));

    renderPage();
    expect(await screen.findByTestId("weekly-log-grid")).toHaveTextContent("2026-12-07:INIT1");
    expect(childCallbacks.oneToOneOnChanged).toBeTypeOf("function");
    expect(childCallbacks.settingsOnSaved).toBeTypeOf("function");

    act(() => { childCallbacks.oneToOneOnChanged?.(); });
    expect(await screen.findByTestId("weekly-log-grid")).toHaveTextContent("2026-12-07:AFTER_1TO1");
    expect(api.dashboard).toHaveBeenCalledTimes(2);

    act(() => { childCallbacks.settingsOnSaved?.({ weekEndsOn: 6 } as CiSettings); });
    expect(await screen.findByTestId("weekly-log-grid")).toHaveTextContent("2026-12-06:AFTER_SETTINGS");
    expect(api.dashboard).toHaveBeenCalledTimes(3);
  });

  it("invokes onChanged from real CiOneToOneSheet (Did not attend and Undo) and onSaved from real CiSettingsDialog", async () => {
    const { CiOneToOneSheet: RealOneToOne } = await vi.importActual<typeof import("./CiOneToOneSheet")>("./CiOneToOneSheet");
    const { CiSettingsDialog: RealSettingsDialog } = await vi.importActual<typeof import("./CiSettingsDialog")>("./CiSettingsDialog");

    const onChanged = vi.fn();
    api.programShifts
      .mockResolvedValueOnce([{
        shiftId: "sh-1", clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", employeeId: "e1",
        date: "2026-12-10", startTime: "09:00", endTime: "11:00", serviceCode: "H2015-CI",
        signInMethod: "attendance", clockedInAt: null, clockedOutAt: null, attendanceOutcome: null,
        absenceReason: null, absenceReasonCode: null, noteState: null, manual: false, approved: false,
      }])
      .mockResolvedValueOnce([{
        shiftId: "sh-1", clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", employeeId: "e1",
        date: "2026-12-10", startTime: "09:00", endTime: "11:00", serviceCode: "H2015-CI",
        signInMethod: "attendance", clockedInAt: null, clockedOutAt: null, attendanceOutcome: "absent",
        absenceReason: null, absenceReasonCode: "illness", noteState: null, manual: false, approved: false,
      }])
      .mockResolvedValueOnce([]);
    api.markShiftAttendance.mockResolvedValue({ shiftId: "sh-1", attendanceOutcome: "absent", absenceReason: null, absenceReasonCode: "illness" });

    const { unmount } = render(<RealOneToOne program="ci" date="2026-12-10" staffNames={new Map([["e1", "Ama Boateng"]])} canMark onChanged={onChanged} />);
    await screen.findByText("Alice Adams");
    fireEvent.click(screen.getByRole("button", { name: "Did not attend" }));
    fireEvent.click(screen.getByLabelText("Illness"));
    fireEvent.click(screen.getByRole("button", { name: "Mark did not attend" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));

    const undoBtn = await screen.findByRole("button", { name: "Undo" });
    fireEvent.click(undoBtn);
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));
    unmount();

    const savedSettings: CiSettings = {
      weekEndsOn: 6, dueTime: "17:00", reminderLeadHours: 12, adminGraceHours: 24,
      staffRatio: null, requireLibraryLocation: false, requireGoalPerRow: false, allowGroupRespite: false,
    };
    api.getSettings.mockResolvedValue(savedSettings);
    api.listLocations.mockResolvedValue([]);
    api.saveSettings.mockResolvedValue(savedSettings);
    const onSaved = vi.fn();
    render(<RealSettingsDialog open onOpenChange={vi.fn()} onSaved={onSaved} />);
    const saveBtn = await screen.findByRole("button", { name: "Save settings" });
    await waitFor(() => expect(saveBtn).toBeEnabled());
    fireEvent.click(saveBtn);
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(savedSettings));
  });

  it("clears stale week rows on program/date change and ignores out-of-order ciApi.dashboard responses", async () => {
    let resolveCi!: (value: CiDashboard) => void;
    let resolveDay!: (value: CiDashboard) => void;
    api.listSessions.mockResolvedValue([]);
    api.dashboard
      .mockReturnValueOnce(new Promise<CiDashboard>((r) => { resolveCi = r; }))
      .mockReturnValueOnce(new Promise<CiDashboard>((r) => { resolveDay = r; }));

    renderPage();
    await waitFor(() => expect(api.dashboard).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("weekly-log-grid")).toHaveTextContent("loading-week");

    // Switch to Day Program before the first CI dashboard response arrives.
    fireEvent.click(screen.getByRole("tab", { name: "Day Program" }));
    await waitFor(() => expect(api.dashboard).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("weekly-log-grid")).toHaveTextContent("loading-week");

    // Newer Day Program response resolves first.
    await act(async () => resolveDay(makeDashboard("2026-12-07", ["DAY999"])));
    expect(screen.getByTestId("weekly-log-grid")).toHaveTextContent("2026-12-07:DAY999");

    // Stale CI response arrives late and must NOT overwrite Day Program week data.
    await act(async () => resolveCi(makeDashboard("2026-12-07", ["STALE_CI"])));
    expect(screen.getByTestId("weekly-log-grid")).toHaveTextContent("2026-12-07:DAY999");

    // Switching date clears previous week immediately while the next week loads.
    api.dashboard.mockReturnValueOnce(new Promise<CiDashboard>(() => undefined));
    fireEvent.click(screen.getByRole("button", { name: "Next day" }));
    await waitFor(() => expect(api.dashboard).toHaveBeenCalledTimes(3));
    expect(screen.getByTestId("weekly-log-grid")).toHaveTextContent("loading-week");
  });

  it("resyncs week and sessions on visibilitychange when clean, and preserves unsaved attendance drafts when dirty", async () => {
    const initial = makeSession([makeEntry({ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null })], { shiftModel: "perStaff" });
    api.listSessions
      .mockResolvedValueOnce([initial])
      .mockResolvedValueOnce([makeSession([makeEntry({ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null, noteState: "submitted" })], { shiftModel: "perStaff" })]);
    api.dashboard
      .mockResolvedValueOnce(makeDashboard("2026-12-07", ["V1"]))
      .mockResolvedValueOnce(makeDashboard("2026-12-07", ["V2"]))
      .mockResolvedValueOnce(makeDashboard("2026-12-07", ["V3"]));

    const visibility = vi.spyOn(document, "visibilityState", "get");
    try {
      visibility.mockReturnValue("visible");
      renderPage();
      expect(await screen.findByText("Alice Adams")).toBeInTheDocument();
      expect(await screen.findByTestId("weekly-log-grid")).toHaveTextContent("2026-12-07:V1");
      expect(api.listSessions).toHaveBeenCalledTimes(1);
      expect(api.dashboard).toHaveBeenCalledTimes(1);

      // Hidden tab does not trigger refresh.
      visibility.mockReturnValue("hidden");
      fireEvent(document, new Event("visibilitychange"));
      expect(api.listSessions).toHaveBeenCalledTimes(1);
      expect(api.dashboard).toHaveBeenCalledTimes(1);

      // Returning while clean refreshes both dashboard and listSessions.
      visibility.mockReturnValue("visible");
      fireEvent(document, new Event("visibilitychange"));
      await waitFor(() => expect(api.dashboard).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(api.listSessions).toHaveBeenCalledTimes(2));
      expect(screen.getByTestId("weekly-log-grid")).toHaveTextContent("2026-12-07:V2");
      expect(screen.getByText("Submitted")).toBeInTheDocument();

      // Create an unsaved attendance draft (dirty = true).
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
      expect(screen.getByRole("button", { name: "Save attendance" })).toBeEnabled();

      // Returning while dirty refreshes dashboard, skips listSessions, and keeps the unsaved draft intact.
      fireEvent(document, new Event("visibilitychange"));
      await waitFor(() => expect(api.dashboard).toHaveBeenCalledTimes(3));
      expect(api.listSessions).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("weekly-log-grid")).toHaveTextContent("2026-12-07:V3");
      expect(screen.getByRole("button", { name: "Save attendance" })).toBeEnabled();
      expect(screen.getByLabelText("Sign in time for Alice Adams")).toBeInTheDocument();
    } finally {
      visibility.mockRestore();
    }
  });
});
