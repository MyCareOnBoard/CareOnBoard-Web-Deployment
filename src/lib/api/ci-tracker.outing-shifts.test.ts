import { beforeEach, describe, expect, it, vi } from "vitest";

const createShift = vi.hoisted(() => vi.fn());
vi.mock("./shifts", async (orig) => ({ ...(await orig<typeof import("./shifts")>()), createShift }));

import { isScheduledShift } from "./shifts";

import { ciApi, createOutingShifts, createSupportShifts, formatClock, knownOutingProgram, shiftClockText, outingShiftProgram, type CiSession, type CiShiftTemplate } from "./ci-tracker";

const template: CiShiftTemplate = { date: "2026-12-14", startTime: "10:00", endTime: "14:00", serviceCode: "H2015", notesType: "ci", goalsType: null, location: null };

beforeEach(() => {
  createShift.mockReset();
  createShift.mockImplementation(async (body: { employeeId: string }) => ({ shift: { id: `sh-${body.employeeId}` } }));
});

describe("outing shift creation", () => {
  it("per-staff: one lead shift tied to the anchor, never clientIds or per-client shifts", async () => {
    const lead = await createSupportShifts({ agencyId: "a1", sessionId: "o1", employeeIds: ["e1"], template, clientId: "c2", serviceCode: "H2015-U1", ciRole: "lead" });
    expect(lead).toEqual([{ employeeId: "e1", ok: true, shift: { id: "sh-e1" } }]);
    expect(createShift).toHaveBeenCalledTimes(1);
    const body = createShift.mock.calls[0][0];
    expect(body).toMatchObject({ employeeId: "e1", clientId: "c2", ciSessionId: "o1", ciRole: "lead", serviceCode: "H2015-U1" });
    expect(body).not.toHaveProperty("clientIds");
    expect(body).not.toHaveProperty("notesType");
  });

  it("support shifts default to ciRole support and report server rejections", async () => {
    createShift.mockRejectedValueOnce(new Error("nope"));
    const rows = await createSupportShifts({ agencyId: "a1", sessionId: "o1", employeeIds: ["e2", "e3"], template, clientId: "c1" });
    expect(rows.map((r) => r.ok)).toEqual([false, true]);
    expect(createShift.mock.calls[1][0]).toMatchObject({ ciRole: "support", clientId: "c1" });
  });

  it("per-staff: anchors each staff shift to that staff member's assigned client and service row when provided", async () => {
    await createSupportShifts({
      agencyId: "a1",
      sessionId: "o1",
      employeeIds: ["e1", "e2"],
      template,
      clientId: "c1",
      serviceCode: "H2015-CI",
      staffAnchors: {
        e1: { clientId: "c1", serviceCode: "H2015-CI", serviceAuthorizationId: "svc-c1" },
        e2: { clientId: "c2", serviceCode: "H2015", serviceAuthorizationId: "svc-c2" },
      },
    });
    expect(createShift.mock.calls[0][0]).toMatchObject({ employeeId: "e1", clientId: "c1", serviceCode: "H2015-CI", serviceAuthorizationId: "svc-c1" });
    expect(createShift.mock.calls[1][0]).toMatchObject({ employeeId: "e2", clientId: "c2", serviceCode: "H2015", serviceAuthorizationId: "svc-c2" });
  });

  it("forwards each shift's own assignment acknowledgments and pre-chosen id to createShift", async () => {
    const key = (clientId: string, employeeId: string, shiftId: string) => JSON.stringify(["a1", clientId, employeeId, "ddd", "shift", shiftId, "H2015", "2026-12-14", "2026-12-14", "10:00", "14:00"]);
    const acks = [
      { contextKey: key("c1", "e1", "id-e1"), fingerprint: "f".repeat(64), reason: "Reviewed" },
      { contextKey: key("c2", "e2", "id-e2"), fingerprint: "a".repeat(64), reason: "Reviewed too" },
    ];
    await createSupportShifts({ agencyId: "a1", sessionId: "o1", employeeIds: ["e1", "e2"], template, clientId: "c1", shiftIds: { e1: "id-e1", e2: "id-e2" }, assignmentAcknowledgments: acks,
      staffAnchors: { e1: { clientId: "c1" }, e2: { clientId: "c2" } } });
    expect(createShift.mock.calls[0][0]).toMatchObject({ id: "id-e1", assignmentAcknowledgments: [acks[0]] });
    expect(createShift.mock.calls[1][0]).toMatchObject({ id: "id-e2", assignmentAcknowledgments: [acks[1]] });
    createShift.mockClear();
    // An acknowledgment whose anchor client no longer matches is not sent (POST /shifts refuses unknown keys).
    await createSupportShifts({ agencyId: "a1", sessionId: "o1", employeeIds: ["e1"], template, clientId: "c9", shiftIds: { e1: "id-e1" }, assignmentAcknowledgments: acks });
    expect(createShift.mock.calls[0][0].assignmentAcknowledgments).toEqual([]);
    createShift.mockClear();
    await createOutingShifts({ agencyId: "a1", sessionId: "o1", employeeId: "e1", template, clientIds: ["c1"], shiftIds: { c1: "id-e1" }, assignmentAcknowledgments: acks });
    expect(createShift.mock.calls[0][0]).toMatchObject({ id: "id-e1", clientId: "c1", assignmentAcknowledgments: [acks[0]] });
  });

  it("returns the server's assignment decision when POST /shifts refuses the shift", async () => {
    const decision = { state: "ready", decision: "WARNING", policyRevision: 2, evaluatedAt: "2026-12-14T10:00:00.000Z", contextKey: "k", fingerprint: "b".repeat(64),
      findings: [{ ruleId: "r", ruleVersion: 1, severity: "warning", code: "c", message: "Changed" }], hasRestrictedFindings: false, canAcknowledge: true };
    createShift.mockRejectedValueOnce({ response: { status: 409, data: { code: "ASSIGNMENT_DECISION_CHANGED", assignmentDecisions: { k: decision } } } });
    const [row] = await createSupportShifts({ agencyId: "a1", sessionId: "o1", employeeIds: ["e1"], template, clientId: "c1", ciRole: "lead" });
    expect(row).toMatchObject({ ok: false, assignmentDecisions: { k: decision }, assignmentErrorCode: "ASSIGNMENT_DECISION_CHANGED" });
    expect(row.assignmentUnavailable).toBeUndefined();
  });

  it("flags assignmentUnavailable when POST /shifts returns an assignment error without assignmentDecisions", async () => {
    createShift.mockRejectedValueOnce({ response: { status: 503, data: { code: "ASSIGNMENT_REQUIREMENTS_UNAVAILABLE", error: "Checks unavailable" } } });
    const [supportRow] = await createSupportShifts({ agencyId: "a1", sessionId: "o1", employeeIds: ["e1"], template, clientId: "c1", ciRole: "lead" });
    expect(supportRow).toMatchObject({ ok: false, error: "Checks unavailable", assignmentErrorCode: "ASSIGNMENT_REQUIREMENTS_UNAVAILABLE", assignmentUnavailable: true });
    expect(supportRow.assignmentDecisions).toBeUndefined();

    createShift.mockRejectedValueOnce({ response: { status: 503, data: { code: "ASSIGNMENT_REQUIREMENTS_UNAVAILABLE", error: "Empty envelope", assignmentDecisions: {} } } });
    const [legacyRow] = await createOutingShifts({ agencyId: "a1", sessionId: "o1", employeeId: "e1", template, clientIds: ["c1"] });
    expect(legacyRow).toMatchObject({ ok: false, error: "Empty envelope", assignmentErrorCode: "ASSIGNMENT_REQUIREMENTS_UNAVAILABLE", assignmentUnavailable: true });
    expect(legacyRow.assignmentDecisions).toBeUndefined();

    createShift.mockRejectedValueOnce(new Error("Generic error"));
    const [plainRow] = await createSupportShifts({ agencyId: "a1", sessionId: "o1", employeeIds: ["e1"], template, clientId: "c1" });
    expect(plainRow.assignmentErrorCode).toBeUndefined();
    expect(plainRow.assignmentUnavailable).toBeUndefined();
  });

  it("legacy: still one shift per client for the lead", async () => {
    await createOutingShifts({ agencyId: "a1", sessionId: "o1", employeeId: "e1", template, clientIds: ["c1", "c2"] });
    expect(createShift.mock.calls.map((c) => [c[0].clientId, c[0].ciRole])).toEqual([["c1", undefined], ["c2", undefined]]);
  });
});

