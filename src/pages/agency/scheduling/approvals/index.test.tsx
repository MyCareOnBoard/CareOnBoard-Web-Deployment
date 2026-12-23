import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ShiftStatus, ShiftType, SubmissionStatus, type Shift } from "@/lib/api/shifts";
import ApprovalsPage from "./index";

const listShifts = vi.hoisted(() => vi.fn());
const updateShift = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());
const navigateMock = vi.hoisted(() => vi.fn());

const authState = vi.hoisted(() => ({
  user: {
    uid: "agency-admin-1",
    userType: "agency",
    agencyId: "agency-1",
    profile: { accessList: [] as string[] },
  },
}));

const operationalAgency = vi.hoisted(() => ({
  actor: "agency" as "agency" | "super_admin",
  agencyId: "agency-1",
  agency: {
    id: "agency-1",
    name: "BrightPath Community Supports",
    status: "active",
    supportedClientTypes: ["ddd", "hha"] as const,
    timezone: "America/New_York",
  },
  mode: "ddd" as "ddd" | "hha" | "sc" | null,
  routes: {
    index: () => "/agency/dashboard/shifts",
    list: () => "/agency/shifts/shifts",
    approvals: () => "/agency/shifts/approvals",
    activityLogs: () => "/agency/shifts/activity-logs",
    maintenance: () => "/agency/shifts/maintenance",
    details: (id: string) => `/agency/shifts/${id}`,
  },
  data: {},
  capabilities: { canManageShifts: true, canManageBilling: true, shiftMaintenance: true },
}));

vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

vi.mock("@/lib/api/shifts", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/shifts")>("@/lib/api/shifts");
  return {
    ...actual,
    listShifts,
    updateShift,
  };
});

vi.mock("@/utils/auth", () => ({
  useAuth: () => authState,
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast }),
}));

vi.mock("@/lib/operational-agency/OperationalAgencyProvider", () => ({
  useOperationalAgency: () => operationalAgency,
}));

const pendingShift: Shift = {
  id: "shift-pending-1",
  agencyId: "agency-1",
  date: "2026-12-19",
  startTime: "09:00 AM",
  endTime: "11:00 AM",
  status: ShiftStatus.COMPLETED,
  approved: false,
  location: { address: "123 Main St, Newark, NJ" },
  clientId: "client-1",
  client: { id: "client-1", firstName: "Maya", lastName: "Lin" } as Shift["client"],
  employeeId: "emp-1",
  employee: { id: "emp-1", fullName: "Alex Rivera" } as Shift["employee"],
};

const approvedShift: Shift = {
  id: "shift-approved-1",
  agencyId: "agency-1",
  date: "2026-12-18",
  startTime: "01:00 PM",
  endTime: "04:00 PM",
  status: ShiftStatus.COMPLETED,
  approved: true,
  location: { address: "450 Broad St, Newark, NJ" },
  clientId: "client-2",
  client: { id: "client-2", firstName: "Devon", lastName: "Park" } as Shift["client"],
  employeeId: "emp-2",
  employee: { id: "emp-2", fullName: "Casey Morgan" } as Shift["employee"],
};

