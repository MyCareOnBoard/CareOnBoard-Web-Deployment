import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const listSessions = vi.fn();
vi.mock("@/lib/api/ci-tracker", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/ci-tracker")>();
  return {
    ...actual,
    ciApi: { ...actual.ciApi, listSessions: (...args: unknown[]) => listSessions(...args), dashboard: vi.fn().mockResolvedValue(null) },
    listProgramStaff: vi.fn().mockResolvedValue([]),
  };
});
vi.mock("@/utils/auth", () => ({ useAuth: () => ({ user: { agencyId: "agency-1", userType: "agency" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/hooks/useEffectiveAgencyMode", () => ({ useEffectiveAgencyMode: () => "ddd" }));
vi.mock("@/components/ci/CiOneToOneSheet", () => ({ CiOneToOneSheet: () => null }));
vi.mock("@/components/movements/AgencyTrips", () => ({ AgencyTrips: () => null }));
vi.mock("@/components/ci/CiWeeklyLogGrid", () => ({ CiWeeklyLogGrid: () => null }));
vi.mock("@/components/ci/CiAddClientPanel", () => ({ CiAddClientPanel: () => null }));
vi.mock("@/components/ci/CiSettingsDialog", () => ({ CiSettingsDialog: () => null }));

import { CiProgramPage } from "./CiProgramPage";

const session = (status: string) => ({
  id: "outing 1", date: "2026-12-10", status, startTime: "09:00", endTime: "12:00",
  location: { name: "Park" }, roster: [], guests: [], leadEmployeeId: "e1", employeeIds: [],
});

const renderPage = () => render(<MemoryRouter initialEntries={["/agency/community-inclusion?date=2026-12-10"]}><CiProgramPage program="ci" /></MemoryRouter>);

describe("CiProgramPage notes link", () => {
  beforeEach(() => listSessions.mockReset());

  it("links a completed outing to its notes on the agency Notes page", async () => {
    listSessions.mockResolvedValue([session("completed")]);
    renderPage();
    const link = await screen.findByRole("link", { name: "Notes for this outing" });
    expect(link).toHaveAttribute("href", "/agency/notes?ciSessionId=outing%201");
  });

  it("hides the link until the outing is completed", async () => {
    listSessions.mockResolvedValue([session("scheduled")]);
    renderPage();
    await screen.findByRole("link", { name: "Open in Shift management" });
    expect(screen.queryByRole("link", { name: "Notes for this outing" })).not.toBeInTheDocument();
  });
});
