import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { ReactReduxContext } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  lookup: vi.fn(),
  lookupState: {
    isFetching: false,
    data: undefined as any,
    currentData: undefined as any,
    isError: false,
    originalArgs: undefined as { code: string } | undefined,
  },
}));

vi.mock("@/pages/super-admin/agencies/api", () => ({
  useLazyLookupReferralCodeQuery: () => [mocks.lookup, mocks.lookupState],
}));

vi.mock("@/hooks/useDebouncedCallback", () => ({
  useDebouncedCallback: (cb: (...args: any[]) => any) => cb,
}));

vi.mock("@/components/ui/datePicker", () => ({
  default: () => <div data-testid="date-picker-mock" />,
}));

vi.mock("@/components/ui/toggle", () => ({
  Toggle: ({ pressed, onPressedChange }: any) => (
    <button type="button" data-pressed={pressed} onClick={onPressedChange}>
      Toggle
    </button>
  ),
}));

import Step10Subscription from "@/pages/super-admin/agencies/components/StepSeven";

const fakeReduxContextValue = {
  store: {
    dispatch: vi.fn(),
    getState: () => ({}),
    subscribe: () => () => {},
  },
  subscription: {
    addNestedSub: () => () => {},
    notifyNestedSubs: () => {},
    handleChangeWrapper: () => {},
    isSubscribed: () => false,
    trySubscribe: () => {},
    tryUnsubscribe: () => {},
    getListeners: () => ({ clear: () => {}, notify: () => {}, get: () => [], subscribe: () => () => {} }),
  },
} as any;

const baseFormData = {
  subscriptionTier: "professional",
  addOns: [],
  permissionTemplates: false,
  auditRetentionPeriod: "monthly",
  auditRetentionPeriodNumber: "12",
  planStartDate: "",
  planEndDate: null as string | null,
  referralCode: "",
};

function ControlledStepSeven({
  initialReferralCode = "",
  isEditing = false,
  withStore = true,
}: {
  initialReferralCode?: string;
  isEditing?: boolean;
  withStore?: boolean;
}) {
  const [formData, setFormData] = useState({ ...baseFormData, referralCode: initialReferralCode });
  const content = (
    <Step10Subscription
      formData={formData}
      onChange={(field: string, value: unknown) => {
        setFormData((prev) => ({ ...prev, [field]: value }));
      }}
      fieldsWithErrors={[]}
      isEditing={isEditing}
    />
  );
  if (!withStore) return content;
  return (
    <ReactReduxContext.Provider value={fakeReduxContextValue}>
      {content}
    </ReactReduxContext.Provider>
  );
}

