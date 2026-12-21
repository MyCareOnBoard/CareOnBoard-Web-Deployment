import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import AddNewUserModal from "./AddNewUserModal";

vi.mock("@/utils/auth", () => ({
  useAuth: () => ({ user: { agency: { supportedClientTypes: ["ddd"] } } }),
}));

vi.mock("@/hooks/useStaffLabels", () => ({
  useStaffLabels: () => ({ labels: { title: "DSP" } }),
}));

describe("AddNewUserModal payroll prerequisites", () => {
  it("requires an account choice and reuses staff fields for applicant review", async () => {
    const user = userEvent.setup();
    const onCreateEmployee = vi.fn().mockResolvedValue(undefined);
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<AddNewUserModal open onClose={vi.fn()} reviewApplicant={{ name: "Pat Applicant", email: "pat@example.com" }} onCreateEmployee={onCreateEmployee} onSave={onSave} />);

    expect(screen.getByRole("button", { name: "Select account type" })).toBeDisabled();
    expect(screen.queryByText("Employment Type")).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Agency administrator (configurable access)" }));
    expect(screen.getByText("Employment Type")).toBeInTheDocument();
    expect(screen.getByText("Access List")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create agency staff account" })).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: "DSP" }));
    const createEmployee = screen.getByRole("button", { name: "Create DSP account" });
    expect(createEmployee).toBeEnabled();
    await user.click(createEmployee);
    await waitFor(() => expect(onCreateEmployee).toHaveBeenCalledOnce());
    expect(onSave).not.toHaveBeenCalled();
  });

  it.each([
    { applicantType: "hha", radioLabel: "Caregiver", submitLabel: "Create Caregiver account" },
    { applicantType: "support_coordinator", radioLabel: "Support Coordinator", submitLabel: "Create Support Coordinator account" },
  ])("uses the $radioLabel role label for $applicantType applicants", async ({ applicantType, radioLabel, submitLabel }) => {
    const user = userEvent.setup();
    const onCreateEmployee = vi.fn().mockResolvedValue(undefined);
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <AddNewUserModal
        open
        onClose={vi.fn()}
        reviewApplicant={{ name: "Pat Applicant", email: "pat@example.com", applicantType }}
        onCreateEmployee={onCreateEmployee}
        onSave={onSave}
      />,
    );

    const roleRadio = screen.getByRole("radio", { name: radioLabel });
    expect(roleRadio).toHaveAttribute("value", "employee");
    await user.click(roleRadio);
    const submit = screen.getByRole("button", { name: submitLabel });
    expect(submit).toBeEnabled();
    await user.click(submit);
    await waitFor(() => expect(onCreateEmployee).toHaveBeenCalledOnce());
    expect(onSave).not.toHaveBeenCalled();
  });

  it("requires accessible employment dates and sends only current compensation terms", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(
      <AddNewUserModal
        open
        mode="create"
        onClose={onClose}
        onSave={onSave}
        initialData={{
          name: "Pat Payroll",
          email: "pat@example.com",
          password: "StrongPass1!",
          accessList: ["Payroll Approval"],
          agencyModes: ["ddd"],
          role: "Administrator",
          employmentType: "full_time",
          billingType: "hourly",
          billingRate: 25,
        }}
      />,
    );

    const start = screen.getByLabelText("Employment start date");
    const end = screen.getByLabelText("Employment end date (optional)");
    const compensationEffective = screen.getByLabelText("Compensation effective date");
    const save = screen.getByRole("button", { name: "Add staff member" });
    expect(save).toBeDisabled();

    const selectAugustDate = async (trigger: HTMLElement, day: number) => {
      await user.click(trigger);
      await user.selectOptions(screen.getByRole("combobox", { name: "Choose the Year" }), "2026");
      await user.selectOptions(screen.getByRole("combobox", { name: "Choose the Month" }), "7");
      await user.click(screen.getByRole("button", { name: new RegExp(`August ${day}\\w*, 2026`) }));
    };
    await selectAugustDate(start, 20);
    await selectAugustDate(end, 19);
    await selectAugustDate(compensationEffective, 20);
    expect(save).toBeDisabled();
    const rangeError = screen.getByRole("alert");
    expect(rangeError).toHaveTextContent("Employment end date cannot be before the start date.");
    expect(end).toHaveAttribute("aria-invalid", "true");
    expect(end).toHaveAccessibleDescription("Employment end date cannot be before the start date.");

    await selectAugustDate(end, 21);
    expect(save).toBeEnabled();
    await user.click(save);

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const payload = onSave.mock.calls[0][0];
    expect(payload).toMatchObject({
      employmentStartDate: "2026-08-20",
      employmentEndDate: "2026-08-21",
      compensationEffectiveDate: "2026-08-20",
      employmentType: "full_time",
      billingType: "hourly",
      billingRate: 25,
      accessList: ["Payroll Approval", "Payroll View"],
    });
    expect(payload).not.toHaveProperty("compensationHistory");
    expect(onClose).toHaveBeenCalledOnce();
  }, 30000);

  it("sends null when an existing optional employment end date is cleared", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <AddNewUserModal
        open
        mode="edit"
        onClose={vi.fn()}
        onSave={onSave}
        initialData={{
          name: "Pat Payroll",
          email: "pat@example.com",
          password: "",
          accessList: ["Payroll View"],
          agencyModes: ["ddd"],
          role: "Administrator",
          employmentType: "full_time",
          employmentStartDate: "2026-08-20",
          employmentEndDate: "2026-12-31",
          billingType: "hourly",
          billingRate: 25,
          compensationEffectiveDate: "2026-08-20",
        }}
      />,
    );

    const end = screen.getByLabelText("Employment end date (optional)");
    expect(end).toHaveTextContent("Dec 31, 2026");
    await user.click(end);
    await user.click(screen.getByRole("button", { name: "Clear date" }));
    expect(end).toHaveTextContent("Select date");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(onSave.mock.calls[0][0]).toMatchObject({ employmentEndDate: null });
  }, 15000);

  it("does not emit existing edit-mode pay terms without an effective date", () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <AddNewUserModal
        open
        mode="edit"
        onClose={vi.fn()}
        onSave={onSave}
        initialData={{
          name: "Legacy Payroll",
          email: "legacy@example.com",
          password: "",
          accessList: [],
          agencyModes: ["ddd"],
          billingType: "hourly",
          billingRate: 25,
        }}
      />,
    );

    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(screen.getByLabelText("Compensation effective date")).toHaveAccessibleDescription(
      "Enter the effective date for these compensation terms.",
    );
    expect(onSave).not.toHaveBeenCalled();
  });
});
