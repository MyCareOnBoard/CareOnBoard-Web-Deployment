import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import EvvShiftNotice from "../EvvShiftNotice";
import { UserType } from "@/utils/auth/types";
import type { EvvVisitDetail } from "@/lib/api/evv";

let user: any;
const api = vi.hoisted(() => ({
  getVisit: vi.fn(),
}));

vi.unmock("react-router");
vi.mock("@/utils/auth", () => ({ useAuth: () => ({ user }) }));
vi.mock("@/lib/api/evv", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  evvApi: api,
}));

const visitDetail: EvvVisitDetail = {
  visit: {
    shiftId: "shift-1",
    visitDate: "2026-11-20",
    program: "hha",
    clientId: "c1",
    clientName: "Ada Client",
    employeeId: "e1",
    caregiverName: "Cara Giver",
    state: "accepted",
    issues: [],
    hhaxErrors: [],
    lastError: null,
    version: 1,
    sentVersion: 1,
    evvmsid: "EVV-1",
    lastTransactionId: "tx-1",
    isMissed: false,
    captureMethod: "mobile_gps",
    deleted: false,
    transmittedAt: "2026-11-20T12:00:00Z",
    acceptedAt: "2026-11-20T12:05:00Z",
    updatedAt: "2026-11-20T12:05:00Z",
    missedReason: null,
    exception: null,
    changeReason: null,
    voidReason: null,
  },
  versions: [],
  transactions: [],
};

describe("EvvShiftNotice", () => {
  beforeEach(() => {
    api.getVisit.mockReset();
    user = { uid: "u", agencyId: "a", userType: UserType.AGENCY, profile: {} };
    api.getVisit.mockResolvedValue(visitDetail);
  });

  it("skips fetching for non-EVV shift statuses", () => {
    const { rerender } = render(
      <MemoryRouter><EvvShiftNotice shiftId="shift-1" shiftStatus="pending" /></MemoryRouter>,
    );
    expect(api.getVisit).not.toHaveBeenCalled();

    rerender(<MemoryRouter><EvvShiftNotice shiftId="shift-1" shiftStatus="ongoing" /></MemoryRouter>);
    expect(api.getVisit).not.toHaveBeenCalled();

    rerender(<MemoryRouter><EvvShiftNotice shiftId="shift-1" shiftStatus="available" /></MemoryRouter>);
    expect(api.getVisit).not.toHaveBeenCalled();
  });

  it("skips fetching in SC mode", () => {
    render(
      <MemoryRouter><EvvShiftNotice shiftId="shift-1" shiftStatus="completed" isScMode /></MemoryRouter>,
    );
    expect(api.getVisit).not.toHaveBeenCalled();
  });

  it("fetches and renders for completed and expired shifts, and clears when switched to SC mode", async () => {
    const { rerender } = render(
      <MemoryRouter><EvvShiftNotice shiftId="shift-1" shiftStatus="completed" /></MemoryRouter>,
    );
    expect(await screen.findByText(/HHAeXchange EVV/)).toBeInTheDocument();
    expect(api.getVisit).toHaveBeenCalledWith("shift-1", expect.anything());

    rerender(<MemoryRouter><EvvShiftNotice shiftId="shift-1" shiftStatus="completed" isScMode /></MemoryRouter>);
    await waitFor(() => expect(screen.queryByText(/HHAeXchange EVV/)).not.toBeInTheDocument());
    expect(api.getVisit).toHaveBeenCalledTimes(1);

    rerender(<MemoryRouter><EvvShiftNotice shiftId="shift-1" shiftStatus="expired" /></MemoryRouter>);
    await waitFor(() => expect(api.getVisit).toHaveBeenCalledTimes(2));
  });
});
