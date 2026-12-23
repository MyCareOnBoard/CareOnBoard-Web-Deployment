import { useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DSP } from "./types";

vi.unmock("react-router");

const mocks = vi.hoisted(() => ({
  mode: "ddd" as "ddd" | "hha" | "sc" | null,
}));

vi.mock("@/hooks/useEffectiveAgencyMode", () => ({
  useEffectiveAgencyMode: () => mocks.mode,
}));
vi.mock("@/utils/auth", () => ({
  useAuth: () => ({ user: { uid: "agency-1", agencyId: "agency-1", userType: "agency" } }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/contexts/MessagingContext", () => ({
  useMessaging: () => ({ conversations: [], createConversation: vi.fn() }),
}));
vi.mock("@/contexts/withMessagingProvider", () => ({
  withMessagingProvider: <T,>(Component: T) => Component,
}));
vi.mock("@/pages/agency/compliance-alerts/api", () => ({
  useGetDocumentComplianceQuery: () => ({ data: undefined, isError: false, refetch: vi.fn() }),
  useComplianceDateRefresh: () => undefined,
}));
vi.mock("./useDSPManagement", () => ({
  useDSPDetails: () => ({ shifts: [], isLoading: false, refetch: vi.fn() }),
  useUpdateDSPStatus: () => ({ updateStatus: vi.fn() }),
}));
vi.mock("@/lib/api/employee-documents", () => ({
  listEmployeeDocuments: vi.fn().mockResolvedValue([]),
  sendDocumentAlert: vi.fn(),
  deleteEmployeeDocument: vi.fn(),
}));
vi.mock("@/lib/api/employees", () => ({
  getEmployeeTrainings: vi.fn().mockResolvedValue({ summary: {} }),
}));
vi.mock("./components/OnboardingGatesCard", () => ({
  default: ({ employeeId }: { employeeId: string }) => (
    <div data-testid="onboarding-gates-card">Onboarding gates for {employeeId}</div>
  ),
}));
vi.mock("./components/ActivityTab", () => ({
  ActivityTab: () => <div data-testid="activity-tab">Activity content</div>,
}));
vi.mock("./components/ShiftsTab", () => ({
  ShiftsTab: () => <div data-testid="shifts-tab">Shifts content</div>,
}));
vi.mock("./components/TrainingTab", () => ({
  TrainingTab: () => <div data-testid="training-tab">Training content</div>,
}));

import { DSPProfile } from "./DSPProfile";

const dsp: DSP = {
  id: "emp-42",
  uid: "user-42",
  userId: "user-42",
  fullName: "Jordan Taylor",
  email: "jordan@example.com",
  bio: "",
  dateOfBirth: "1992-04-10",
  workAvailability: true,
  hireDate: "2026-01-15",
  profilePicture: "",
  tagId: "",
  role: "DSP",
  address: "10 Main St",
  phoneNumber: "555-0100",
  emergencyContact: { name: "", relationship: "", phone: "" },
  status: "active",
  age: 34,
  clients: 0,
  completedTrainings: 0,
  totalTrainings: 0,
};

function LocationObserver() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <div data-testid="location-search">{location.search}</div>
      <button type="button" onClick={() => navigate(-1)}>
        Go Back
      </button>
    </>
  );
}

function renderProfile(initialEntry: string | string[] = "/agency/dsp-management/emp-42") {
  const entries = Array.isArray(initialEntry) ? initialEntry : [initialEntry];
  return render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Routes>
        <Route
          path="/agency/dsp-management/:dspId"
          element={
            <>
              <DSPProfile dsp={dsp} onBack={vi.fn()} />
              <LocationObserver />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mocks.mode = "ddd";
});
afterEach(cleanup);

