import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ServiceAuthorizationsSection from "./ServiceAuthorizationsSection";
import type { AuthorizationRow } from "@/lib/api/service-authorizations";

const api = vi.hoisted(() => ({ list: vi.fn(), owners: vi.fn(), update: vi.fn(), history: vi.fn(), renew: vi.fn() }));
vi.mock("@/lib/api/service-authorizations", async () => ({
  ...(await vi.importActual<typeof import("@/lib/api/service-authorizations")>("@/lib/api/service-authorizations")),
  serviceAuthorizationsApi: api,
}));

const row = (over: Partial<AuthorizationRow>): AuthorizationRow => ({
  id: "c1:s1", clientId: "c1", clientName: "Shannon Morgan", serviceId: "s1", program: "ddd", serviceCode: "H2016HI", serviceName: "Individual Supports",
  startDate: "2025-07-09", endDate: "2026-07-08", nextReassessmentDate: null, renewalStatus: "active", responsibleStaffId: null, responsibleStaffName: null,
  evvMode: "exempt", evvSource: "sdr", evvModeSet: null, status: "active", deadline: "2026-07-08", deadlineKind: "authorization", daysLeft: 200,
  outstandingDocuments: [], programKey: "is", programSource: "name", programKeySet: null, programUnmatched: false, ...over,
});

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.owners.mockResolvedValue([]);
  api.list.mockResolvedValue({
    today: "2026-12-07", milestones: [90, 60, 30, 14, 7], truncated: false,
    summary: { total: 2, expired: 0, expiring: 0, active: 2, undated: 0, within30: 0, unassigned: 2, outstandingDocuments: 0 },
    rows: [row({}), row({ id: "c1:s2", serviceId: "s2", serviceCode: "X1", serviceName: "New service", programKey: null, programSource: null, programUnmatched: true })],
  });
});

describe("ServiceAuthorizationsSection programs", () => {
  it("flags a DDD service with no program and lets the agency pick one", async () => {
    render(<ServiceAuthorizationsSection view={{} as never} mode="ddd" onApply={vi.fn()} />);
    // Only the unmatched row needs attention; the matched one is current.
    expect(await screen.findByText(/Program not matched/)).toBeInTheDocument();
    expect(screen.queryByText("Individual Supports · From the SDR service name")).not.toBeInTheDocument();

    api.update.mockResolvedValue(row({ id: "c1:s2", serviceId: "s2", programKey: "respite", programSource: "set", programKeySet: "respite" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Program"), { target: { value: "respite" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.update).toHaveBeenCalledWith("c1", "s2", expect.objectContaining({ programKey: "respite" })));
  });

  it("shows where a matched program came from", async () => {
    render(<ServiceAuthorizationsSection view={{ condition: "all" } as never} mode="ddd" onApply={vi.fn()} />);
    expect(await screen.findByText("Individual Supports · From the SDR service name")).toBeInTheDocument();
  });
});