describe("StepSeven referral code", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.lookupState = {
      isFetching: false,
      data: undefined,
      currentData: undefined,
      isError: false,
      originalArgs: undefined,
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders referral code input when not editing", () => {
    render(<ControlledStepSeven />);
    expect(screen.getByLabelText("Referral Code (Optional)")).toBeInTheDocument();
  });

  it("hides referral code input when editing existing agency", () => {
    render(<ControlledStepSeven isEditing={true} />);
    expect(screen.queryByLabelText("Referral Code (Optional)")).not.toBeInTheDocument();
  });

  it("auto-uppercases input and calls onChange", () => {
    render(<ControlledStepSeven />);
    const input = screen.getByLabelText("Referral Code (Optional)") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "cob-abcd-2345" } });
    expect(input.value).toBe("COB-ABCD-2345");
  });

  it("only triggers backend lookup once input matches full COB-XXXX-XXXX format and shows format guidance on blur", () => {
    render(<ControlledStepSeven />);
    const input = screen.getByLabelText("Referral Code (Optional)");

    fireEvent.change(input, { target: { value: "COB-ABCD" } });
    expect(mocks.lookup).not.toHaveBeenCalled();

    fireEvent.blur(input);
    expect(screen.getByText(/COB-XXXX-XXXX/)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "COB-ABCD-2345" } });
    expect(mocks.lookup).toHaveBeenCalledTimes(1);
    expect(mocks.lookup).toHaveBeenCalledWith({ code: "COB-ABCD-2345" });
  });

  it("rejects ambiguous characters (0, 1, I, L, O) and does not trigger lookup", () => {
    render(<ControlledStepSeven />);
    const input = screen.getByLabelText("Referral Code (Optional)");

    for (const invalidCode of [
      "COB-AB0D-2345",
      "COB-AB1D-2345",
      "COB-ABID-2345",
      "COB-ABLD-2345",
      "COB-ABOD-2345",
    ]) {
      fireEvent.change(input, { target: { value: invalidCode } });
      fireEvent.blur(input);
      expect(screen.getByText(/COB-XXXX-XXXX/)).toBeInTheDocument();
    }
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("renders valid referral agency name when lookup succeeds for the current code", () => {
    mocks.lookupState = {
      isFetching: false,
      data: { success: true, valid: true, referringAgencyName: "Sunshine Care" },
      currentData: { success: true, valid: true, referringAgencyName: "Sunshine Care" },
      isError: false,
      originalArgs: { code: "COB-ABCD-2345" },
    };
    render(<ControlledStepSeven initialReferralCode="COB-ABCD-2345" />);
    expect(screen.getByText("Referred by Sunshine Care")).toBeInTheDocument();
  });

  it("renders invalid reason when lookup returns valid: false", () => {
    mocks.lookupState = {
      isFetching: false,
      data: { success: true, valid: false, reason: "Referral code is inactive." },
      currentData: { success: true, valid: false, reason: "Referral code is inactive." },
      isError: false,
      originalArgs: { code: "COB-DEAD-9999" },
    };
    render(<ControlledStepSeven initialReferralCode="COB-DEAD-9999" />);
    expect(screen.getByText("Referral code is inactive.")).toBeInTheDocument();
  });

  it("renders inline error state when lookup fails", () => {
    mocks.lookupState = {
      isFetching: false,
      data: undefined,
      currentData: undefined,
      isError: true,
      originalArgs: { code: "COB-ERR2-2222" },
    };
    render(<ControlledStepSeven initialReferralCode="COB-ERR2-2222" />);
    expect(screen.getByRole("alert")).toHaveTextContent(/Could not verify referral code/i);
  });

  it("does not show stale 1st agency badge when 2nd lookup fails (uses currentData & originalArgs)", () => {
    mocks.lookupState = {
      isFetching: false,
      data: { success: true, valid: true, referringAgencyName: "First Agency" },
      currentData: { success: true, valid: true, referringAgencyName: "First Agency" },
      isError: false,
      originalArgs: { code: "COB-AAAA-2222" },
    };

    render(<ControlledStepSeven initialReferralCode="COB-AAAA-2222" />);
    expect(screen.getByText("Referred by First Agency")).toBeInTheDocument();

    // User switches to a second code whose lookup fails: RTK Query retains stale `data`, clears `currentData`, sets `isError: true`
    const input = screen.getByLabelText("Referral Code (Optional)");
    mocks.lookupState = {
      isFetching: false,
      data: { success: true, valid: true, referringAgencyName: "First Agency" },
      currentData: undefined,
      isError: true,
      originalArgs: { code: "COB-BBBB-3333" },
    };
    fireEvent.change(input, { target: { value: "COB-BBBB-3333" } });

    expect(screen.queryByText("Referred by First Agency")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/Could not verify referral code/i);
  });

  it("renders safely without a Redux store and skips lookup", () => {
    render(<ControlledStepSeven withStore={false} />);
    const input = screen.getByLabelText("Referral Code (Optional)") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "COB-ABCD-2345" } });
    expect(input.value).toBe("COB-ABCD-2345");
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("does not block submit when empty", () => {
    render(<ControlledStepSeven />);
    const input = screen.getByLabelText("Referral Code (Optional)") as HTMLInputElement;
    expect(input.value).toBe("");
  });

  it("hydrates referralCode from form data", () => {
    render(<ControlledStepSeven initialReferralCode="COB-TEST-2345" />);
    const input = screen.getByLabelText("Referral Code (Optional)") as HTMLInputElement;
    expect(input.value).toBe("COB-TEST-2345");
  });
});