describe("DSPProfile Onboarding Gates tab", () => {
  it("renders Onboarding Gates as its own tab in DDD mode instead of inside Profile", async () => {
    const user = userEvent.setup();
    renderProfile();

    const gatesTab = screen.getByRole("tab", { name: "Onboarding Gates" });
    expect(gatesTab).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Profile" }));
    expect(screen.queryByTestId("onboarding-gates-card")).not.toBeInTheDocument();

    await user.click(gatesTab);
    expect(await screen.findByTestId("onboarding-gates-card")).toHaveTextContent(
      "Onboarding gates for emp-42",
    );
  });

  it("deep-links straight to the Onboarding Gates tab via ?tab=Onboarding%20Gates", async () => {
    renderProfile("/agency/dsp-management/emp-42?tab=Onboarding%20Gates");

    expect(screen.getByRole("tab", { name: "Onboarding Gates" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(await screen.findByTestId("onboarding-gates-card")).toBeInTheDocument();
  });

  it("hides the Onboarding Gates tab outside DDD mode", async () => {
    mocks.mode = "hha";
    renderProfile("/agency/dsp-management/emp-42?tab=Onboarding%20Gates");

    expect(screen.queryByRole("tab", { name: "Onboarding Gates" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Activity" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(await screen.findByTestId("activity-tab")).toBeInTheDocument();
  });

  it("unlocks switching tabs by clearing documentId and documentKey query params", async () => {
    const user = userEvent.setup();
    renderProfile("/agency/dsp-management/emp-42?tab=Profile&documentId=doc-1&documentKey=cpr");

    expect(screen.getByRole("tab", { name: "Activity" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await user.click(screen.getByRole("tab", { name: "Profile" }));

    expect(screen.getByRole("tab", { name: "Profile" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const params = new URLSearchParams(screen.getByTestId("location-search").textContent ?? "");
    expect(params.get("tab")).toBe("Profile");
    expect(params.has("documentId")).toBe(false);
    expect(params.has("documentKey")).toBe(false);
  });

  it("resets activeTab to Activity when browser Back returns to a tabless URL", async () => {
    const user = userEvent.setup();
    renderProfile([
      "/agency/dsp-management/emp-42",
      "/agency/dsp-management/emp-42?tab=Training",
    ]);

    expect(screen.getByRole("tab", { name: "Training" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await user.click(screen.getByRole("button", { name: "Go Back" }));

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Activity" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });
  });

  it("clears stale ?tab=Onboarding Gates when switching DDD -> HHA -> DDD", async () => {
    const user = userEvent.setup();
    function ModeSwitchHarness() {
      const [, setTick] = useState(0);
      return (
        <>
          <button
            type="button"
            onClick={() => {
              mocks.mode = mocks.mode === "ddd" ? "hha" : "ddd";
              setTick((n) => n + 1);
            }}
          >
            Toggle Mode
          </button>
          <DSPProfile dsp={dsp} onBack={vi.fn()} />
          <LocationObserver />
        </>
      );
    }

    render(
      <MemoryRouter initialEntries={["/agency/dsp-management/emp-42?tab=Onboarding%20Gates"]}>
        <Routes>
          <Route path="/agency/dsp-management/:dspId" element={<ModeSwitchHarness />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("tab", { name: "Onboarding Gates" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // Switch DDD -> HHA: resets to Activity and clears stale ?tab=Onboarding Gates
    await user.click(screen.getByRole("button", { name: "Toggle Mode" }));
    await waitFor(() => {
      expect(screen.queryByRole("tab", { name: "Onboarding Gates" })).not.toBeInTheDocument();
      expect(screen.getByRole("tab", { name: "Activity" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      const params = new URLSearchParams(screen.getByTestId("location-search").textContent ?? "");
      expect(params.get("tab")).toBeNull();
    });

    // Switch HHA -> DDD: stays on Activity rather than jumping back to Onboarding Gates
    await user.click(screen.getByRole("button", { name: "Toggle Mode" }));
    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Onboarding Gates" })).toHaveAttribute(
        "aria-selected",
        "false",
      );
      expect(screen.getByRole("tab", { name: "Activity" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });
  });
});