describe("ApprovalsPage", () => {
  beforeEach(() => {
    listShifts.mockReset();
    updateShift.mockReset();
    toast.mockReset();
    navigateMock.mockReset();
    authState.user = {
      uid: "agency-admin-1",
      userType: "agency",
      agencyId: "agency-1",
      profile: { accessList: [] },
    };
    operationalAgency.actor = "agency";
    operationalAgency.mode = "ddd";
  });

  it("renders the agency design system header, stats, tabs, and approves a pending shift", async () => {
    listShifts.mockResolvedValue({
      success: true,
      count: 2,
      shifts: [pendingShift, approvedShift],
      nextCursor: null,
    });
    updateShift.mockResolvedValue({ success: true, shift: { ...pendingShift, approved: true } });

    render(
      <MemoryRouter initialEntries={["/agency/shifts/approvals"]}>
        <ApprovalsPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Shift approvals" })).toBeInTheDocument();
    expect(await screen.findByText("Maya Lin")).toBeInTheDocument();
    expect(screen.getByText("Alex Rivera")).toBeInTheDocument();
    expect(screen.queryByText("Devon Park")).not.toBeInTheDocument();

    // Back to Shift management button navigates cleanly
    fireEvent.click(screen.getByRole("button", { name: /Shift management/i }));
    expect(navigateMock).toHaveBeenCalledWith("/agency/shifts");

    // Approve pending shift via modal
    fireEvent.click(screen.getByRole("button", { name: "Approve shift for Maya Lin" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Approve shift?")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Approve Shift" }));

    await waitFor(() => {
      expect(updateShift).toHaveBeenCalledWith(
        "shift-pending-1",
        { approved: true },
        { agencyId: "agency-1" },
      );
    });

    const successDialog = await screen.findByRole("dialog");
    expect(within(successDialog).getByText("Approved")).toBeInTheDocument();
    fireEvent.click(within(successDialog).getByRole("button", { name: "Done" }));

    // Switch to Approved tab and verify both shifts appear
    fireEvent.click(screen.getByRole("button", { name: /^Approved/i }));
    expect(await screen.findByText("Maya Lin")).toBeInTheDocument();
    expect(screen.getByText("Devon Park")).toBeInTheDocument();
  });

  it("filters rows by search query and supports rejecting an approved shift", async () => {
    listShifts.mockResolvedValue({
      success: true,
      count: 2,
      shifts: [pendingShift, approvedShift],
      nextCursor: null,
    });
    updateShift.mockResolvedValue({ success: true, shift: { ...approvedShift, approved: false } });

    render(
      <MemoryRouter initialEntries={["/agency/shifts/approvals"]}>
        <ApprovalsPage />
      </MemoryRouter>,
    );

    await screen.findByText("Maya Lin");
    fireEvent.click(screen.getByRole("button", { name: /Approved/i }));
    expect(await screen.findByText("Devon Park")).toBeInTheDocument();

    const searchInput = screen.getByRole("searchbox", { name: "Search approvals" });
    fireEvent.change(searchInput, { target: { value: "Broad St" } });
    expect(screen.getByText("Devon Park")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reject shift for Devon Park" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Reject Shift" }));

    await waitFor(() => {
      expect(updateShift).toHaveBeenCalledWith(
        "shift-approved-1",
        { approved: false },
        { agencyId: "agency-1" },
      );
    });
    const rejectSuccessDialog = await screen.findByRole("dialog");
    expect(within(rejectSuccessDialog).getByText("Rejected")).toBeInTheDocument();
  });

  it("enforces manualTimesheets query params and disables review actions without Timesheets Approval permission", async () => {
    authState.user = {
      uid: "staff-1",
      userType: "agency_staff",
      agencyId: "agency-1",
      profile: { accessList: ["Timesheets View"] },
    };
    operationalAgency.mode = "sc";

    listShifts.mockResolvedValue({
      success: true,
      count: 2,
      shifts: [pendingShift, approvedShift],
      nextCursor: null,
    });

    render(
      <MemoryRouter initialEntries={["/agency/billing/staff-timesheets"]}>
        <ApprovalsPage manualTimesheets />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Submitted timesheets" })).toBeInTheDocument();
    expect(await screen.findByText("Maya Lin")).toBeInTheDocument();
    expect(listShifts).toHaveBeenCalledWith(
      expect.objectContaining({
        agencyId: "agency-1",
        clientType: "sc",
        type: ShiftType.MANUAL,
        submissionStatus: SubmissionStatus.SUBMITTED,
      }),
      expect.anything(),
    );

    expect(screen.getByRole("button", { name: "Approve shift for Maya Lin" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Reject shift for Maya Lin" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Approved/i }));
    expect(await screen.findByText("Devon Park")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject shift for Devon Park" })).toBeDisabled();
  });
});
