import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const list = vi.hoisted(() => vi.fn());
const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/movements", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/movements")>()),
  movementsApi: { list, get, options: vi.fn().mockResolvedValue({ servicesDone: [] }), getSharing: vi.fn(), saveSharing: vi.fn(), editReport: vi.fn() },
}));
vi.mock("@/pages/userPanel/mileage/components/MileageMap", () => ({ default: ({ emptyNote }: { emptyNote?: string | null }) => <div data-testid="map">{emptyNote}</div> }));

import { AgencyTrips } from "./AgencyTrips";

describe("AgencyTrips", () => {
  it("names the trip's staff member by login uid when its employeeId is an older staff code", async () => {
    list.mockResolvedValue([{
      id: "m1", employeeId: "legacy-code", employeeUid: "uid-1", status: "ended", endedReason: null,
      clients: [{ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null, droppedOffAt: null }],
      purposeLabel: "Community activity", destination: null,
      startedAt: "2026-12-16T12:01:00Z", endedAt: "2026-12-16T12:30:00Z", distanceMeters: 0,
    }]);
    render(<AgencyTrips date="2026-12-16" staffNames={new Map([["uid-1", "Test DspOne"]])} openId={null} onOpenChange={() => undefined} />);
    expect(await screen.findByText("Test DspOne")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /^Started \(.+\)$/ })).toBeInTheDocument();
  });

  it("shows an ended trip without a route as a labelled empty map, hides Family live location, and spaces the destination", async () => {
    const trip = {
      id: "m2", employeeId: "e1", employeeUid: null, status: "ended", endedReason: null,
      clients: [{ clientId: "c1", clientRef: "AAA111", clientName: "Alice Adams", shiftId: null, droppedOffAt: null }],
      purposeLabel: "Community activity", destination: { name: "New Jersey Park" },
      startedAt: "2026-12-16T17:01:00Z", endedAt: "2026-12-16T17:30:00Z", distanceMeters: 2575, lastPoint: null, points: [], report: null,
    };
    list.mockResolvedValue([trip]);
    get.mockResolvedValue(trip);
    render(<AgencyTrips date="2026-12-16" staffNames={new Map()} openId="m2" onOpenChange={() => undefined} />);
    expect((await screen.findByTestId("map")).textContent).toBe("No route was recorded for this trip.");
    expect(screen.queryByText("Family live location")).not.toBeInTheDocument();
    const row = screen.getByText(/^to New Jersey Park$/).closest("td")!;
    expect(row.textContent).toContain("Community activity to New Jersey Park");
  });
});
