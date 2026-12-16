import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { parseISO } from "date-fns";
import { isValidElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CHECKS_UNAVAILABLE, type AssignmentDecision } from "@/lib/api/assignment-decision";
import { formatCivilDate } from "@/lib/api/ci-tracker";

vi.mock("@/lib/firebase", () => ({ auth: { currentUser: null } }));
const api = vi.hoisted(() => ({
  listLocations: vi.fn(),
  getSettings: vi.fn(),
  rosterSuggestions: vi.fn(),
  createSession: vi.fn(),
  deleteSession: vi.fn(),
}));
const staffList = vi.hoisted(() => vi.fn());
const ensureProgramGoalsDocuments = vi.hoisted(() => vi.fn(async () => 0));
vi.mock("@/lib/api/ci-tracker", async () => ({
  ...(await vi.importActual<typeof import("@/lib/api/ci-tracker")>("@/lib/api/ci-tracker")),
  ciApi: api,
  listProgramStaff: staffList,
  ensureProgramGoalsDocuments,
}));
const createShift = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/shifts", async (orig) => ({ ...(await orig<typeof import("@/lib/api/shifts")>()), createShift }));
const getAssignmentDecision = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/assignment-decision", async (orig) => ({ ...(await orig<typeof import("@/lib/api/assignment-decision")>()), getAssignmentDecision }));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/components/ui/datePicker", () => ({
  default: ({ ariaLabel, setDate }: { ariaLabel?: string; setDate: (d: Date | null) => void }) => (
    <input aria-label={ariaLabel} onChange={(e) => setDate(e.target.value ? parseISO(e.target.value) : null)} />
  ),
}));
vi.mock("@/components/TimePicker", () => ({
  default: ({ value, onChange, children }: { value: string; onChange: (v: string) => void; children?: ReactNode }) => {
    const label = isValidElement<{ "aria-label"?: string }>(children) ? children.props["aria-label"] : undefined;
    return <input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />;
  },
}));

import { CiOutingForm } from "./CiOutingForm";

type Input = { employeeId: string; shiftId: string; date: string; startTime: string; endTime: string; serviceCode: string; serviceAuthorizationId?: string };
const keyOf = (clientId: string, input: Input) =>
  JSON.stringify(["a1", clientId, input.employeeId, "ddd", "shift", input.shiftId, input.serviceCode, input.date, input.date, input.startTime, input.endTime]);
const decide = (outcome: "CLEARED" | "WARNING" | "BLOCKED" | "inactive") =>
  async ({ clientId, input }: { clientId: string; input: Input }): Promise<AssignmentDecision> => {
    const base = { policyRevision: 1, evaluatedAt: "2026-12-16T10:00:00.000Z", contextKey: keyOf(clientId, input), hasRestrictedFindings: false };
    if (outcome === "inactive") return { ...base, state: "inactive", policyRevision: null, findings: [], canAcknowledge: false, inactiveReason: "checks_disabled" };
    if (outcome === "CLEARED") return { ...base, state: "ready", decision: "CLEARED", fingerprint: "a".repeat(64), findings: [], canAcknowledge: false };
    const severity = outcome === "BLOCKED" ? "mandatory" as const : "warning" as const;
    return { ...base, state: "ready", decision: outcome, fingerprint: "b".repeat(64), canAcknowledge: outcome === "WARNING",
      findings: [{ ruleId: "cpr", ruleVersion: 1, severity, code: "expired", message: `CPR expired for ${input.employeeId}` }] };
  };

beforeEach(() => {
  vi.clearAllMocks();
  api.listLocations.mockResolvedValue([]);
  api.getSettings.mockResolvedValue({ staffRatio: null, requireLibraryLocation: false, allowGroupRespite: false });
  staffList.mockResolvedValue([{ id: "e1", fullName: "Ama Boateng" }, { id: "e2", fullName: "Kofi Asare" }]);
  api.rosterSuggestions.mockImplementation(async ({ date, dates }: { date: string; dates?: string }) => {
    const days = [...new Set([date, ...(dates || "").split(",").filter(Boolean)])];
    return ["c1", "c2", "c3"].map((id) => ({
      clientId: id, clientName: `Client ${id}`, clientRef: id.toUpperCase(), serviceCode: "H2015", goalsApproved: true,
      // c1 names only e1; c2 names both, so e2 anchors on c2.
      assignedDspLists: days.map(() => (id === "c1" ? ["e1"] : ["e1", "e2"])),
      dayServices: days.map((d) => ({ date: d, serviceCode: "H2015", serviceAuthorizationId: `svc-${id}` })),
    }));
  });
  api.createSession.mockImplementation(async (input: { date: string }) => ({
    session: { id: `o-${input.date}`, shiftModel: "perStaff" },
    shiftTemplate: { date: input.date, startTime: "10:00", endTime: "14:00", serviceCode: "H2015", notesType: null, goalsType: null, location: null, clientId: "c1" },
    clientServiceCodes: {},
    staffAnchors: { e1: { clientId: "c1", serviceCode: "H2015", serviceAuthorizationId: "svc-c1" }, e2: { clientId: "c2", serviceCode: "H2015", serviceAuthorizationId: "svc-c2" } },
  }));
  api.deleteSession.mockResolvedValue({ id: "o-deleted", deleted: true });
  ensureProgramGoalsDocuments.mockResolvedValue(0);
  createShift.mockImplementation(async (body: { id: string }) => ({ success: true, shift: { id: body.id } }));
  getAssignmentDecision.mockImplementation(decide("CLEARED"));
});

