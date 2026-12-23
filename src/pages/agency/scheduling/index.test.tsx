import { fireEvent, render, screen, within } from "@testing-library/react";
import { format } from "date-fns";
import { MemoryRouter, useNavigate } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ShiftStatus, type Shift } from "@/lib/api/shifts";
import type { CiRosterEntry, CiSession } from "@/lib/api/ci-tracker";
import SchedulingPage from "./index";

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: vi.fn(),
  };
});

// Stored shift times are Eastern; pin the viewer there so the expected clocks read as stored.
const viewer = vi.hoisted(() => ({ zone: "America/New_York" }));
vi.mock("@/lib/shift-time", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/shift-time")>()),
  viewerTimeZone: () => viewer.zone,
}));

const listShifts = vi.hoisted(() => vi.fn());
const deleteShift = vi.hoisted(() => vi.fn());
const listSessions = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());

vi.mock("@/lib/axios", () => ({
  default: {},
}));

vi.mock("@/lib/api/shifts", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/shifts")>("@/lib/api/shifts");
  return {
    ...actual,
    listShifts,
    deleteShift,
  };
});

vi.mock("@/lib/api/ci-tracker", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/ci-tracker")>("@/lib/api/ci-tracker");
  return {
    ...actual,
    ciApi: {
      ...actual.ciApi,
      listSessions,
    },
  };
});

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast }),
}));

const operationalAgency = vi.hoisted(() => ({
  actor: "agency" as "agency" | "super_admin",
  agencyId: "agency-1",
  agency: {
    id: "agency-1",
    name: "Beacon Supports",
    status: "active",
    supportedClientTypes: ["ddd"],
    timezone: "America/New_York",
  },
  mode: "ddd",
  routes: {
    index: (search?: string) =>
      search
        ? `/agency/scheduling${search.startsWith("?") ? search : `?${search}`}`
        : "/agency/scheduling",
    list: () => "/agency/scheduling/shifts",
    approvals: (search?: string) =>
      search
        ? `/agency/scheduling/approvals${search.startsWith("?") ? search : `?${search}`}`
        : "/agency/scheduling/approvals",
    activityLogs: () => "/agency/scheduling/activity-logs",
    maintenance: () => "/agency/scheduling/maintenance",
    details: (id: string) => `/agency/scheduling/${id}`,
  },
  data: {
    searchClients: vi.fn(),
    searchStaff: vi.fn(),
    listServices: vi.fn(),
    getClientSchedulingContext: vi.fn(),
    getStaffSchedulingContext: vi.fn(),
    createStaffActivity: vi.fn(),
    createGoalDocument: vi.fn(),
  },
  capabilities: {
    canManageShifts: true,
    canManageBilling: true,
    shiftMaintenance: true,
  },
}));

vi.mock("@/lib/operational-agency/OperationalAgencyProvider", () => ({
  useOperationalAgency: () => operationalAgency,
}));

vi.mock("./components/AddScheduleModal", () => ({ default: () => null }));
vi.mock("@/components/ShiftDetailsModal", () => ({ default: () => null }));
vi.mock("@/components/modals/DeleteConfirmationModal", () => ({ DeleteConfirmationModal: () => null }));

