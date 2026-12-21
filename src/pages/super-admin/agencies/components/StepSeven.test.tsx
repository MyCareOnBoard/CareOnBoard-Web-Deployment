import React, { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Step10Subscription from "./StepSeven";

const baseFormData = {
  subscriptionTier: "professional",
  addOns: [],
  permissionTemplates: false,
  auditRetentionPeriod: "monthly",
  auditRetentionPeriodNumber: "12",
  planStartDate: "",
  planEndDate: null as string | null,
};

const CROSS_TIMEZONES = [
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
  "Asia/Tokyo",
] as const;

function getYearOptions(): number[] {
  const yearSelect = screen.getByRole("combobox", { name: "Choose the Year" }) as HTMLSelectElement;
  return Array.from(yearSelect.options).map((option) => Number(option.value));
}

function formatCalendarDateInTimeZone(isoString: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(isoString));
}

describe("Step10Subscription (StepSeven)", () => {
  beforeEach(() => {
    vi.setSystemTime(new Date("2026-09-01T12:00:00Z"));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("extends Plan End Date calendar year dropdown beyond Plan start date max year and allows selecting a future year", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <Step10Subscription
        formData={baseFormData}
        onChange={onChange}
        fieldsWithErrors={[]}
      />
    );

    const startTrigger = screen.getByRole("button", { name: "Plan start date" });
    await user.click(startTrigger);
    const startYears = getYearOptions();
    const startMaxYear = Math.max(...startYears);
    expect(startMaxYear).toBe(2031);
    await user.keyboard("{Escape}");

    const endTrigger = screen.getByRole("button", { name: "Plan End Date" });
    await user.click(endTrigger);
    const endYears = getYearOptions();
    const endMaxYear = Math.max(...endYears);
    expect(endMaxYear).toBe(2036);
    expect(endMaxYear).toBeGreaterThan(startMaxYear);

    await user.selectOptions(screen.getByRole("combobox", { name: "Choose the Year" }), "2036");
    await user.selectOptions(screen.getByRole("combobox", { name: "Choose the Month" }), "4");
    await user.click(screen.getByRole("button", { name: /May 15\w*, 2036/ }));

    expect(onChange).toHaveBeenCalledWith("planEndDate", "2036-05-15T12:00:00.000Z");
  }, 20_000);

  it("extends Plan End Date year dropdown beyond a future Plan start date", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    const { rerender } = render(
      <Step10Subscription
        formData={{
          ...baseFormData,
          subscriptionTier: "enterprise",
          planStartDate: "2030-06-15",
        }}
        onChange={onChange}
        fieldsWithErrors={[]}
      />
    );

    await user.click(screen.getByRole("button", { name: "Plan End Date" }));
    expect(Math.max(...getYearOptions())).toBe(2040);
    await user.keyboard("{Escape}");

    rerender(
      <Step10Subscription
        formData={{
          ...baseFormData,
          subscriptionTier: "enterprise",
          planStartDate: new Date(2031, 5, 15),
        }}
        onChange={onChange}
        fieldsWithErrors={[]}
      />
    );

    await user.click(screen.getByRole("button", { name: "Plan End Date" }));
    const endYears = getYearOptions();
    expect(Math.max(...endYears)).toBe(2041);

    await user.selectOptions(screen.getByRole("combobox", { name: "Choose the Year" }), "2041");
    await user.selectOptions(screen.getByRole("combobox", { name: "Choose the Month" }), "7");
    await user.click(screen.getByRole("button", { name: /August 20\w*, 2041/ }));

    expect(onChange).toHaveBeenCalledWith("planEndDate", "2041-08-20T12:00:00.000Z");
  }, 20_000);

  it("emits UTC-noon ISO strings without calling toISOString and preserves the exact calendar date across timezones", async () => {
    const user = userEvent.setup();
    const recordedChanges: Array<[string, unknown]> = [];

    function ControlledStepSeven({
      initialStartDate = "",
      initialEndDate = null,
    }: {
      initialStartDate?: unknown;
      initialEndDate?: unknown;
    }) {
      const [formData, setFormData] = useState({
        ...baseFormData,
        planStartDate: initialStartDate,
        planEndDate: initialEndDate,
      });
      return (
        <Step10Subscription
          formData={formData}
          onChange={(field: string, value: unknown) => {
            recordedChanges.push([field, value]);
            setFormData((prev) => ({ ...prev, [field]: value }));
          }}
          fieldsWithErrors={[]}
        />
      );
    }

    render(<ControlledStepSeven />);

    // Force local midnight's toISOString() across into the previous UTC day in every timezone (UTC-12..UTC+14).
    const originalToISOString = Date.prototype.toISOString;
    const toISOStringSpy = vi
      .spyOn(Date.prototype, "toISOString")
      .mockImplementation(function (this: Date) {
        const shiftMs = (Math.max(0, this.getTimezoneOffset()) + 60) * 60 * 1000;
        return originalToISOString.call(new Date(this.getTime() - shiftMs));
      });

    try {
      await user.click(screen.getByRole("button", { name: "Plan start date" }));
      await user.selectOptions(screen.getByRole("combobox", { name: "Choose the Year" }), "2027");
      await user.selectOptions(screen.getByRole("combobox", { name: "Choose the Month" }), "2");
      await user.click(screen.getByRole("button", { name: /March 10\w*, 2027/ }));

      await user.click(screen.getByRole("button", { name: "Plan End Date" }));
      await user.selectOptions(screen.getByRole("combobox", { name: "Choose the Year" }), "2036");
      await user.selectOptions(screen.getByRole("combobox", { name: "Choose the Month" }), "4");
      await user.click(screen.getByRole("button", { name: /May 15\w*, 2036/ }));

      expect(toISOStringSpy).not.toHaveBeenCalled();
    } finally {
      toISOStringSpy.mockRestore();
    }

    expect(recordedChanges).toEqual([
      ["planStartDate", "2027-03-10T12:00:00.000Z"],
      ["planEndDate", "2036-05-15T12:00:00.000Z"],
    ]);

    for (const timeZone of CROSS_TIMEZONES) {
      expect(formatCalendarDateInTimeZone("2027-03-10T12:00:00.000Z", timeZone)).toBe("2027-03-10");
      expect(formatCalendarDateInTimeZone("2036-05-15T12:00:00.000Z", timeZone)).toBe("2036-05-15");
    }

    const startInput = within(screen.getByRole("button", { name: "Plan start date" })).getByRole("textbox");
    const endInput = within(screen.getByRole("button", { name: "Plan End Date" })).getByRole("textbox");
    expect(startInput).toHaveValue("March 10, 2027");
    expect(endInput).toHaveValue("May 15, 2036");

    await user.click(screen.getByRole("button", { name: "Plan End Date" }));
    expect(screen.getByRole("combobox", { name: "Choose the Year" })).toHaveValue("2036");
    expect(screen.getByRole("combobox", { name: "Choose the Month" })).toHaveValue("4");
    await user.keyboard("{Escape}");
  }, 20_000);

  it("hydrates legacy YYYY-MM-DD, UTC-midnight ISO, UTC-noon ISO, and Firestore timestamp values cleanly", () => {
    const { rerender } = render(
      <Step10Subscription
        formData={{
          ...baseFormData,
          planStartDate: "2028-01-01",
          planEndDate: "2036-05-01T00:00:00.000Z",
        }}
        onChange={vi.fn()}
        fieldsWithErrors={[]}
      />
    );

    expect(
      within(screen.getByRole("button", { name: "Plan start date" })).getByRole("textbox")
    ).toHaveValue("January 1, 2028");
    expect(
      within(screen.getByRole("button", { name: "Plan End Date" })).getByRole("textbox")
    ).toHaveValue("May 1, 2036");

    rerender(
      <Step10Subscription
        formData={{
          ...baseFormData,
          planStartDate: "2030-06-01T00:00:00Z",
          planEndDate: "2038-12-31T12:00:00.000Z",
        }}
        onChange={vi.fn()}
        fieldsWithErrors={[]}
      />
    );

    expect(
      within(screen.getByRole("button", { name: "Plan start date" })).getByRole("textbox")
    ).toHaveValue("June 1, 2030");
    expect(
      within(screen.getByRole("button", { name: "Plan End Date" })).getByRole("textbox")
    ).toHaveValue("December 31, 2038");

    rerender(
      <Step10Subscription
        formData={{
          ...baseFormData,
          planStartDate: { _seconds: Math.floor(Date.UTC(2035, 6, 4, 0, 0, 0) / 1000) },
          planEndDate: { toDate: () => new Date("2037-11-20T00:00:00.000Z") },
        }}
        onChange={vi.fn()}
        fieldsWithErrors={[]}
      />
    );

    expect(
      within(screen.getByRole("button", { name: "Plan start date" })).getByRole("textbox")
    ).toHaveValue("July 4, 2035");
    expect(
      within(screen.getByRole("button", { name: "Plan End Date" })).getByRole("textbox")
    ).toHaveValue("November 20, 2037");
  });

  it("clears stale planEndDate when switching subscription tier to basic", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    const { rerender } = render(
      <Step10Subscription
        formData={{
          ...baseFormData,
          subscriptionTier: "professional",
          planStartDate: "2027-03-10T12:00:00.000Z",
          planEndDate: "2036-05-15T12:00:00.000Z",
        }}
        onChange={onChange}
        fieldsWithErrors={[]}
      />
    );

    await user.click(screen.getByRole("button", { name: "Enterprise (Unlimited)" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("subscriptionTier", "enterprise");

    onChange.mockClear();
    await user.click(screen.getByRole("button", { name: "Basic (50DSPs)" }));
    expect(onChange.mock.calls).toEqual([
      ["subscriptionTier", "basic"],
      ["planEndDate", null],
    ]);

    onChange.mockClear();
    rerender(
      <Step10Subscription
        formData={{
          ...baseFormData,
          subscriptionTier: "professional",
          planStartDate: "2027-03-10T12:00:00.000Z",
          planEndDate: null,
        }}
        onChange={onChange}
        fieldsWithErrors={[]}
      />
    );

    await user.click(screen.getByRole("button", { name: "Basic (50DSPs)" }));
    expect(onChange.mock.calls).toEqual([["subscriptionTier", "basic"]]);
  });

  it("enforces planEndDate >= planStartDate via startMonth, disabled days, and clearing stale end dates when start moves past end", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    const { unmount } = render(
      <Step10Subscription
        formData={{
          ...baseFormData,
          planStartDate: "2030-06-15T12:00:00.000Z",
          planEndDate: null,
        }}
        onChange={onChange}
        fieldsWithErrors={[]}
      />
    );

    await user.click(screen.getByRole("button", { name: "Plan End Date" }));
    const endYears = getYearOptions();
    expect(Math.min(...endYears)).toBe(2030);
    expect(Math.max(...endYears)).toBe(2040);
    expect(screen.getByRole("combobox", { name: "Choose the Year" })).toHaveValue("2030");
    expect(screen.getByRole("combobox", { name: "Choose the Month" })).toHaveValue("5");

    const dayBeforeStart = screen.getByRole("button", { name: /June 14\w*, 2030/ });
    const sameDayAsStart = screen.getByRole("button", { name: /June 15\w*, 2030/ });
    expect(dayBeforeStart).toBeDisabled();
    expect(sameDayAsStart).toBeEnabled();

    await user.click(dayBeforeStart);
    expect(onChange).not.toHaveBeenCalled();

    await user.click(sameDayAsStart);
    expect(onChange).toHaveBeenCalledWith("planEndDate", "2030-06-15T12:00:00.000Z");

    unmount();

    // Legacy record with planEndDate before planStartDate keeps the legacy end date visible in the picker range.
    const legacy = render(
      <Step10Subscription
        formData={{
          ...baseFormData,
          planStartDate: "2030-06-15T12:00:00.000Z",
          planEndDate: "2029-03-10T12:00:00.000Z",
        }}
        onChange={vi.fn()}
        fieldsWithErrors={[]}
      />
    );

    await user.click(screen.getByRole("button", { name: "Plan End Date" }));
    expect(Math.min(...getYearOptions())).toBe(2029);
    expect(screen.getByRole("combobox", { name: "Choose the Year" })).toHaveValue("2029");
    expect(screen.getByRole("combobox", { name: "Choose the Month" })).toHaveValue("2");
    await user.keyboard("{Escape}");
    legacy.unmount();

    // Moving Plan start date past an existing Plan End Date clears planEndDate to null.
    const recordedChanges: Array<[string, unknown]> = [];
    function ControlledRange() {
      const [formData, setFormData] = useState({
        ...baseFormData,
        planStartDate: "2027-03-10T12:00:00.000Z",
        planEndDate: "2027-03-15T12:00:00.000Z" as string | null,
      });
      return (
        <Step10Subscription
          formData={formData}
          onChange={(field: string, value: unknown) => {
            recordedChanges.push([field, value]);
            setFormData((prev) => ({ ...prev, [field]: value }));
          }}
          fieldsWithErrors={[]}
        />
      );
    }

    render(<ControlledRange />);

    // Moving start date to match end date preserves planEndDate.
    await user.click(screen.getByRole("button", { name: "Plan start date" }));
    await user.click(screen.getByRole("button", { name: /March 15\w*, 2027/ }));
    expect(recordedChanges).toEqual([["planStartDate", "2027-03-15T12:00:00.000Z"]]);
    expect(
      within(screen.getByRole("button", { name: "Plan End Date" })).getByRole("textbox")
    ).toHaveValue("March 15, 2027");

    // Moving start date strictly after end date clears planEndDate to null.
    recordedChanges.length = 0;
    await user.click(screen.getByRole("button", { name: "Plan start date" }));
    await user.click(screen.getByRole("button", { name: /March 20\w*, 2027/ }));
    expect(recordedChanges).toEqual([
      ["planStartDate", "2027-03-20T12:00:00.000Z"],
      ["planEndDate", null],
    ]);
    expect(
      within(screen.getByRole("button", { name: "Plan End Date" })).getByRole("textbox")
    ).toHaveValue("");
  }, 25_000);

  it("handles invalid date strings gracefully without crashing", () => {
    render(
      <Step10Subscription
        formData={{
          ...baseFormData,
          planStartDate: "2026-02-31",
          planEndDate: "2036-02-30T00:00:00.000Z",
        }}
        onChange={vi.fn()}
        fieldsWithErrors={[]}
      />
    );

    expect(
      within(screen.getByRole("button", { name: "Plan start date" })).getByRole("textbox")
    ).toHaveValue("");
    expect(
      within(screen.getByRole("button", { name: "Plan End Date" })).getByRole("textbox")
    ).toHaveValue("");
  });
});
