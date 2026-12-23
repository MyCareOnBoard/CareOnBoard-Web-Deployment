import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OnboardingGates } from "@/lib/api/onboarding-gates";

const api = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/api/onboarding-gates", () => ({
  getOnboardingGates: api.get,
  saveOnboardingGate: api.save,
  onboardingGateErrorMessage: (error: { response?: { data?: { error?: string } } }, fallback: string) => error?.response?.data?.error || fallback,
}));


import OnboardingGatesCard from "./OnboardingGatesCard";

const screening = (id: string, label: string, status: "not_started" | "cleared" = "not_started", clearedOn: string | null = null) =>
  ({ id, label, status, clearedOn, reference: null, note: null, updatedAt: null });
const gates = (overrides: Partial<OnboardingGates> = {}): OnboardingGates => ({
  cleared: false, revision: 2, today: "2026-12-07",
  screenings: [
    screening("fingerprinting", "Fingerprinting (IdentoGO / FARA)"),
    screening("drug_screen", "Drug screen", "cleared", "2026-11-20"),
    screening("dcf_cari", "DCF CARI check"),
    screening("dhs_central_registry", "DHS Central Registry check"),
  ],
  modules: [
    { id: "danielles_law", label: "Danielle's Law (DDD Life Threatening Emergencies)", state: "cleared", completedOn: "2026-11-02", trainingId: "t1" },
    { id: "pane", label: "Prevention of Abuse, Neglect and Exploitation (PANE)", state: "missing", completedOn: null, trainingId: null },
  ],
  ...overrides,
});

beforeEach(() => { vi.clearAllMocks(); api.get.mockResolvedValue(gates()); });
afterEach(cleanup);

describe("OnboardingGatesCard", () => {
  it("shows each screening and CDS module with its cleared state", async () => {
    render(<OnboardingGatesCard employeeId="emp-1" agencyId="agency-1" />);
    expect(await screen.findByText("Fingerprinting (IdentoGO / FARA)")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("emp-1", "agency-1", expect.any(AbortSignal));
    expect(screen.getByText("Not cleared", { selector: "header span" })).toBeInTheDocument();
    expect(screen.getByText(/Cleared 11\/20\/2026|Cleared 20\/11\/2026/)).toBeInTheDocument();
    expect(screen.getByText("Prevention of Abuse, Neglect and Exploitation (PANE)")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Staff upload completion certificates from Trainings on their dashboard; cleared once approved on the Trainings page.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Review in Trainings" })).toHaveAttribute(
      "href",
      "/agency/trainings?employeeId=emp-1",
    );
  });

  it("requires a cleared date before saving a Cleared result and sends the current revision", async () => {
    const user = userEvent.setup();
    api.save.mockResolvedValue(gates({ revision: 3, screenings: gates().screenings.map(gate => gate.id === "fingerprinting" ? { ...gate, status: "cleared", clearedOn: "2026-12-01" } : gate) }));
    render(<OnboardingGatesCard employeeId="emp-1" />);
    await user.click(await screen.findByRole("button", { name: "Update Fingerprinting (IdentoGO / FARA)" }));
    await user.selectOptions(screen.getByLabelText("Result"), "cleared");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await user.type(screen.getByLabelText("Date cleared (required)"), "2026-12-01");
    await user.type(screen.getByLabelText("Reference (optional)"), " PCN-9 ");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith("emp-1", "fingerprinting",
      { status: "cleared", clearedOn: "2026-12-01", reference: "PCN-9", note: null, expectedRevision: 2 }, undefined));
    expect(await screen.findByText(/Cleared 12\/1\/2026|Cleared 01\/12\/2026/)).toBeInTheDocument();
  });

  it("shows the server's message when a save fails", async () => {
    const user = userEvent.setup();
    api.save.mockRejectedValue({ response: { status: 400, data: { error: "The cleared date cannot be in the future." } } });
    render(<OnboardingGatesCard employeeId="emp-1" />);
    await user.click(await screen.findByRole("button", { name: "Update DCF CARI check" }));
    await user.selectOptions(screen.getByLabelText("Result"), "pending");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The cleared date cannot be in the future.");
  });
});