describe("outing billing lines", () => {
  it("are kept off schedules, timelines and staff dashboards; staff shifts stay", () => {
    const shifts = [{ id: "lead", ciRole: "lead" as const }, { id: "ci_o1_c1", ciBillingLine: true }, { id: "plain" }];
    expect(shifts.filter(isScheduledShift).map((s) => s.id)).toEqual(["lead", "plain"]);
  });
});

describe("outing shift program", () => {
  it("per-staff shifts use a program note type, else ciProgram, and read the outing only without either", async () => {
    const getSession = vi.spyOn(ciApi, "getSession").mockResolvedValue({ id: "o1", program: "day" } as CiSession);
    const perStaff = { clientIds: ["c1", "c2"] };
    expect(await outingShiftProgram({ ...perStaff, ciSessionId: "o2", notesType: "prevocational-training" })).toBe("prevoc");
    expect(await outingShiftProgram({ ...perStaff, ciSessionId: "o3", notesType: null, ciProgram: "prevoc" })).toBe("prevoc");
    expect(getSession).not.toHaveBeenCalled();
    expect(await outingShiftProgram({ ...perStaff, ciSessionId: "o1", notesType: null })).toBe("day");
    expect(getSession).toHaveBeenCalledTimes(1);
    expect(getSession.mock.calls[0][0]).toBe("o1");
    getSession.mockRestore();
  });

  it("legacy shifts keep their old routing without a request; plain shifts have no program", async () => {
    const getSession = vi.spyOn(ciApi, "getSession");
    expect(knownOutingProgram({ ciSessionId: "o1", notesType: "day-habilitation" })).toBe("day");
    expect(knownOutingProgram({ ciSessionId: "o1", notesType: "prevocational-training" })).toBe("ci");
    expect(knownOutingProgram({ ciSessionId: "o1", notesType: null })).toBe("ci");
    expect(await outingShiftProgram({ ciSessionId: "o1", notesType: null })).toBe("ci");
    expect(await outingShiftProgram({ ciSessionId: null, notesType: null })).toBeNull();
    expect(getSession).not.toHaveBeenCalled();
    getSession.mockRestore();
  });

  it("current-card routing: a per-staff support shift opens its outing's program, a legacy support shift keeps day/CI", async () => {
    const getSession = vi.spyOn(ciApi, "getSession").mockResolvedValue({ id: "o9", program: "se" } as CiSession);
    const legacySupport = { ciSessionId: "o8", ciRole: "support", notesType: "day-habilitation" };
    expect(await outingShiftProgram(legacySupport)).toBe("day");
    expect(await outingShiftProgram({ ...legacySupport, notesType: "community-inclusion" })).toBe("ci");
    expect(getSession).not.toHaveBeenCalled();
    expect(await outingShiftProgram({ ciSessionId: "o9", clientIds: ["c1", "c2"], notesType: null })).toBe("se");
    expect(getSession).toHaveBeenCalledTimes(1);
    getSession.mockRestore();
  });
});

describe("shift clock text", () => {
  it("writes outing staff shifts in the same 12-hour clock text as every other shift", async () => {
    await createSupportShifts({ agencyId: "a1", sessionId: "o1", employeeIds: ["e1"], template: { ...template, startTime: "04:30", endTime: "14:00" }, clientId: "c1" });
    expect(createShift.mock.calls[0][0]).toMatchObject({ startTime: "04:30:AM", endTime: "02:00:PM" });
    expect(shiftClockText("00:05")).toBe("12:05:AM");
    expect(shiftClockText("06:59:AM")).toBe("06:59:AM");
  });

  it("reads both stored formats", () => {
    expect(formatClock("04:30")).toBe("4:30 AM");
    expect(formatClock("06:59:AM")).toBe("6:59 AM");
    expect(formatClock("12:00:PM")).toBe("12:00 PM");
    expect(formatClock("oops")).toBe("oops");
  });
});
