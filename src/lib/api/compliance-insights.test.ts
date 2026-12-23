import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axiosClient from "@/lib/axios";
import {
  clearComplianceIssueInsightCache,
  getCachedComplianceIssueInsight,
  getComplianceIssueInsight,
  scrubActionErrorText,
} from "./compliance-insights";

vi.mock("@/lib/axios", () => ({
  default: { post: vi.fn() },
}));

describe("compliance-insights client cache & abort isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearComplianceIssueInsightCache();
  });

  afterEach(() => {
    vi.useRealTimers();
    clearComplianceIssueInsightCache();
  });

  it("isolates shared inFlight aborts across callers and only aborts Axios when all callers abort", async () => {
    let resolvePost!: (value: unknown) => void;
    let capturedSignal: AbortSignal | undefined;

    vi.mocked(axiosClient.post).mockImplementation((_url, _body, config) => {
      capturedSignal = config?.signal as AbortSignal | undefined;
      return new Promise((resolve) => {
        resolvePost = resolve;
      });
    });

    const controller1 = new AbortController();
    const controller2 = new AbortController();
    const req = {
      message: "CPR missing.",
      ruleId: "staff_cpr",
      context: "shift_assignment" as const,
    };

    const p1 = getComplianceIssueInsight(req, controller1.signal);
    const p2 = getComplianceIssueInsight(req, controller2.signal);
    expect(axiosClient.post).toHaveBeenCalledTimes(1);

    // Aborting caller 1 rejects caller 1 with AbortError but keeps Axios request alive for caller 2
    controller1.abort();
    await expect(p1).rejects.toMatchObject({ name: "AbortError" });
    expect(capturedSignal?.aborted).toBe(false);

    resolvePost({
      data: {
        success: true,
        data: {
          insight: "CPR certificate is missing.",
          recommendation: "Request a new CPR certificate.",
          source: "ai",
        },
      },
    });

    await expect(p2).resolves.toMatchObject({
      insight: "CPR certificate is missing.",
      source: "ai",
    });

    // Now verify that when ALL subscribers abort, the underlying Axios signal IS aborted
    clearComplianceIssueInsightCache();
    let capturedSignal2: AbortSignal | undefined;
    vi.mocked(axiosClient.post).mockImplementation((_url, _body, config) => {
      capturedSignal2 = config?.signal as AbortSignal | undefined;
      return new Promise(() => {});
    });

    const cA = new AbortController();
    const cB = new AbortController();
    const pA = getComplianceIssueInsight(req, cA.signal);
    const pB = getComplianceIssueInsight(req, cB.signal);

    cA.abort();
    await expect(pA).rejects.toMatchObject({ name: "AbortError" });
    expect(capturedSignal2?.aborted).toBe(false);

    cB.abort();
    await expect(pB).rejects.toMatchObject({ name: "AbortError" });
    expect(capturedSignal2?.aborted).toBe(true);
  });

  it("expires cached fallback responses after TTL while keeping ai responses cached", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-23T12:00:00Z"));

    vi.mocked(axiosClient.post)
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            insight: "Temporary fallback insight.",
            recommendation: "Fallback step.",
            source: "fallback",
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            insight: "Fresh AI insight.",
            recommendation: "AI step.",
            source: "ai",
          },
        },
      });

    const req = {
      message: "ISP missing.",
      ruleId: "ddd_isp_record",
      context: "client_document" as const,
    };

    const first = await getComplianceIssueInsight(req);
    expect(first.source).toBe("fallback");
    expect(getCachedComplianceIssueInsight(req)?.source).toBe("fallback");

    // Advance 31 seconds -> fallback entry should expire
    vi.advanceTimersByTime(31_000);
    expect(getCachedComplianceIssueInsight(req)).toBeUndefined();

    const second = await getComplianceIssueInsight(req);
    expect(second.source).toBe("ai");
    expect(axiosClient.post).toHaveBeenCalledTimes(2);

    // Advance 10 minutes -> AI entry remains cached
    vi.advanceTimersByTime(10 * 60_000);
    expect(getCachedComplianceIssueInsight(req)?.source).toBe("ai");
  });

  it("scrubs PII from action_error payloads before sending to backend", async () => {
    vi.mocked(axiosClient.post).mockResolvedValue({
      data: {
        success: true,
        data: {
          insight: "Overlap detected.",
          recommendation: "Adjust shift times.",
          source: "ai",
        },
      },
    });

    await getComplianceIssueInsight({
      message:
        'Client "Jane Doe" (DOB 04/12/1988, email jane@example.com, SSN 123-45-6789, PA 12345678) failed.',
      label: 'Unable to save "Jane Doe"',
      context: "action_error",
      severity: "error",
    });

    const sentPayload = vi.mocked(axiosClient.post).mock.calls[0][1] as Record<string, string>;
    expect(sentPayload.message).not.toContain("Jane Doe");
    expect(sentPayload.message).not.toContain("04/12/1988");
    expect(sentPayload.message).not.toContain("jane@example.com");
    expect(sentPayload.message).not.toContain("123-45-6789");
    expect(sentPayload.message).not.toContain("12345678");
    expect(sentPayload.label).not.toContain("Jane Doe");
    expect(scrubActionErrorText('Click "Form 485"')).toBe('Click "Form 485"');
  });
});