async function fill({ clients = ["c1", "c2", "c3"], support = false, endDate = "", onCreated = vi.fn() }: { clients?: string[]; support?: boolean; endDate?: string; onCreated?: ReturnType<typeof vi.fn> } = {}) {
  render(<CiOutingForm agencyId="a1" onCancel={vi.fn()} onCreated={onCreated} />);
  fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: "2026-12-21" } });
  if (endDate) fireEvent.change(screen.getByLabelText(/^End date/), { target: { value: endDate } });
  await waitFor(() => expect(api.rosterSuggestions).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2026-12-21" }), expect.anything()));
  for (const id of clients) {
    fireEvent.focus(screen.getByRole("combobox", { name: "Add a client to the outing" }));
    fireEvent.click(await screen.findByRole("option", { name: new RegExp(`Client ${id}`) }));
  }
  fireEvent.click(await screen.findByRole("button", { name: /^Lead staff member:/ }));
  fireEvent.click(screen.getByRole("button", { name: "Ama Boateng" }));
  if (support) {
    fireEvent.click(screen.getByRole("button", { name: /^Other staff on the outing:/ }));
    fireEvent.click(screen.getByRole("button", { name: "Kofi Asare" }));
  }
  return { onCreated };
}
const submit = () => screen.getByRole("button", { name: /^Schedule outing/ });

describe("CiOutingForm submit button", () => {
  it.each([
    { label: "single day, lead only", support: false, endDate: "", count: "1 shift" },
    { label: "single day, lead + support (3 clients)", support: true, endDate: "", count: "2 shifts" },
    { label: "two days, lead only", support: false, endDate: "2026-12-22", count: "2 shifts" },
    { label: "two days, lead + support", support: true, endDate: "2026-12-22", count: "4 shifts" },
  ])("counts one shift per staff member per day ($label)", async ({ support, endDate, count }) => {
    await fill({ support, endDate });
    await waitFor(() => expect(submit()).toHaveTextContent(`Schedule outing (${count})`));
  }, 15_000);
});