describe("SchedulingPage group outing row", () => {
  beforeEach(() => {
    operationalAgency.actor = "agency";
    listShifts.mockReset();
    deleteShift.mockReset();
    listSessions.mockReset();
    toast.mockReset();
  });

  it("constrains long group outing titles within the Client column and adds truncation and tooltips", async () => {
    const outingDate = format(new Date(), "yyyy-MM-dd");
    const shifts: Shift[] = [
      {
        id: "shift-lead",
        date: outingDate,
        startTime: "04:30 AM",
        endTime: "06:30 AM",
        status: ShiftStatus.EXPIRED,
        serviceCode: "H2015-CI",
        ciSessionId: "session-1",
        ciRole: "lead",
        clientId: "client-1",
        clientIds: ["client-1", "client-2", "client-3"],
        client: { id: "client-1", firstName: "Taylor", lastName: "Client" },
        employeeId: "emp-1",
        employee: { id: "emp-1", fullName: "Test Dsp One" },
      } as Shift,
      {
        id: "shift-support",
        date: outingDate,
        startTime: "04:30 AM",
        endTime: "06:30 AM",
        status: ShiftStatus.EXPIRED,
        serviceCode: "H2015-CI",
        ciSessionId: "session-1",
        ciRole: "support",
        clientId: "client-2",
        clientIds: ["client-1", "client-2", "client-3"],
        client: { id: "client-2", firstName: "Morgan", lastName: "Client" },
        employeeId: "emp-2",
        employee: { id: "emp-2", fullName: "Support Staff Two" },
      } as Shift,
    ];

    const session = {
      id: "session-1",
      program: "ci",
      date: outingDate,
      startTime: "04:30 AM",
      endTime: "06:30 AM",
      timeZone: "America/New_York",
      serviceCode: "H2015-CI",
      location: { name: "New Jersey Performing Arts Center (NJPAC)" },
      leadEmployeeId: "emp-1",
      employeeIds: ["emp-1", "emp-2"],
      status: "scheduled",
      notes: "",
      cancelReason: null,
      roster: [],
      counts: { total: 3, attended: 0, absent: 0, scheduled: 3 },
    } as CiSession;

    listShifts.mockResolvedValue({ shifts, nextCursor: null });
    listSessions.mockResolvedValue([session]);

    render(
      <MemoryRouter initialEntries={[`/agency/scheduling?date=${outingDate}`]}>
        <SchedulingPage />
      </MemoryRouter>,
    );

    const expectedTitle = "New Jersey Performing Arts Center (NJPAC) outing";
    const titleEl = await screen.findByText(expectedTitle);
    expect(titleEl).toHaveAttribute("title", expectedTitle);
    expect(titleEl).toHaveClass("block", "truncate");

    const textWrapper = titleEl.parentElement;
    expect(textWrapper).toHaveClass("min-w-0", "flex-1");

    const toggleButton = titleEl.closest("button");
    expect(toggleButton).not.toBeNull();
    expect(toggleButton).toHaveClass("flex", "w-full", "min-w-0");

    const subtitleText = within(toggleButton!).getByText("3 clients · group");
    expect(subtitleText).toHaveClass("min-w-0", "truncate");
    const subtitleRow = subtitleText.parentElement;
    expect(subtitleRow).toHaveClass("flex", "min-w-0", "items-center");
    const subtitleChevron = subtitleRow?.querySelector("svg");
    expect(subtitleChevron).not.toBeNull();
    expect(subtitleChevron).toHaveClass("shrink-0");

    const outingRow = toggleButton!.closest("tr")!;
    const leadName = within(outingRow).getByText("Test Dsp One");
    expect(leadName).toHaveAttribute("title", "Test Dsp One");
    expect(leadName).toHaveClass("truncate");

    const leadSubtitle = within(outingRow).getByText("Lead · +1 staff · 2 shifts");
    expect(leadSubtitle).toHaveClass("truncate");

    fireEvent.click(toggleButton!);
    const nestedClient = await screen.findByText("Taylor Client");
    expect(nestedClient).toHaveAttribute("title", "Taylor Client");
    const nestedStaff = screen.getByText("Support Staff Two");
    expect(nestedStaff).toHaveAttribute("title", "Support Staff Two");
  });

  it("renders 3 distinct roster avatars and expands all roster clients plus lead/support staff shifts for a perStaff outing", async () => {
    const outingDate = format(new Date(), "yyyy-MM-dd");
    const anchorClient = {
      id: "client-1",
      firstName: "Test",
      lastName: "ClientOne",
      dddId: "10001",
    };

    // Intentionally return support before lead to verify lead-first sorting when expanded.
    const shifts: Shift[] = [
      {
        id: "shift-support",
        date: outingDate,
        startTime: "09:00 AM",
        endTime: "11:00 AM",
        status: ShiftStatus.EXPIRED,
        serviceCode: "H2015-CI",
        ciSessionId: "session-perstaff",
        ciRole: "support",
        clientId: "client-1",
        clientIds: ["client-1", "client-2", "client-3"],
        client: anchorClient,
        employeeId: "emp-2",
        employee: { id: "emp-2", fullName: "Test DspTwo", tagId: "DSP-02" },
      } as Shift,
      {
        id: "shift-lead",
        date: outingDate,
        startTime: "09:00 AM",
        endTime: "11:00 AM",
        status: ShiftStatus.COMPLETED,
        serviceCode: "H2015-CI",
        ciSessionId: "session-perstaff",
        ciRole: "lead",
        clientId: "client-1",
        clientIds: ["client-1", "client-2", "client-3"],
        client: anchorClient,
        employeeId: "emp-1",
        employee: { id: "emp-1", fullName: "Test DspOne", tagId: "DSP-01" },
      } as Shift,
    ];

    const roster: CiRosterEntry[] = [
      {
        clientId: "client-1",
        clientRef: "#CLIEN1",
        clientName: "Test ClientOne",
        shiftId: null,
        attendance: "absent",
        absenceReason: null,
        serviceCode: "H2015-CI",
        signIn: null,
        signOut: null,
        markedAt: null,
        noteState: null,
        goalsApproved: true,
      },
      {
        clientId: "client-2",
        clientRef: "REF-C2",
        clientName: "Test ClientTwo",
        shiftId: null,
        attendance: "attended",
        absenceReason: null,
        serviceCode: "H2015-CI",
        signIn: "09:05",
        signOut: "11:00",
        markedAt: null,
        noteState: null,
        goalsApproved: true,
      },
      {
        clientId: "client-3",
        clientRef: "REF-C3",
        clientName: "Test ClientThree",
        shiftId: null,
        attendance: "late",
        absenceReason: null,
        serviceCode: "H2015-ALT",
        signIn: "09:20",
        signOut: null,
        markedAt: null,
        noteState: null,
        goalsApproved: true,
      },
    ];

    const session: CiSession = {
      id: "session-perstaff",
      shiftModel: "perStaff",
      program: "ci",
      date: outingDate,
      startTime: "09:00 AM",
      endTime: "11:00 AM",
      timeZone: "America/New_York",
      serviceCode: "H2015-CI",
      location: { name: "Liberty Science Center" },
      leadEmployeeId: "emp-1",
      employeeIds: ["emp-1", "emp-2"],
      status: "in_progress",
      notes: "",
      cancelReason: null,
      roster,
      counts: { total: 3, attended: 2, absent: 1, scheduled: 0 },
    };

    listShifts.mockResolvedValue({ shifts, nextCursor: null });
    listSessions.mockResolvedValue([session]);

    render(
      <MemoryRouter initialEntries={[`/agency/scheduling?date=${outingDate}`]}>
        <SchedulingPage />
      </MemoryRouter>,
    );

    const titleEl = await screen.findByText("Liberty Science Center outing");
    const toggleButton = titleEl.closest("button")!;
    const summaryRow = toggleButton.closest("tr")!;

    // Summary row shows 3 distinct client avatars from the roster (not 2 duplicate anchor avatars) and no +N badge at 3 clients.
    expect(within(toggleButton).getByTitle("Test ClientOne")).toBeInTheDocument();
    expect(within(toggleButton).getByTitle("Test ClientTwo")).toBeInTheDocument();
    expect(within(toggleButton).getByTitle("Test ClientThree")).toBeInTheDocument();
    expect(within(toggleButton).getAllByText("TC")).toHaveLength(3);
    expect(within(toggleButton).queryByText(/^\+\d+$/)).not.toBeInTheDocument();
    expect(within(toggleButton).getByText("3 clients · group")).toBeInTheDocument();
    expect(within(summaryRow).getByText("2 of 3 signed in")).toBeInTheDocument();

    // Summary row DSP cell stacks both assigned staff avatars (lead first, then support) with no +N badge at 2 staff.
    const summaryDspCell = summaryRow.querySelectorAll("td")[1]!;
    const summaryDspStack = summaryDspCell.querySelector("span.-space-x-4") as HTMLElement;
    expect(summaryDspStack).not.toBeNull();
    expect(within(summaryDspStack).getByTitle("Test DspOne")).toBeInTheDocument();
    expect(within(summaryDspStack).getByTitle("Test DspTwo")).toBeInTheDocument();
    expect(within(summaryDspStack).queryByText(/^\+\d+$/)).not.toBeInTheDocument();

    // Expand the outing row.
    fireEvent.click(toggleButton);

    // Every roster client appears once (anchor client is not repeated per staff shift).
    expect(screen.getAllByText("Test ClientOne")).toHaveLength(1);
    expect(screen.getAllByText("Test ClientTwo")).toHaveLength(1);
    expect(screen.getAllByText("Test ClientThree")).toHaveLength(1);

    const rows = screen.getAllByRole("row");
    // 1 header + 1 summary + 3 roster clients + 2 staff shifts = 7 rows
    expect(rows).toHaveLength(7);

    const clientOneRow = rows[2];
    expect(within(clientOneRow).getByText("Test ClientOne")).toHaveAttribute("title", "Test ClientOne");
    expect(within(clientOneRow).getByText("DDD-10001")).toBeInTheDocument();
    expect(within(clientOneRow).getByText("Community Inclusion")).toBeInTheDocument();
    expect(within(clientOneRow).getByText("H2015-CI")).toBeInTheDocument();
    expect(within(clientOneRow).getByText("–")).toBeInTheDocument();
    expect(within(clientOneRow).getByText("Absent")).toBeInTheDocument();
    expect(within(clientOneRow).getByRole("link", { name: /Attendance/i })).toBeInTheDocument();

    const clientTwoRow = rows[3];
    expect(within(clientTwoRow).getByText("Test ClientTwo")).toHaveAttribute("title", "Test ClientTwo");
    expect(within(clientTwoRow).getByText("REF-C2")).toBeInTheDocument();
    expect(within(clientTwoRow).getByText("H2015-CI")).toBeInTheDocument();
    expect(within(clientTwoRow).getByText("09:05 / 11:00")).toBeInTheDocument();
    expect(within(clientTwoRow).getByText("Attended")).toBeInTheDocument();

    const clientThreeRow = rows[4];
    expect(within(clientThreeRow).getByText("Test ClientThree")).toHaveAttribute("title", "Test ClientThree");
    expect(within(clientThreeRow).getByText("REF-C3")).toBeInTheDocument();
    expect(within(clientThreeRow).getByText("H2015-ALT")).toBeInTheDocument();
    expect(within(clientThreeRow).getByText("09:20 / –")).toBeInTheDocument();
    expect(within(clientThreeRow).getByText("Late")).toBeInTheDocument();

    // Staff shifts follow in lead-then-support order without repeating the anchor client name.
    const leadStaffRow = rows[5];
    expect(within(leadStaffRow).getByText("Lead staff shift")).toBeInTheDocument();
    expect(within(leadStaffRow).getByText("3 clients covered")).toBeInTheDocument();
    expect(within(leadStaffRow).getByText("Test DspOne")).toBeInTheDocument();
    expect(within(leadStaffRow).queryByText("Test ClientOne")).not.toBeInTheDocument();
    expect(within(leadStaffRow).getByRole("button", { name: "Shift actions for Test DspOne" })).toBeInTheDocument();

    const supportStaffRow = rows[6];
    expect(within(supportStaffRow).getByText("Support staff shift")).toBeInTheDocument();
    expect(within(supportStaffRow).getByText("3 clients covered")).toBeInTheDocument();
    expect(within(supportStaffRow).getByText("Test DspTwo")).toBeInTheDocument();
    expect(within(supportStaffRow).queryByText("Test ClientOne")).not.toBeInTheDocument();
    expect(
      within(supportStaffRow).getByRole("button", { name: "Find cover for Test DspTwo: assign another DSP" }),
    ).toBeInTheDocument();

    const supportActionsBtn = within(supportStaffRow).getByRole("button", {
      name: "Shift actions for Test DspTwo",
    });
    fireEvent.click(supportActionsBtn);
    expect(await screen.findByRole("menuitem", { name: "Open full shift details page" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Edit this shift in the schedule" })).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Adjust clock times, notes, or mark shift completed" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Delete this shift from the schedule" })).toBeInTheDocument();
  });

  it("keeps legacy per-client outing expansion and avatars unchanged", async () => {
    const outingDate = format(new Date(), "yyyy-MM-dd");
    const shifts: Shift[] = [
      {
        id: "legacy-1",
        date: outingDate,
        startTime: "10:00 AM",
        endTime: "12:00 PM",
        status: ShiftStatus.PENDING,
        serviceCode: "H2015-CI",
        ciSessionId: "session-legacy",
        clientId: "c-alice",
        client: { id: "c-alice", firstName: "Alice", lastName: "Alpha" },
        employeeId: "emp-1",
        employee: { id: "emp-1", fullName: "Lead Dsp" },
      } as Shift,
      {
        id: "legacy-2",
        date: outingDate,
        startTime: "10:00 AM",
        endTime: "12:00 PM",
        status: ShiftStatus.PENDING,
        serviceCode: "H2015-CI",
        ciSessionId: "session-legacy",
        clientId: "c-bob",
        client: { id: "c-bob", firstName: "Bob", lastName: "Beta" },
        employeeId: "emp-1",
        employee: { id: "emp-1", fullName: "Lead Dsp" },
      } as Shift,
    ];

    const session: CiSession = {
      id: "session-legacy",
      shiftModel: null,
      program: "ci",
      date: outingDate,
      startTime: "10:00 AM",
      endTime: "12:00 PM",
      timeZone: "America/New_York",
      serviceCode: "H2015-CI",
      location: { name: "Branch Brook Park" },
      leadEmployeeId: "emp-1",
      employeeIds: ["emp-1"],
      status: "scheduled",
      notes: "",
      cancelReason: null,
      roster: [],
      counts: { total: 2, attended: 0, absent: 0, scheduled: 2 },
    };

    listShifts.mockResolvedValue({ shifts, nextCursor: null });
    listSessions.mockResolvedValue([session]);

    render(
      <MemoryRouter initialEntries={[`/agency/scheduling?date=${outingDate}`]}>
        <SchedulingPage />
      </MemoryRouter>,
    );

    const toggleButton = (await screen.findByText("Branch Brook Park outing")).closest("button")!;
    expect(within(toggleButton).getByTitle("Alice Alpha")).toBeInTheDocument();
    expect(within(toggleButton).getByTitle("Bob Beta")).toBeInTheDocument();

    fireEvent.click(toggleButton);
    expect(await screen.findByRole("button", { name: "Shift actions for Alice Alpha" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Shift actions for Bob Beta" })).toBeInTheDocument();
    expect(screen.queryByText("Lead staff shift")).not.toBeInTheDocument();
  });

  it("uses singular client copy, prioritizes clocked-in staff count, and displays left_early pills", async () => {
    const outingDate = format(new Date(), "yyyy-MM-dd");
    const clockedInAt = new Date().toISOString();
    const shifts: Shift[] = [
      {
        id: "single-lead",
        date: outingDate,
        startTime: "09:00 AM",
        endTime: "11:00 AM",
        status: ShiftStatus.ONGOING,
        clockedInAt,
        serviceCode: "H2015-CI",
        ciSessionId: "session-single",
        ciRole: "lead",
        clientId: "c-only",
        clientIds: ["c-only"],
        client: { id: "c-only", firstName: "Solo", lastName: "Client" },
        employeeId: "emp-1",
        employee: { id: "emp-1", fullName: "Solo Lead" },
      } as Shift,
    ];

    const session: CiSession = {
      id: "session-single",
      shiftModel: "perStaff",
      program: "day",
      date: outingDate,
      startTime: "09:00 AM",
      endTime: "11:00 AM",
      timeZone: "America/New_York",
      serviceCode: "H2015",
      location: { name: "Main Center" },
      leadEmployeeId: "emp-1",
      employeeIds: ["emp-1"],
      status: "in_progress",
      notes: "",
      cancelReason: null,
      roster: [
        {
          clientId: "c-only",
          clientRef: "REF-SOLO",
          clientName: "Solo Client",
          shiftId: null,
          attendance: "left_early",
          absenceReason: null,
          serviceCode: "H2015",
          signIn: "09:00",
          signOut: "10:15",
          markedAt: null,
          noteState: null,
          goalsApproved: true,
        },
      ],
      counts: { total: 1, attended: 1, absent: 0, scheduled: 0 },
    };

    listShifts.mockResolvedValue({ shifts, nextCursor: null });
    listSessions.mockResolvedValue([session]);

    const { unmount } = render(
      <MemoryRouter initialEntries={[`/agency/scheduling?date=${outingDate}`]}>
        <SchedulingPage />
      </MemoryRouter>,
    );

    const toggleButton = (await screen.findByText("Main Center day program")).closest("button")!;
    const summaryRow = toggleButton.closest("tr")!;
    expect(within(toggleButton).getByText("1 client · group")).toBeInTheDocument();
    expect(within(summaryRow).getByText("1 of 1 clocked in")).toBeInTheDocument();

    fireEvent.click(toggleButton);
    expect(await screen.findByText("Left early")).toBeInTheDocument();
    expect(screen.getByText("09:00 / 10:15")).toBeInTheDocument();
    expect(screen.getByText("1 client covered")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /^Time \(E[SD]T\)$/ })).toBeInTheDocument();
    unmount();
    // A UTC viewer sees the same Eastern times on their own clock, labelled with their zone.
    viewer.zone = "UTC";
    try {
      render(<MemoryRouter initialEntries={[`/agency/scheduling?date=${outingDate}`]}><SchedulingPage /></MemoryRouter>);
      fireEvent.click((await screen.findByText("Main Center day program")).closest("button")!);
      expect(await screen.findByText(/^1[34]:00 \/ 1[45]:15$/)).toBeInTheDocument();
      expect(screen.getByRole("columnheader", { name: /^Clock in \/ out \(UTC\)$/ })).toBeInTheDocument();
    } finally {
      viewer.zone = "America/New_York";
    }
  });

  it("caps the avatar stack at 3 thumbnails with a +N badge when an outing has more than 3 clients", async () => {
    const outingDate = format(new Date(), "yyyy-MM-dd");
    const roster: CiRosterEntry[] = [1, 2, 3, 4, 5].map((n) => ({
      clientId: `c-${n}`,
      clientRef: `REF-${n}`,
      clientName: `Client Number${n}`,
      shiftId: null,
      attendance: "scheduled",
      absenceReason: null,
      serviceCode: "H2015-CI",
      signIn: null,
      signOut: null,
      markedAt: null,
      noteState: null,
      goalsApproved: true,
    }));

    const shifts: Shift[] = [
      {
        id: "lead-5",
        date: outingDate,
        startTime: "09:00 AM",
        endTime: "11:00 AM",
        status: ShiftStatus.PENDING,
        serviceCode: "H2015-CI",
        ciSessionId: "session-five",
        ciRole: "lead",
        clientId: "c-1",
        clientIds: roster.map((r) => r.clientId),
        client: { id: "c-1", firstName: "Client", lastName: "Number1" },
        employeeId: "emp-1",
        employee: { id: "emp-1", fullName: "Lead Staff" },
      } as Shift,
    ];

    const session: CiSession = {
      id: "session-five",
      shiftModel: "perStaff",
      program: "ci",
      date: outingDate,
      startTime: "09:00 AM",
      endTime: "11:00 AM",
      timeZone: "America/New_York",
      serviceCode: "H2015-CI",
      location: { name: "Turtle Back Zoo" },
      leadEmployeeId: "emp-1",
      employeeIds: ["emp-1"],
      status: "scheduled",
      notes: "",
      cancelReason: null,
      roster,
      counts: { total: 5, attended: 0, absent: 0, scheduled: 5 },
    };

    listShifts.mockResolvedValue({ shifts, nextCursor: null });
    listSessions.mockResolvedValue([session]);

    render(
      <MemoryRouter initialEntries={[`/agency/scheduling?date=${outingDate}`]}>
        <SchedulingPage />
      </MemoryRouter>,
    );

    const toggleButton = (await screen.findByText("Turtle Back Zoo outing")).closest("button")!;
    expect(within(toggleButton).getByTitle("Client Number1")).toBeInTheDocument();
    expect(within(toggleButton).getByTitle("Client Number2")).toBeInTheDocument();
    expect(within(toggleButton).getByTitle("Client Number3")).toBeInTheDocument();
    expect(within(toggleButton).queryByTitle("Client Number4")).not.toBeInTheDocument();
    expect(within(toggleButton).getByText("+2")).toHaveAttribute("title", "2 more clients");
    expect(within(toggleButton).getByText("5 clients · group")).toBeInTheDocument();
  });

  it("caps the DSP avatar stack at 3 thumbnails with a +N badge when an outing has more than 3 staff", async () => {
    const outingDate = format(new Date(), "yyyy-MM-dd");
    const shifts: Shift[] = [
      {
        id: "staff-lead",
        date: outingDate,
        startTime: "09:00 AM",
        endTime: "11:00 AM",
        status: ShiftStatus.PENDING,
        serviceCode: "H2015-CI",
        ciSessionId: "session-five-staff",
        ciRole: "lead",
        clientId: "c-1",
        clientIds: ["c-1", "c-2"],
        client: { id: "c-1", firstName: "Client", lastName: "One" },
        employeeId: "emp-1",
        employee: { id: "emp-1", fullName: "Lead Dsp" },
      } as Shift,
      {
        id: "staff-sup-1",
        date: outingDate,
        startTime: "09:00 AM",
        endTime: "11:00 AM",
        status: ShiftStatus.PENDING,
        serviceCode: "H2015-CI",
        ciSessionId: "session-five-staff",
        ciRole: "support",
        clientId: "c-1",
        clientIds: ["c-1", "c-2"],
        client: { id: "c-1", firstName: "Client", lastName: "One" },
        employeeId: "emp-2",
        employee: { id: "emp-2", fullName: "Alpha Support" },
      } as Shift,
      {
        id: "staff-sup-2",
        date: outingDate,
        startTime: "09:00 AM",
        endTime: "11:00 AM",
        status: ShiftStatus.PENDING,
        serviceCode: "H2015-CI",
        ciSessionId: "session-five-staff",
        ciRole: "support",
        clientId: "c-1",
        clientIds: ["c-1", "c-2"],
        client: { id: "c-1", firstName: "Client", lastName: "One" },
        employeeId: "emp-3",
        employee: { id: "emp-3", fullName: "Beta Support" },
      } as Shift,
      {
        id: "staff-sup-3",
        date: outingDate,
        startTime: "09:00 AM",
        endTime: "11:00 AM",
        status: ShiftStatus.PENDING,
        serviceCode: "H2015-CI",
        ciSessionId: "session-five-staff",
        ciRole: "support",
        clientId: "c-1",
        clientIds: ["c-1", "c-2"],
        client: { id: "c-1", firstName: "Client", lastName: "One" },
        employeeId: "emp-4",
        employee: { id: "emp-4", fullName: "Gamma Support" },
      } as Shift,
      {
        id: "staff-sup-4",
        date: outingDate,
        startTime: "09:00 AM",
        endTime: "11:00 AM",
        status: ShiftStatus.PENDING,
        serviceCode: "H2015-CI",
        ciSessionId: "session-five-staff",
        ciRole: "support",
        clientId: "c-1",
        clientIds: ["c-1", "c-2"],
        client: { id: "c-1", firstName: "Client", lastName: "One" },
        employeeId: "emp-5",
        employee: { id: "emp-5", fullName: "Delta Support" },
      } as Shift,
    ];

    const session: CiSession = {
      id: "session-five-staff",
      shiftModel: "perStaff",
      program: "ci",
      date: outingDate,
      startTime: "09:00 AM",
      endTime: "11:00 AM",
      timeZone: "America/New_York",
      serviceCode: "H2015-CI",
      location: { name: "Liberty Park" },
      leadEmployeeId: "emp-1",
      employeeIds: ["emp-1", "emp-2", "emp-3", "emp-4", "emp-5"],
      status: "scheduled",
      notes: "",
      cancelReason: null,
      roster: [],
      counts: { total: 2, attended: 0, absent: 0, scheduled: 2 },
    };

    listShifts.mockResolvedValue({ shifts, nextCursor: null });
    listSessions.mockResolvedValue([session]);

    render(
      <MemoryRouter initialEntries={[`/agency/scheduling?date=${outingDate}`]}>
        <SchedulingPage />
      </MemoryRouter>,
    );

    const summaryRow = (await screen.findByText("Liberty Park outing")).closest("tr")!;
    const dspCell = summaryRow.querySelectorAll("td")[1]!;
    const dspStack = dspCell.querySelector("span.-space-x-4") as HTMLElement;
    expect(dspStack).not.toBeNull();
    expect(within(dspStack).getByTitle("Lead Dsp")).toBeInTheDocument();
    expect(within(dspStack).getByTitle("Alpha Support")).toBeInTheDocument();
    expect(within(dspStack).getByTitle("Beta Support")).toBeInTheDocument();
    expect(within(dspStack).queryByTitle("Delta Support")).not.toBeInTheDocument();
    expect(within(dspStack).queryByTitle("Gamma Support")).not.toBeInTheDocument();
    expect(within(dspStack).getByText("+2")).toHaveAttribute("title", "2 more DSPs");
    expect(within(dspCell).getByText(/^Lead · \+4 staff/)).toBeInTheDocument();
  });

  it("provides a header button linking to the Shifts Approvals page via routes.approvals()", async () => {
    const navigateSpy = vi.fn();
    vi.mocked(useNavigate).mockReturnValue(navigateSpy);
    listShifts.mockResolvedValue({ shifts: [], nextCursor: null });
    listSessions.mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={["/agency/scheduling"]}>
        <SchedulingPage />
      </MemoryRouter>,
    );

    const approvalsButton = await screen.findByRole("button", {
      name: "Open shift approvals: review and approve completed shifts",
    });
    expect(approvalsButton).toBeInTheDocument();
    fireEvent.click(approvalsButton);
    expect(navigateSpy).toHaveBeenCalledWith("/agency/scheduling/approvals");
  });

  it("preserves super admin query params when navigating to shift approvals", async () => {
    operationalAgency.actor = "super_admin";
    const navigateSpy = vi.fn();
    vi.mocked(useNavigate).mockReturnValue(navigateSpy);
    listShifts.mockResolvedValue({ shifts: [], nextCursor: null });
    listSessions.mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={["/super-admin/shifts?agencyId=agency-1&mode=ddd"]}>
        <SchedulingPage />
      </MemoryRouter>,
    );

    const approvalsButton = await screen.findByRole("button", {
      name: "Open shift approvals: review and approve completed shifts",
    });
    fireEvent.click(approvalsButton);
    expect(navigateSpy).toHaveBeenCalledWith("/agency/scheduling/approvals?agencyId=agency-1&mode=ddd");
  });
});