describe("CiOutingForm assignment checks", () => {
  it("previews each staff shift on its anchor client and service row, and CLEARED allows save", async () => {
    await fill({ support: true, endDate: "2026-12-22" });
    await waitFor(() => expect(submit()).toBeEnabled());
    const calls = getAssignmentDecision.mock.calls.map(([s]) => [s.clientId, s.input.employeeId, s.input.date, s.input.serviceAuthorizationId]);
    expect(calls.slice(-4)).toEqual([
      ["c1", "e1", "2026-12-21", "svc-c1"], ["c2", "e2", "2026-12-21", "svc-c2"],
      ["c1", "e1", "2026-12-22", "svc-c1"], ["c2", "e2", "2026-12-22", "svc-c2"],
    ]);
    expect(screen.getByText("Cleared · configured requirements passed")).toBeInTheDocument();
    fireEvent.click(submit());
    await waitFor(() => expect(createShift).toHaveBeenCalledTimes(4));
    // Each saved shift carries the id its preview was keyed to.
    const previewIds = getAssignmentDecision.mock.calls.slice(-4).map(([s]) => s.input.shiftId);
    expect(createShift.mock.calls.map(([b]) => b.id)).toEqual(previewIds);
  }, 15_000);

  it.each(["BLOCKED", "inactive"] as const)("%s disables save and shows the findings, before any outing is created", async (outcome) => {
    getAssignmentDecision.mockImplementation(decide(outcome));
    await fill();
    await screen.findByText(outcome === "BLOCKED" ? "Blocked · requirements need attention" : "Blocked · assignment checks are turned off");
    if (outcome === "BLOCKED") expect(screen.getByText("CPR expired for e1")).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    fireEvent.click(submit());
    expect(api.createSession).not.toHaveBeenCalled();
  }, 15_000);

  it("WARNING needs consent and a reason, then sends the matching acknowledgment to createShift", async () => {
    getAssignmentDecision.mockImplementation(decide("WARNING"));
    await fill();
    await screen.findByText("Warning · requirements need review");
    expect(submit()).toBeDisabled();
    fireEvent.click(screen.getByLabelText("I reviewed these warnings"));
    expect(submit()).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Reason for assigning with warnings"), { target: { value: "Renewal booked" } });
    await waitFor(() => expect(submit()).toBeEnabled());
    fireEvent.click(submit());
    await waitFor(() => expect(createShift).toHaveBeenCalledTimes(1));
    const [preview] = getAssignmentDecision.mock.calls.at(-1)!;
    expect(createShift.mock.calls[0][0]).toMatchObject({
      id: preview.input.shiftId,
      clientId: "c1",
      assignmentAcknowledgments: [{ contextKey: keyOf("c1", preview.input), fingerprint: "b".repeat(64), reason: "Renewal booked" }],
    });
  }, 15_000);

  it("shows the server's changed decision when POST /shifts refuses a shift", async () => {
    await fill();
    await waitFor(() => expect(submit()).toBeEnabled());
    const [preview] = getAssignmentDecision.mock.calls.at(-1)!;
    const changed = await decide("BLOCKED")(preview);
    createShift.mockRejectedValueOnce({ response: { status: 409, data: { code: "ASSIGNMENT_DECISION_CHANGED", error: "Requirements changed.", assignmentDecisions: { [changed.contextKey]: changed } } } });
    fireEvent.click(submit());
    await screen.findByText("CPR expired for e1");
    expect(screen.getByText("Blocked · requirements need attention")).toBeInTheDocument();
  }, 15_000);

  it("multi-staff WARNING (Lead CLEARED + Support WARNING) keeps card mounted while typing and sends the full reason", async () => {
    getAssignmentDecision.mockImplementation(async (selection: { clientId: string; input: Input }) =>
      decide(selection.input.employeeId === "e2" ? "WARNING" : "CLEARED")(selection));
    await fill({ support: true });
    await screen.findByText("Warning · requirements need review");
    expect(screen.queryByText("Cleared · configured requirements passed")).not.toBeInTheDocument();
    expect(screen.getByText(/Staff and client requirements · Kofi Asare/)).toBeInTheDocument();
    expect(submit()).toBeDisabled();

    fireEvent.click(screen.getByLabelText("I reviewed these warnings"));
    const textarea = screen.getByLabelText("Reason for assigning with warnings");
    const fullReason = "Renewal booked";
    for (let i = 1; i <= fullReason.length; i += 1) {
      fireEvent.change(textarea, { target: { value: fullReason.slice(0, i) } });
      expect(textarea).toBeInTheDocument();
      expect(screen.getByText("Warning · requirements need review")).toBeInTheDocument();
      expect(screen.queryByText("Cleared · configured requirements passed")).not.toBeInTheDocument();
    }
    await waitFor(() => expect(submit()).toBeEnabled());

    fireEvent.click(submit());
    await waitFor(() => expect(createShift).toHaveBeenCalledTimes(2));
    const e2Call = createShift.mock.calls.map(([b]) => b).find((b) => b.employeeId === "e2");
    const e1Call = createShift.mock.calls.map(([b]) => b).find((b) => b.employeeId === "e1");
    expect(e1Call.assignmentAcknowledgments).toEqual([]);
    expect(e2Call.assignmentAcknowledgments).toEqual([expect.objectContaining({ reason: "Renewal booked" })]);
  }, 15_000);

  it("2x WARNING keeps both cards mounted while typing, falls back to email when fullName is missing, and sends both reasons", async () => {
    staffList.mockResolvedValue([{ id: "e1", fullName: "Ama Boateng" }, { id: "e2", fullName: "", email: "kofi@example.com" }]);
    getAssignmentDecision.mockImplementation(decide("WARNING"));
    render(<CiOutingForm agencyId="a1" onCancel={vi.fn()} onCreated={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: "2026-12-21" } });
    await waitFor(() => expect(api.rosterSuggestions).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2026-12-21" }), expect.anything()));
    for (const id of ["c1", "c2"]) {
      fireEvent.focus(screen.getByRole("combobox", { name: "Add a client to the outing" }));
      fireEvent.click(await screen.findByRole("option", { name: new RegExp(`Client ${id}`) }));
    }
    fireEvent.click(await screen.findByRole("button", { name: /^Lead staff member:/ }));
    fireEvent.click(screen.getByRole("button", { name: "Ama Boateng" }));
    fireEvent.click(screen.getByRole("button", { name: /^Other staff on the outing:/ }));
    fireEvent.click(screen.getByRole("button", { name: "kofi@example.com" }));

    await waitFor(() => expect(screen.getAllByText("Warning · requirements need review")).toHaveLength(2));
    expect(screen.getByText(/Staff and client requirements · kofi@example\.com/)).toBeInTheDocument();

    const checkboxes = screen.getAllByLabelText("I reviewed these warnings");
    const textareas = screen.getAllByLabelText("Reason for assigning with warnings");
    fireEvent.click(checkboxes[0]);
    fireEvent.change(textareas[0], { target: { value: "L" } });
    fireEvent.change(textareas[0], { target: { value: "Lead ok" } });
    expect(screen.getAllByText("Warning · requirements need review")).toHaveLength(2);
    expect(submit()).toBeDisabled();

    fireEvent.click(checkboxes[1]);
    fireEvent.change(textareas[1], { target: { value: "S" } });
    fireEvent.change(textareas[1], { target: { value: "Support ok" } });
    expect(screen.getAllByText("Warning · requirements need review")).toHaveLength(2);
    expect(screen.queryByText("Cleared · configured requirements passed")).not.toBeInTheDocument();
    await waitFor(() => expect(submit()).toBeEnabled());

    fireEvent.click(submit());
    await waitFor(() => expect(createShift).toHaveBeenCalledTimes(2));
    expect(createShift.mock.calls.find(([b]) => b.employeeId === "e1")![0].assignmentAcknowledgments).toEqual([expect.objectContaining({ reason: "Lead ok" })]);
    expect(createShift.mock.calls.find(([b]) => b.employeeId === "e2")![0].assignmentAcknowledgments).toEqual([expect.objectContaining({ reason: "Support ok" })]);
  }, 15_000);

  it("fails closed when dayServices is missing or anchor is null", async () => {
    api.rosterSuggestions.mockResolvedValue([
      { clientId: "c1", clientName: "Client c1", clientRef: "C1", serviceCode: "H2015", goalsApproved: true, assignedDspLists: [["e1"]] },
    ]);
    await fill({ clients: ["c1"] });
    await screen.findByText("Checks unavailable");
    expect(screen.getByText(CHECKS_UNAVAILABLE)).toBeInTheDocument();
    expect(screen.queryByText("Cleared · configured requirements passed")).not.toBeInTheDocument();
    expect(getAssignmentDecision).not.toHaveBeenCalled();
    expect(submit()).toBeDisabled();
  }, 15_000);

  it("clears cached check state when checks become empty so refetch keeps Save disabled while loading", async () => {
    await fill({ clients: ["c1"] });
    await waitFor(() => expect(submit()).toBeEnabled());

    let resolveRefetch!: (d: AssignmentDecision) => void;
    getAssignmentDecision.mockImplementationOnce(() => new Promise<AssignmentDecision>((resolve) => { resolveRefetch = resolve; }));

    // Temporarily make times invalid so checks becomes empty.
    fireEvent.change(screen.getByLabelText(/^Clock out time/), { target: { value: "09:00" } });
    expect(submit()).toBeDisabled();

    // Restore original times (same checksKey): must stay loading and disabled until refetch resolves.
    fireEvent.change(screen.getByLabelText(/^Clock out time/), { target: { value: "14:00" } });
    await screen.findByText("Checking requirements…");
    expect(submit()).toBeDisabled();

    const [lastSelection] = getAssignmentDecision.mock.calls.at(-1)!;
    resolveRefetch(await decide("CLEARED")(lastSelection));
    await waitFor(() => expect(submit()).toBeEnabled());
  }, 15_000);

  it("bounds concurrent getAssignmentDecision preview requests to at most 6 in flight", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    getAssignmentDecision.mockImplementation(async (selection: { clientId: string; input: Input }, signal?: AbortSignal) => {
      if (signal?.aborted) throw new Error("aborted");
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      let done = false;
      const finish = () => { if (!done) { done = true; inFlight -= 1; } };
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => { finish(); resolve(); }, 10);
        signal?.addEventListener("abort", () => { clearTimeout(timer); finish(); reject(new Error("aborted")); }, { once: true });
      });
      return decide("CLEARED")(selection);
    });
    // 5 days x 2 staff = 10 checks
    await fill({ support: true, endDate: "2026-12-25" });
    await waitFor(() => expect(submit()).toBeEnabled());
    expect(maxInFlight).toBe(6);
  }, 15_000);

  it("rolls back the empty outing on 409 BLOCKED refusal, bypasses stale server refusal override when times or anchor client change, and leaves Save enabled", async () => {
    const { onCreated } = await fill({ clients: ["c1", "c2"] });
    await waitFor(() => expect(submit()).toBeEnabled());
    const [firstPreview] = getAssignmentDecision.mock.calls.at(-1)!;
    const blocked = await decide("BLOCKED")(firstPreview);
    createShift.mockRejectedValueOnce({ response: { status: 409, data: { code: "ASSIGNMENT_DECISION_CHANGED", error: "Requirements changed.", assignmentDecisions: { [blocked.contextKey]: blocked } } } });
    fireEvent.click(submit());
    await screen.findByText("Blocked · requirements need attention");
    expect(api.deleteSession).toHaveBeenCalledTimes(1);
    expect(api.deleteSession).toHaveBeenCalledWith("o-2026-12-21");
    expect(ensureProgramGoalsDocuments).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Outing not saved", variant: "destructive" }));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("The outing wasn't created because these shifts couldn't be created:");
    expect(alert).toHaveTextContent("Resolve or acknowledge the requirements above, or adjust the details, then try scheduling again.");
    expect(alert).not.toHaveTextContent(/The outing was saved/i);
    expect(alert).not.toHaveTextContent(/Community inclusion page/i);
    expect(submit()).toBeDisabled();

    // Changing end time generates a fresh shiftId, bypasses the stale override, and leaves Save enabled because no empty outing was left on the server.
    fireEvent.change(screen.getByLabelText(/^Clock out time/), { target: { value: "15:00" } });
    await screen.findByText("Cleared · configured requirements passed");
    await waitFor(() => expect(submit()).toBeEnabled());
    const [timeChangedPreview] = getAssignmentDecision.mock.calls.at(-1)!;
    expect(timeChangedPreview.input.shiftId).not.toBe(firstPreview.input.shiftId);
    expect(timeChangedPreview.input.endTime).toBe("15:00");

    // Reverting end time restores the server refusal override, then removing c1 shifts anchor to c2 and bypasses it too (with Save enabled).
    fireEvent.change(screen.getByLabelText(/^Clock out time/), { target: { value: "14:00" } });
    await screen.findByText("Blocked · requirements need attention");
    expect(submit()).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Remove Client c1" }));
    await screen.findByText("Cleared · configured requirements passed");
    await waitFor(() => expect(submit()).toBeEnabled());
    const [clientChangedPreview] = getAssignmentDecision.mock.calls.at(-1)!;
    expect(clientChangedPreview.clientId).toBe("c2");
    expect(clientChangedPreview.input.shiftId).not.toBe(firstPreview.input.shiftId);
    expect(api.createSession).toHaveBeenCalledTimes(1);
  }, 15_000);

  it("prevents duplicate createSession when inputs are edited after a partial save and reuses the saved session after reverting", async () => {
    const { onCreated } = await fill({ support: true });
    await waitFor(() => expect(submit()).toBeEnabled());
    const previews = getAssignmentDecision.mock.calls.slice(-2).map(([s]) => s);
    const supportPreview = previews.find((s) => s.input.employeeId === "e2")!;
    const changedWarning = await decide("WARNING")(supportPreview);

    createShift.mockImplementationOnce(async (body: { id: string }) => ({ success: true, shift: { id: body.id } }));
    createShift.mockRejectedValueOnce({
      response: { status: 409, data: { code: "ASSIGNMENT_DECISION_CHANGED", error: "Requirements changed.", assignmentDecisions: { [changedWarning.contextKey]: changedWarning } } },
    });

    fireEvent.click(submit());
    await screen.findByText("Warning · requirements need review");
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.deleteSession).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/Kofi Asare: Requirements changed\./);

    // Removing the refused support staff leaves only cleared Lead checks, so partialSaveEdited is what keeps Save disabled.
    const otherStaffTrigger = () => screen.getByRole("button", { name: /^Other staff on the outing:/ });
    if (otherStaffTrigger().getAttribute("aria-expanded") !== "true") fireEvent.click(otherStaffTrigger());
    fireEvent.click(screen.getByRole("button", { name: "Kofi Asare" }));
    fireEvent.click(otherStaffTrigger());
    await screen.findByText("Cleared · configured requirements passed");

    const editedAlert = screen.getByRole("alert");
    expect(editedAlert).toHaveTextContent(/already saved on the server/i);
    expect(editedAlert).toHaveTextContent(/Revert your changes/i);
    expect(editedAlert).toHaveTextContent(/Community inclusion page/i);
    expect(submit()).toBeDisabled();
    fireEvent.click(submit());
    expect(api.createSession).toHaveBeenCalledTimes(1);

    // Reverting back to the original inputs restores the refusal card and allows retrying on the same session without duplicating it.
    if (otherStaffTrigger().getAttribute("aria-expanded") !== "true") fireEvent.click(otherStaffTrigger());
    fireEvent.click(screen.getByRole("button", { name: "Kofi Asare" }));
    fireEvent.click(otherStaffTrigger());
    await screen.findByText("Warning · requirements need review");
    expect(screen.getByRole("alert")).toHaveTextContent(/Resolve or acknowledge the requirements above, then try scheduling again/);

    fireEvent.click(screen.getByLabelText("I reviewed these warnings"));
    fireEvent.change(screen.getByLabelText("Reason for assigning with warnings"), { target: { value: "Approved after revert" } });
    await waitFor(() => expect(submit()).toBeEnabled());

    createShift.mockClear();
    fireEvent.click(submit());
    await waitFor(() => expect(onCreated).toHaveBeenLastCalledWith(expect.any(Array), true));
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(createShift).toHaveBeenCalledTimes(1);
    expect(createShift.mock.calls[0][0]).toMatchObject({
      id: supportPreview.input.shiftId,
      ciSessionId: "o-2026-12-21",
      employeeId: "e2",
      clientId: "c2",
      assignmentAcknowledgments: [{ contextKey: changedWarning.contextKey, fingerprint: changedWarning.fingerprint, reason: "Approved after revert" }],
    });
  }, 15_000);

  it("halts multi-day creation on Day 1 assignment refusal and retries only the failed shift on the existing session after acknowledging", async () => {
    const { onCreated } = await fill({ support: true, endDate: "2026-12-22" });
    await waitFor(() => expect(submit()).toBeEnabled());
    const day1Previews = getAssignmentDecision.mock.calls.slice(-4).map(([s]) => s);
    const day1SupportPreview = day1Previews.find((s) => s.input.date === "2026-12-21" && s.input.employeeId === "e2")!;
    const changedWarning = await decide("WARNING")(day1SupportPreview);

    createShift.mockImplementationOnce(async (body: { id: string }) => ({ success: true, shift: { id: body.id } }));
    createShift.mockRejectedValueOnce({
      response: { status: 409, data: { code: "ASSIGNMENT_DECISION_CHANGED", error: "Requirements changed.", assignmentDecisions: { [changedWarning.contextKey]: changedWarning } } },
    });

    fireEvent.click(submit());
    await screen.findByText("Warning · requirements need review");
    // Multi-day loop stopped after Day 1 refusal: Day 2 createSession was NOT called, and Day 1 was kept because Lead succeeded.
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.createSession).toHaveBeenCalledWith(expect.objectContaining({ date: "2026-12-21" }));
    expect(api.deleteSession).not.toHaveBeenCalled();
    expect(screen.getByText(/Resolve or acknowledge the requirements above, then try scheduling again/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(`Remaining day (${formatCivilDate("2026-12-22")}): Not scheduled yet; resolve the refusal above and try scheduling again.`);
    expect(screen.queryByText(/Use Add attendee/)).not.toBeInTheDocument();
    expect(submit()).toBeDisabled();

    // Acknowledge the server's new warning and click Save again.
    fireEvent.click(screen.getByLabelText("I reviewed these warnings"));
    fireEvent.change(screen.getByLabelText("Reason for assigning with warnings"), { target: { value: "Approved on retry" } });
    await waitFor(() => expect(submit()).toBeEnabled());

    createShift.mockClear();
    fireEvent.click(submit());
    await waitFor(() => expect(onCreated).toHaveBeenLastCalledWith(expect.any(Array), true));

    // Day 1 session was reused (no duplicate createSession), Day 2 session was created once.
    expect(api.createSession).toHaveBeenCalledTimes(2);
    expect(api.createSession.mock.calls.map(([arg]) => arg.date)).toEqual(["2026-12-21", "2026-12-22"]);
    // Retry created ONLY Day 1's e2 shift (reusing session + shiftId + acknowledgment) plus Day 2's e1 and e2 shifts.
    expect(createShift).toHaveBeenCalledTimes(3);
    expect(createShift.mock.calls[0][0]).toMatchObject({
      id: day1SupportPreview.input.shiftId,
      ciSessionId: "o-2026-12-21",
      employeeId: "e2",
      clientId: "c2",
      assignmentAcknowledgments: [{ contextKey: changedWarning.contextKey, fingerprint: changedWarning.fingerprint, reason: "Approved on retry" }],
    });
    expect(createShift.mock.calls.slice(1).map(([b]) => [b.ciSessionId, b.employeeId])).toEqual([
      ["o-2026-12-22", "e1"],
      ["o-2026-12-22", "e2"],
    ]);
  }, 15_000);

  it("lists unattempted remaining days in the failure alert when a 3-day save halts on Day 1 refusal, then schedules them on retry", async () => {
    const { onCreated } = await fill({ support: true, endDate: "2026-12-23" });
    await waitFor(() => expect(submit()).toBeEnabled());
    const previews = getAssignmentDecision.mock.calls.slice(-6).map(([s]) => s);
    const day1SupportPreview = previews.find((s) => s.input.date === "2026-12-21" && s.input.employeeId === "e2")!;
    const changedWarning = await decide("WARNING")(day1SupportPreview);

    createShift.mockImplementationOnce(async (body: { id: string }) => ({ success: true, shift: { id: body.id } }));
    createShift.mockRejectedValueOnce({
      response: { status: 409, data: { code: "ASSIGNMENT_DECISION_CHANGED", error: "Requirements changed.", assignmentDecisions: { [changedWarning.contextKey]: changedWarning } } },
    });

    fireEvent.click(submit());
    await screen.findByText("Warning · requirements need review");
    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.createSession).toHaveBeenCalledWith(expect.objectContaining({ date: "2026-12-21" }));
    expect(api.deleteSession).not.toHaveBeenCalled();

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(`Kofi Asare (${formatCivilDate("2026-12-21")}): Requirements changed.`);
    expect(alert).toHaveTextContent(
      `Remaining days (${formatCivilDate("2026-12-22")} to ${formatCivilDate("2026-12-23")}): Not scheduled yet; resolve the refusal above and try scheduling again.`,
    );

    fireEvent.click(screen.getByLabelText("I reviewed these warnings"));
    fireEvent.change(screen.getByLabelText("Reason for assigning with warnings"), { target: { value: "Approved for all days" } });
    await waitFor(() => expect(submit()).toBeEnabled());

    createShift.mockClear();
    fireEvent.click(submit());
    await waitFor(() => expect(onCreated).toHaveBeenLastCalledWith(expect.any(Array), true));

    expect(api.createSession).toHaveBeenCalledTimes(3);
    expect(api.createSession.mock.calls.map(([arg]) => arg.date)).toEqual(["2026-12-21", "2026-12-22", "2026-12-23"]);
    expect(createShift.mock.calls.map(([b]) => [b.ciSessionId, b.employeeId])).toEqual([
      ["o-2026-12-21", "e2"],
      ["o-2026-12-22", "e1"],
      ["o-2026-12-22", "e2"],
      ["o-2026-12-23", "e1"],
      ["o-2026-12-23", "e2"],
    ]);
  }, 15_000);

  it("replaces Cleared with unavailable state on 503 assignment error without assignmentDecisions, rolls back the empty outing, and creates a fresh session on retry", async () => {
    const { onCreated } = await fill({ clients: ["c1"] });
    await waitFor(() => expect(submit()).toBeEnabled());

    createShift.mockRejectedValueOnce({
      response: { status: 503, data: { code: "ASSIGNMENT_REQUIREMENTS_UNAVAILABLE", error: "Service unavailable" } },
    });

    fireEvent.click(submit());
    await screen.findByText("Checks unavailable");
    expect(api.deleteSession).toHaveBeenCalledTimes(1);
    expect(api.deleteSession).toHaveBeenCalledWith("o-2026-12-21");
    expect(ensureProgramGoalsDocuments).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByText("The outing wasn't created because these shifts couldn't be created:")).toBeInTheDocument();
    expect(screen.queryByText("Cleared · configured requirements passed")).not.toBeInTheDocument();
    expect(submit()).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Retry checks" }));
    await screen.findByText("Cleared · configured requirements passed");
    await waitFor(() => expect(submit()).toBeEnabled());

    fireEvent.click(submit());
    await waitFor(() => expect(onCreated).toHaveBeenLastCalledWith(expect.any(Array), true));
    // Created a fresh session on retry because the empty session from the first attempt was rolled back.
    expect(api.createSession).toHaveBeenCalledTimes(2);
    expect(createShift).toHaveBeenCalledTimes(2);
  }, 15_000);

  it("skips support shift creation and rolls back the fresh session when Lead fails on a multi-staff outing", async () => {
    const { onCreated } = await fill({ support: true });
    await waitFor(() => expect(submit()).toBeEnabled());
    const previews = getAssignmentDecision.mock.calls.slice(-2).map(([s]) => s);
    const leadPreview = previews.find((s) => s.input.employeeId === "e1")!;
    const blocked = await decide("BLOCKED")(leadPreview);

    createShift.mockRejectedValueOnce({
      response: { status: 409, data: { code: "ASSIGNMENT_DECISION_CHANGED", error: "Requirements changed.", assignmentDecisions: { [blocked.contextKey]: blocked } } },
    });

    fireEvent.click(submit());
    await screen.findByText("Blocked · requirements need attention");

    // Support shift was NOT attempted because Lead failed on a brand new session.
    expect(createShift).toHaveBeenCalledTimes(1);
    expect(createShift.mock.calls[0][0]).toMatchObject({ employeeId: "e1", ciRole: "lead" });
    expect(api.deleteSession).toHaveBeenCalledTimes(1);
    expect(api.deleteSession).toHaveBeenCalledWith("o-2026-12-21");
    expect(ensureProgramGoalsDocuments).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("The outing wasn't created because these shifts couldn't be created:");
    expect(alert).toHaveTextContent(/Ama Boateng: Requirements changed\./);
    expect(alert).toHaveTextContent(/Kofi Asare: Not attempted because the lead staff member's shift couldn't be created\./);
    expect(alert).not.toHaveTextContent(/Community inclusion page/i);

    // Editing form inputs is NOT blocked by partialSaveKey because the empty outing was rolled back.
    fireEvent.change(screen.getByLabelText(/^Clock out time/), { target: { value: "15:00" } });
    await screen.findByText("Cleared · configured requirements passed");
    await waitFor(() => expect(submit()).toBeEnabled());
  }, 15_000);

  it("rolls back only Day 2 when Day 1 succeeds and Day 2 fails all shifts, then creates only Day 2 on retry", async () => {
    const { onCreated } = await fill({ support: true, endDate: "2026-12-22" });
    await waitFor(() => expect(submit()).toBeEnabled());
    const previews = getAssignmentDecision.mock.calls.slice(-4).map(([s]) => s);
    const day2LeadPreview = previews.find((s) => s.input.date === "2026-12-22" && s.input.employeeId === "e1")!;
    const day2Warning = await decide("WARNING")(day2LeadPreview);

    // Day 1 e1 + e2 succeed; Day 2 e1 fails with WARNING (Day 2 e2 should not be attempted).
    createShift.mockImplementationOnce(async (body: { id: string }) => ({ success: true, shift: { id: body.id } }));
    createShift.mockImplementationOnce(async (body: { id: string }) => ({ success: true, shift: { id: body.id } }));
    createShift.mockRejectedValueOnce({
      response: { status: 409, data: { code: "ASSIGNMENT_DECISION_CHANGED", error: "Requirements changed.", assignmentDecisions: { [day2Warning.contextKey]: day2Warning } } },
    });

    fireEvent.click(submit());
    await screen.findByText("Warning · requirements need review");

    expect(api.createSession).toHaveBeenCalledTimes(2);
    expect(api.deleteSession).toHaveBeenCalledTimes(1);
    expect(api.deleteSession).toHaveBeenCalledWith("o-2026-12-22");
    expect(createShift).toHaveBeenCalledTimes(3);
    expect(onCreated).toHaveBeenCalledWith(expect.any(Array), false);
    expect(screen.getByRole("alert")).toHaveTextContent("The outing was saved, but these shifts weren't created:");

    // Acknowledge Day 2 warning and retry: Day 1 stays saved (no duplicate createSession), only Day 2 is created fresh.
    fireEvent.click(screen.getByLabelText("I reviewed these warnings"));
    fireEvent.change(screen.getByLabelText("Reason for assigning with warnings"), { target: { value: "Approved Day 2" } });
    await waitFor(() => expect(submit()).toBeEnabled());

    createShift.mockClear();
    fireEvent.click(submit());
    await waitFor(() => expect(onCreated).toHaveBeenLastCalledWith(expect.any(Array), true));

    expect(api.createSession).toHaveBeenCalledTimes(3);
    expect(api.createSession.mock.calls.map(([arg]) => arg.date)).toEqual(["2026-12-21", "2026-12-22", "2026-12-22"]);
    expect(createShift).toHaveBeenCalledTimes(2);
    expect(createShift.mock.calls.map(([b]) => [b.ciSessionId, b.employeeId])).toEqual([
      ["o-2026-12-22", "e1"],
      ["o-2026-12-22", "e2"],
    ]);
    expect(createShift.mock.calls[0][0].assignmentAcknowledgments).toEqual([
      { contextKey: day2Warning.contextKey, fingerprint: day2Warning.fingerprint, reason: "Approved Day 2" },
    ]);
  }, 15_000);

  it("keeps partialSaveKey and reuses the saved session on retry if deleteSession rollback fails", async () => {
    const { onCreated } = await fill({ clients: ["c1"] });
    await waitFor(() => expect(submit()).toBeEnabled());
    const [preview] = getAssignmentDecision.mock.calls.at(-1)!;
    const changedWarning = await decide("WARNING")(preview);

    createShift.mockRejectedValueOnce({
      response: { status: 409, data: { code: "ASSIGNMENT_DECISION_CHANGED", error: "Requirements changed.", assignmentDecisions: { [changedWarning.contextKey]: changedWarning } } },
    });
    api.deleteSession.mockRejectedValueOnce({ response: { status: 500, data: { error: "Delete failed" } } });

    fireEvent.click(submit());
    await screen.findByText("Warning · requirements need review");

    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(api.deleteSession).toHaveBeenCalledTimes(1);
    expect(api.deleteSession).toHaveBeenCalledWith("o-2026-12-21");
    expect(ensureProgramGoalsDocuments).not.toHaveBeenCalled();

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("The outing was saved, but these shifts weren't created:");
    expect(alert).toHaveTextContent(/Empty outing couldn't be removed automatically \(Delete failed\)/);

    // Editing inputs keeps Save disabled because the empty session still exists on the server.
    fireEvent.change(screen.getByLabelText(/^Clock out time/), { target: { value: "15:00" } });
    await screen.findByText("Cleared · configured requirements passed");
    expect(submit()).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent(/already saved on the server/i);

    // Reverting, acknowledging, and retrying reuses the existing session without creating a duplicate.
    fireEvent.change(screen.getByLabelText(/^Clock out time/), { target: { value: "14:00" } });
    await screen.findByText("Warning · requirements need review");
    fireEvent.click(screen.getByLabelText("I reviewed these warnings"));
    fireEvent.change(screen.getByLabelText("Reason for assigning with warnings"), { target: { value: "Approved on retry" } });
    await waitFor(() => expect(submit()).toBeEnabled());

    createShift.mockClear();
    fireEvent.click(submit());
    await waitFor(() => expect(onCreated).toHaveBeenLastCalledWith(expect.any(Array), true));

    expect(api.createSession).toHaveBeenCalledTimes(1);
    expect(createShift).toHaveBeenCalledTimes(1);
    expect(createShift.mock.calls[0][0]).toMatchObject({
      id: preview.input.shiftId,
      ciSessionId: "o-2026-12-21",
      employeeId: "e1",
      assignmentAcknowledgments: [{ contextKey: changedWarning.contextKey, fingerprint: changedWarning.fingerprint, reason: "Approved on retry" }],
    });
  }, 15_000);

  it("hides summary note for weekend-only range with skip weekends, and shows first weekday for single-weekday range", async () => {
    render(<CiOutingForm agencyId="a1" onCancel={vi.fn()} onCreated={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: "2026-12-19" } });
    fireEvent.change(screen.getByLabelText(/^End date/), { target: { value: "2026-12-20" } });
    await waitFor(() => expect(api.rosterSuggestions).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2026-12-19" }), expect.anything()));
    fireEvent.focus(screen.getByRole("combobox", { name: "Add a client to the outing" }));
    fireEvent.click(await screen.findByRole("option", { name: /Client c1/ }));

    fireEvent.click(screen.getByLabelText("Skip Saturdays and Sundays"));
    expect(screen.getByText("Those dates are all weekend days.")).toBeInTheDocument();
    expect(screen.queryByText(/will be created as one outing/)).not.toBeInTheDocument();

    // Extend end date to Monday 2026-12-21 with skip weekends still enabled: single weekday = Monday.
    fireEvent.change(screen.getByLabelText(/^End date/), { target: { value: "2026-12-21" } });
    expect(screen.queryByText("Those dates are all weekend days.")).not.toBeInTheDocument();
    const note = await screen.findByText(/will be created as one outing/);
    expect(note.parentElement).toHaveTextContent(formatCivilDate("2026-12-21"));
    expect(note.parentElement).not.toHaveTextContent(formatCivilDate("2026-12-19"));
  }, 15_000);

  it("shows the Eastern time abbreviation (EST/EDT) for the chosen start date next to the time pickers", async () => {
    render(<CiOutingForm agencyId="a1" onCancel={vi.fn()} onCreated={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: "2026-12-21" } });
    await waitFor(() =>
      expect(api.rosterSuggestions).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2026-12-21" }), expect.anything()),
    );
    expect(screen.getByText("Times are in Eastern time (EST).")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: "2026-07-15" } });
    await waitFor(() =>
      expect(api.rosterSuggestions).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2026-07-15" }), expect.anything()),
    );
    expect(screen.getByText("Times are in Eastern time (EDT).")).toBeInTheDocument();
  }, 15_000);
});
