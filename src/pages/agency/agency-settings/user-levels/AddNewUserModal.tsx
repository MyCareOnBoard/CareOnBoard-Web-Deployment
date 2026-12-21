import React, { useState } from "react";
import { X, ChevronDown, Check, Eye, EyeOff, CalendarIcon } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/utils/auth";
import { useStaffLabels } from "@/hooks/useStaffLabels";
import { roleLabel } from "@/lib/roleLabel";
import type { EmploymentType, StaffBillingType, StaffFormValues } from "@/lib/api/agency-staff";
import {
  STAFF_ROLE_OPTIONS,
  EMPLOYMENT_OPTIONS,
  STAFF_BILLING_TYPE_OPTIONS,
  isCustomRole,
  isBillingRateValid,
  isBillingPairComplete,
  roundRate,
  staffHrFieldsValid,
  AGENCY_ACCESS_OPTIONS,
  normalizeAgencyAccessListForUi,
  toggleAgencyAccess,
} from "./staffForm";

interface AddNewUserModalProps {
  open: boolean;
  onClose: () => void;
  reviewApplicant?: { name: string; email: string; applicantType?: string; role?: string };
  onCreateEmployee?: () => Promise<void>;
  mode?: "create" | "edit";
  initialData?: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    accessList: string[];
    agencyModes?: ("ddd" | "hha" | "sc")[];
    role?: string;
    employmentType?: EmploymentType;
    employmentStartDate?: string;
    employmentEndDate?: string | null;
    billingType?: StaffBillingType;
    billingRate?: number;
    compensationEffectiveDate?: string;
  };
  onSave?: (data: StaffFormValues) => Promise<void>;
}

const CREATE_DEFAULTS = ["Mileage"];

function StaffDateField({ value, onChange, ...props }: Omit<React.ComponentProps<typeof Button>, "value" | "onChange"> & {
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? parseISO(value) : undefined;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button {...props} type="button" variant="outline" className={`justify-start ${props.className ?? ""}`}>
          <CalendarIcon aria-hidden="true" className="mr-2 h-4 w-4 shrink-0" />
          {selected ? format(selected, "MMM d, yyyy") : "Select date"}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto bg-white p-0">
        <Calendar mode="single" captionLayout="dropdown" selected={selected} defaultMonth={selected}
          startMonth={new Date(1924, 0)} endMonth={new Date(new Date().getFullYear() + 20, 11)}
          onSelect={(date) => { onChange(date ? format(date, "yyyy-MM-dd") : ""); setOpen(false); }}
          autoFocus
        />
        <Button type="button" variant="ghost" className="w-full" disabled={!value}
          onClick={() => { onChange(""); setOpen(false); }}>Clear date</Button>
      </PopoverContent>
    </Popover>
  );
}

// Program modes, mirroring the agency's supportedClientTypes (StepTwo pattern).
const MODE_OPTIONS: { value: "ddd" | "hha" | "sc"; label: string }[] = [
  { value: "ddd", label: "DDD" },
  { value: "hha", label: "HHA" },
  { value: "sc", label: "Support Coordination" },
];

export default function AddNewUserModal({
  open,
  onClose,
  reviewApplicant,
  onCreateEmployee,
  mode = "create",
  initialData,
  onSave,
}: AddNewUserModalProps) {
  const { user } = useAuth();
  const { labels } = useStaffLabels();
  const applicantRoleLabel = reviewApplicant
    ? roleLabel({ applicantType: reviewApplicant.applicantType, role: reviewApplicant.role })
    : "";
  const accessLabel = (key: string) =>
    key === "DSP Management" ? `${labels.title} Management` : key;
  const agencyModeOptions: ("ddd" | "hha" | "sc")[] = user?.agency?.supportedClientTypes ?? [];
  // Only make the admin pick when there's an actual choice (dual-program agency).
  const showModePicker = agencyModeOptions.length > 1;

  const [name, setName] = useState(initialData?.name || reviewApplicant?.name || "");
  const [email, setEmail] = useState(initialData?.email || reviewApplicant?.email || "");
  const [password, setPassword] = useState(initialData?.password || "");
  const [accessList, setAccessList] = useState<string[]>(
    initialData ? normalizeAgencyAccessListForUi(initialData.accessList) : (mode === "create" ? CREATE_DEFAULTS : [])
  );
  const [isAccessOpen, setIsAccessOpen] = useState(false);
  const [agencyModes, setAgencyModes] = useState<("ddd" | "hha" | "sc")[]>(
    initialData?.agencyModes?.length
      ? initialData.agencyModes
      : mode === "create" ? [] : agencyModeOptions
  );
  const [isModeOpen, setIsModeOpen] = useState(false);
  const initialRole = initialData?.role ?? "";
  const [role, setRole] = useState(initialRole);
  const [roleIsCustom, setRoleIsCustom] = useState(isCustomRole(initialRole));
  const [isRoleOpen, setIsRoleOpen] = useState(false);
  const [employmentType, setEmploymentType] = useState<EmploymentType | "">(
    initialData?.employmentType ?? ""
  );
  const [employmentStartDate, setEmploymentStartDate] = useState(
    initialData?.employmentStartDate ?? ""
  );
  const [employmentEndDate, setEmploymentEndDate] = useState(
    initialData?.employmentEndDate ?? ""
  );
  const [billingType, setBillingType] = useState<StaffBillingType | "">(
    initialData?.billingType ?? ""
  );
  const [billingRate, setBillingRate] = useState(
    initialData?.billingRate !== undefined ? String(initialData.billingRate) : ""
  );
  const [compensationEffectiveDate, setCompensationEffectiveDate] = useState(
    initialData?.compensationEffectiveDate ?? ""
  );
  const [isSaving, setIsSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showResetLinkMessage, setShowResetLinkMessage] = useState(false);
  const [reviewAccountType, setReviewAccountType] = useState<"employee" | "agency_staff" | null>(null);

  const handleGeneratePassword = () => {
    const chars =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*";
    let newPassword = "";
    for (let i = 0; i < 12; i++) {
      newPassword += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(newPassword);
  };

  const toggleAccess = (access: string) => setAccessList((prev) => toggleAgencyAccess(prev, access));

  const toggleMode = (m: "ddd" | "hha" | "sc") => {
    setAgencyModes((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
    );
  };

  const selectRole = (r: string) => {
    setRole(r);
    setRoleIsCustom(false);
    setIsRoleOpen(false);
  };

  const selectCustomRole = () => {
    setRoleIsCustom(true);
    // Switching from a default label to custom starts with an empty text input.
    if (STAFF_ROLE_OPTIONS.includes(role)) setRole("");
    setIsRoleOpen(false);
  };

  const billingRateValid = isBillingRateValid(billingRate);
  const billingPairComplete = isBillingPairComplete(billingType, billingRate);
  const employmentRangeInvalid = Boolean(
    employmentStartDate && employmentEndDate && employmentEndDate < employmentStartDate
  );
  const editCompensationTermsIncomplete = mode === "edit" && (
    (Boolean(billingType || billingRate.trim()) && !compensationEffectiveDate) ||
    (Boolean(compensationEffectiveDate) && !billingType && !billingRate.trim())
  );
  // Create requires all HR fields; edit leaves them optional (legacy backfill).
  const canSave = staffHrFieldsValid({
    mode,
    role,
    employmentType,
    employmentStartDate,
    employmentEndDate,
    billingType,
    billingRate,
    compensationEffectiveDate,
  });

  const handleSendResetLink = async () => {
    // TODO: Implement actual reset link functionality
    setShowResetLinkMessage(true);
    setTimeout(() => setShowResetLinkMessage(false), 3000);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (reviewApplicant && reviewAccountType === "employee") {
        if (!onCreateEmployee) throw new Error("Employee creation is unavailable.");
        await onCreateEmployee();
      } else if (onSave) {
        const values: StaffFormValues = {
          name: reviewApplicant?.name ?? name,
          email: reviewApplicant?.email ?? email,
          password,
          accessList,
          // Single-mode agency: nothing to pick, grant the agency's only mode.
          // Agency with no configured modes falls back to ddd (the system default).
          agencyModes: showModePicker
            ? agencyModes
            : agencyModeOptions.length ? agencyModeOptions : ["ddd"],
        };
        // HR fields are omitted when blank so an edit doesn't overwrite a legacy
        // record with empties; create-mode gating guarantees they're all present.
        if (role.trim()) values.role = role.trim();
        if (employmentType) values.employmentType = employmentType;
        if (employmentStartDate) values.employmentStartDate = employmentStartDate;
        if (employmentEndDate) values.employmentEndDate = employmentEndDate;
        else if (mode === "edit" && initialData?.employmentEndDate) values.employmentEndDate = null;
        if (billingType && billingRateValid) {
          values.billingType = billingType;
          values.billingRate = Number(roundRate(billingRate));
        }
        if (compensationEffectiveDate) {
          values.compensationEffectiveDate = compensationEffectiveDate;
        }
        await onSave(values);
      } else if (reviewApplicant) {
        throw new Error("Agency staff creation is unavailable.");
      } else {
        // Default mock save if no onSave provided
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      onClose();
    } catch (error) {
      console.error("Error saving user:", error);
      // Modal stays open on error so user can retry
    } finally {
      setIsSaving(false);
    }
  };

  const handleClose = () => {
    onClose();
  };

  // Use a ref to track if we're currently in a save operation
  const isSavingRef = React.useRef(false);

  // Keep the ref in sync with state
  React.useEffect(() => {
    isSavingRef.current = isSaving;
  }, [isSaving]);

  // Track the previous open state to detect modal opening
  const prevOpenRef = React.useRef(false);

  React.useEffect(() => {
    // Only reset form when modal transitions from closed to open
    // Don't reset if we're currently saving (prevents re-renders from resetting state)
    const justOpened = open && !prevOpenRef.current;

    if (justOpened && !isSavingRef.current) {
      if (initialData) {
        setName(initialData.name);
        setEmail(initialData.email);
        setPassword(initialData.password);
        setAccessList(normalizeAgencyAccessListForUi(initialData.accessList));
        // Legacy staff (no modes) default to all agency modes so an edit isn't forced.
        setAgencyModes(initialData.agencyModes?.length ? initialData.agencyModes : agencyModeOptions);
        const r = initialData.role ?? "";
        setRole(r);
        setRoleIsCustom(isCustomRole(r));
        setEmploymentType(initialData.employmentType ?? "");
        setEmploymentStartDate(initialData.employmentStartDate ?? "");
        setEmploymentEndDate(initialData.employmentEndDate ?? "");
        setBillingType(initialData.billingType ?? "");
        setBillingRate(
          initialData.billingRate !== undefined ? String(initialData.billingRate) : ""
        );
        setCompensationEffectiveDate(initialData.compensationEffectiveDate ?? "");
      } else {
        setName(reviewApplicant?.name ?? "");
        setEmail(reviewApplicant?.email ?? "");
        setPassword("");
        setAccessList(mode === "create" ? CREATE_DEFAULTS : []);
        setAgencyModes(mode === "create" ? [] : agencyModeOptions);
        setRole("");
        setRoleIsCustom(false);
        setEmploymentType("");
        setEmploymentStartDate("");
        setEmploymentEndDate("");
        setBillingType("");
        setBillingRate("");
        setCompensationEffectiveDate("");
      }
      setIsSaving(false);
      setShowPassword(false);
      setShowResetLinkMessage(false);
      setReviewAccountType(null);
    }

    prevOpenRef.current = open;
  }, [open, initialData]);

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen && !isSaving) onClose(); }}>
      <DialogContent
        className="w-[min(490px,95vw)] h-[min(993px,95vh)] p-[20px] bg-white border border-[#e4e7ea] rounded-[20px] flex flex-col gap-[18px] dark:border-white/10 dark:bg-[#1b232b] !left-1/2 !-translate-x-1/2 md:!left-auto md:!right-[26px] md:!translate-x-0"
        showCloseButton={false}
      >
        {/* Header */}
        <div className="flex items-center justify-between w-full h-[44px] shrink-0">
          <DialogTitle className="text-[22px] font-medium leading-tight text-[#10141a] dark:text-[#f4f6f7]">
            {reviewApplicant ? "Create applicant account" : mode === "create" ? "Add staff member" : "Edit staff member"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {reviewApplicant ? "Choose an account type and configure staff access if needed." : "Enter the staff member's account and employment details."}
          </DialogDescription>
          <button
            onClick={handleClose}
            disabled={isSaving}
            aria-label="Close dialog"
            className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full border border-[#dcdfe2] text-[#4b535b] transition-colors hover:bg-[#f4f6f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] disabled:opacity-50 disabled:cursor-not-allowed dark:border-white/15"
          >
            <X aria-hidden="true" className="w-4 h-4 text-current" />
          </button>
        </div>

        {/* Form */}
        <div className="flex flex-col gap-[20px] w-full flex-1 min-h-0 overflow-y-auto">
          {reviewApplicant && (
            <div className="space-y-3">
              <p className="text-[14px] text-[#525253]">Choose an account for {reviewApplicant.name}. Their existing login{reviewApplicant.email ? ` (${reviewApplicant.email})` : ""} will be used.</p>
              <fieldset className="space-y-2">
                <legend className="text-[12px] font-medium text-[#10141a]">Account type</legend>
                {([ ["employee", applicantRoleLabel], ["agency_staff", "Agency administrator (configurable access)"] ] as const).map(([value, label]) => (
                  <label key={value} className="flex cursor-pointer items-center gap-2 rounded-[12px] border border-[#cccccd] px-4 py-3 text-[14px] text-[#10141a]">
                    <input type="radio" name="review-account-type" value={value} checked={reviewAccountType === value} onChange={() => setReviewAccountType(value)} disabled={isSaving} />
                    {label}
                  </label>
                ))}
              </fieldset>
            </div>
          )}
          {!reviewApplicant && <>
          {/* Name Field */}
          <div className="flex flex-col gap-[4px] w-full">
            <Label className="text-[12px] font-normal leading-[normal] text-[#10141a]">
              Name
            </Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter name"
              disabled={isSaving}
              className="h-[44px] rounded-[12px] border border-[#cccccd] bg-white px-[16px] text-[14px] font-normal text-black placeholder:text-[#525253] focus-visible:ring-1 focus-visible:ring-[#007679] disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          {/* Email Field */}
          <div className="flex flex-col gap-[4px] w-full">
            <Label className="text-[12px] font-normal leading-[normal] text-[#10141a]">
              Email
            </Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter email"
              disabled={mode === "edit" || isSaving}
              className="h-[44px] rounded-[12px] border border-[#cccccd] bg-white px-[16px] text-[14px] font-normal text-black placeholder:text-[#525253] focus-visible:ring-1 focus-visible:ring-[#007679] disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          {/* Password Field */}
          <div className="flex flex-col gap-[4px] w-full">
            <Label className="text-[12px] font-normal leading-[normal] text-[#10141a]">
              Password
            </Label>
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === "edit"
                    ? "Leave blank to keep current password"
                    : "Enter password"
                }
                disabled={isSaving}
                className="h-[44px] rounded-[12px] border border-[#cccccd] bg-white pl-[16px] pr-[44px] text-[14px] font-normal text-black placeholder:text-[#525253] focus-visible:ring-1 focus-visible:ring-[#007679] disabled:opacity-50 disabled:cursor-not-allowed"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                disabled={isSaving}
                className="absolute right-[12px] top-1/2 -translate-y-1/2 flex items-center justify-center text-[#808081] hover:text-[#10141a] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="w-5 h-5" />
                ) : (
                  <Eye className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>

          {/* Generate Password Button - Only show in create mode */}
          {mode === "create" && (
            <div className="flex items-center justify-end w-full">
              <button
                onClick={handleGeneratePassword}
                disabled={isSaving}
                className="flex items-center justify-center px-[10px] py-[6px] rounded-[6px] border-[0.5px] border-[#808081] hover:bg-[#f5f5f5] transition-colors w-fit cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="text-[14px] font-medium leading-[1.4] text-[#10141a]">
                  Generate Password
                </span>
              </button>
            </div>
          )}

          {/* Send Reset Link */}
          {mode === "edit" && email && (
            <div className="flex flex-col gap-[4px] w-full">
              <button
                onClick={handleSendResetLink}
                disabled={isSaving}
                className="text-[12px] text-[#007679] hover:underline text-left disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Send a reset password link
              </button>
              {showResetLinkMessage && (
                <p className="text-[11px] text-[#22c55e]">
                  ✓ Reset link sent to {email}
                </p>
              )}
            </div>
          )}
          </>}

          {(!reviewApplicant || reviewAccountType === "agency_staff") && <>
          {/* Role */}
          <div className="flex flex-col gap-[4px] w-full">
            <Label className="text-[12px] font-normal leading-[normal] text-[#10141a]">
              Role
            </Label>
            <Popover open={isRoleOpen && !isSaving} onOpenChange={setIsRoleOpen}>
              <PopoverTrigger asChild>
                <button
                  disabled={isSaving}
                  aria-invalid={!role.trim()}
                  className="flex items-center justify-between h-[44px] w-full rounded-[12px] border border-[#cccccd] bg-white px-[16px] hover:bg-[#fafafa] transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white"
                >
                  <span className={`text-[14px] font-normal ${role ? "text-black" : "text-[#525253]"}`}>
                    {roleIsCustom ? (role || "Other (custom)") : (role || "Select role")}
                  </span>
                  <ChevronDown className="w-5 h-5 text-[#10141a]" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                className="w-[var(--radix-popover-trigger-width)] bg-white border border-[#cccccd] rounded-[12px] p-0 shadow-lg"
                align="start"
              >
                <div className="flex flex-col">
                  {STAFF_ROLE_OPTIONS.map((option) => {
                    const isSelected = !roleIsCustom && role === option;
                    return (
                      <button
                        key={option}
                        onClick={() => selectRole(option)}
                        className={`flex items-center justify-between px-[20px] py-[12px] hover:bg-[#f5f5f5] transition-colors ${isSelected ? "bg-[#e5effa]" : ""}`}
                      >
                        <span className={`text-[14px] leading-[1.4] ${isSelected ? "font-semibold text-[#007679]" : "font-normal text-[#808081]"}`}>
                          {option}
                        </span>
                        {isSelected && <Check className="w-5 h-5 text-[#007679]" />}
                      </button>
                    );
                  })}
                  <button
                    onClick={selectCustomRole}
                    className={`flex items-center justify-between px-[20px] py-[12px] hover:bg-[#f5f5f5] transition-colors ${roleIsCustom ? "bg-[#e5effa]" : ""}`}
                  >
                    <span className={`text-[14px] leading-[1.4] ${roleIsCustom ? "font-semibold text-[#007679]" : "font-normal text-[#808081]"}`}>
                      Other (custom)
                    </span>
                    {roleIsCustom && <Check className="w-5 h-5 text-[#007679]" />}
                  </button>
                </div>
              </PopoverContent>
            </Popover>
            {roleIsCustom && (
              <Input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Enter role"
                disabled={isSaving}
                aria-invalid={!role.trim()}
                className="mt-[4px] h-[44px] rounded-[12px] border border-[#cccccd] bg-white px-[16px] text-[14px] font-normal text-black placeholder:text-[#525253] focus-visible:ring-1 focus-visible:ring-[#007679] disabled:opacity-50 disabled:cursor-not-allowed"
              />
            )}
            {mode === "create" && !role.trim() && (
              <p className="text-[11px] text-[#ef4444]">Select or enter a role.</p>
            )}
          </div>

          {/* Employment type */}
          <div className="flex flex-col gap-[4px] w-full">
            <Label className="text-[12px] font-normal leading-[normal] text-[#10141a]">
              Employment Type
            </Label>
            <div className="flex gap-[8px] w-full">
              {EMPLOYMENT_OPTIONS.map((option) => {
                const isSelected = employmentType === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setEmploymentType(option.value)}
                    disabled={isSaving}
                    className={`flex-1 h-[44px] rounded-[12px] border text-[14px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${isSelected ? "border-[#003839] bg-[#003839] text-white dark:border-[#0f7e7d] dark:bg-[#0f7e7d]" : "border-[#cccccd] bg-white text-[#525253] hover:bg-[#fafafa]"}`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {mode === "create" && !employmentType && (
              <p className="text-[11px] text-[#ef4444]">Select an employment type.</p>
            )}
          </div>

          {/* Employment dates */}
          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
            <div className="flex flex-col gap-[4px]">
              <Label htmlFor="employment-start-date" className="text-[12px] font-normal leading-[normal] text-[#10141a]">
                Employment start date
              </Label>
              <StaffDateField
                id="employment-start-date"
                value={employmentStartDate}
                onChange={setEmploymentStartDate}
                disabled={isSaving}
                aria-invalid={mode === "create" && !employmentStartDate}
                aria-describedby={mode === "create" && !employmentStartDate ? "employment-start-date-error" : undefined}
                className="h-[44px] rounded-[12px] border border-[#cccccd] bg-white px-[16px] text-[14px] font-normal text-black focus-visible:ring-1 focus-visible:ring-[#007679] disabled:cursor-not-allowed disabled:opacity-50"
              />
              {mode === "create" && !employmentStartDate && (
                <p id="employment-start-date-error" className="text-[11px] text-[#ef4444]">Enter an employment start date.</p>
              )}
            </div>
            <div className="flex flex-col gap-[4px]">
              <Label htmlFor="employment-end-date" className="text-[12px] font-normal leading-[normal] text-[#10141a]">
                Employment end date (optional)
              </Label>
              <StaffDateField
                id="employment-end-date"
                value={employmentEndDate}
                onChange={setEmploymentEndDate}
                disabled={isSaving}
                aria-invalid={employmentRangeInvalid}
                aria-describedby={employmentRangeInvalid ? "employment-end-date-error" : undefined}
                className="h-[44px] rounded-[12px] border border-[#cccccd] bg-white px-[16px] text-[14px] font-normal text-black focus-visible:ring-1 focus-visible:ring-[#007679] disabled:cursor-not-allowed disabled:opacity-50"
              />
              {employmentRangeInvalid && (
                <p id="employment-end-date-error" role="alert" className="text-[11px] text-[#ef4444]">
                  Employment end date cannot be before the start date.
                </p>
              )}
            </div>
          </div>

          {/* Pay Rate */}
          <div className="flex flex-col gap-[4px] w-full">
            <Label className="text-[12px] font-normal leading-[normal] text-[#10141a]">
              Pay Rate
            </Label>
            <div className="flex gap-[8px] w-full">
              {STAFF_BILLING_TYPE_OPTIONS.map((option) => {
                const isSelected = billingType === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setBillingType(option.value)}
                    disabled={isSaving}
                    className={`flex-1 h-[44px] rounded-[12px] border text-[14px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${isSelected ? "border-[#003839] bg-[#003839] text-white dark:border-[#0f7e7d] dark:bg-[#0f7e7d]" : "border-[#cccccd] bg-white text-[#525253] hover:bg-[#fafafa]"}`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <div className="relative mt-[4px]">
              <span className="absolute left-[16px] top-1/2 -translate-y-1/2 text-[14px] text-[#525253] pointer-events-none">
                $
              </span>
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={billingRate}
                onChange={(e) => setBillingRate(e.target.value)}
                onBlur={() => setBillingRate(roundRate(billingRate))}
                placeholder="0.00"
                disabled={isSaving}
                aria-invalid={billingRate.trim() !== "" && !billingRateValid}
                className="h-[44px] rounded-[12px] border border-[#cccccd] bg-white pl-[28px] pr-[60px] text-[14px] font-normal text-black placeholder:text-[#525253] focus-visible:ring-1 focus-visible:ring-[#007679] disabled:opacity-50 disabled:cursor-not-allowed"
              />
              <span className="absolute right-[16px] top-1/2 -translate-y-1/2 text-[14px] text-[#525253] pointer-events-none">
                {billingType === "monthly" ? "/mo" : billingType === "hourly" ? "/hr" : ""}
              </span>
            </div>
            {mode === "create" && (!billingType || !billingRateValid) && (
              <p className="text-[11px] text-[#ef4444]">Select a billing type and enter a rate.</p>
            )}
            {mode === "edit" && !billingPairComplete && (
              <p className="text-[11px] text-[#ef4444]">Enter both a billing type and a rate.</p>
            )}
          </div>

          {/* Compensation effective date */}
          <div className="flex flex-col gap-[4px] w-full">
            <Label htmlFor="compensation-effective-date" className="text-[12px] font-normal leading-[normal] text-[#10141a]">
              Compensation effective date
            </Label>
            <StaffDateField
              id="compensation-effective-date"
              value={compensationEffectiveDate}
              onChange={setCompensationEffectiveDate}
              disabled={isSaving}
              aria-invalid={(mode === "create" && !compensationEffectiveDate) || editCompensationTermsIncomplete}
              aria-describedby={(mode === "create" && !compensationEffectiveDate) || editCompensationTermsIncomplete ? "compensation-effective-date-error" : undefined}
              className="h-[44px] rounded-[12px] border border-[#cccccd] bg-white px-[16px] text-[14px] font-normal text-black focus-visible:ring-1 focus-visible:ring-[#007679] disabled:cursor-not-allowed disabled:opacity-50"
            />
            {mode === "create" && !compensationEffectiveDate && (
              <p id="compensation-effective-date-error" className="text-[11px] text-[#ef4444]">Enter the date these compensation terms take effect.</p>
            )}
            {editCompensationTermsIncomplete && (
              <p id="compensation-effective-date-error" className="text-[11px] text-[#ef4444]">Enter the effective date for these compensation terms.</p>
            )}
          </div>

          {/* Program access (agency modes) — only shown when the agency supports both */}
          {showModePicker && (
            <div className="flex flex-col gap-[4px] w-full">
              <Label className="text-[12px] font-normal leading-[normal] text-[#10141a]">
                Program Access
              </Label>
              <Popover open={isModeOpen && !isSaving} onOpenChange={setIsModeOpen}>
                <PopoverTrigger asChild>
                  <button
                    disabled={isSaving}
                    aria-invalid={agencyModes.length === 0}
                    aria-describedby={agencyModes.length === 0 ? "program-access-error" : undefined}
                    className="flex items-center justify-between h-[44px] w-full rounded-[12px] border border-[#cccccd] bg-white px-[16px] hover:bg-[#fafafa] transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white"
                  >
                    <span className="text-[14px] font-normal text-[#525253]">
                      {agencyModes.length > 0
                        ? MODE_OPTIONS.filter((o) => agencyModes.includes(o.value)).map((o) => o.label).join(", ")
                        : "Select program access"}
                    </span>
                    <ChevronDown className="w-5 h-5 text-[#10141a]" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-[var(--radix-popover-trigger-width)] bg-white border border-[#cccccd] rounded-[12px] p-0 shadow-lg"
                  align="start"
                >
                  <div className="flex flex-col">
                    <div className="px-[20px] pt-[12px] pb-0 shrink-0">
                      <p className="text-[12px] font-medium leading-[normal] text-[#808081]">
                        Choose which program views this person can access
                      </p>
                    </div>
                    <div className="flex flex-col mt-[8px]">
                      {MODE_OPTIONS.filter((o) => agencyModeOptions.includes(o.value) || agencyModes.includes(o.value)).map((option) => {
                        const isSelected = agencyModes.includes(option.value);
                        return (
                          <button
                            key={option.value}
                            onClick={() => toggleMode(option.value)}
                            className={`flex items-center justify-between px-[20px] py-[12px] hover:bg-[#f5f5f5] transition-colors ${isSelected ? "bg-[#e5effa]" : ""}`}
                          >
                            <span className={`text-[14px] leading-[1.4] ${isSelected ? "font-semibold text-[#007679]" : "font-normal text-[#808081]"}`}>
                              {option.label}
                            </span>
                            {isSelected && <Check className="w-5 h-5 text-[#007679]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
              {agencyModes.length === 0 ? (
                <p id="program-access-error" className="text-[11px] text-[#ef4444]">Select at least one program.</p>
              ) : (
                <div className="flex flex-wrap gap-[8px] w-full mt-[4px]">
                  {MODE_OPTIONS.filter((o) => agencyModes.includes(o.value)).map((option) => (
                    <div
                      key={option.value}
                      className="group flex items-center gap-[6px] px-[10px] py-[6px] rounded-[6px] bg-[#003839] hover:bg-[#0b4c4d] transition-colors dark:bg-[#0f7e7d]"
                    >
                      <span className="text-[14px] font-medium leading-[1.4] text-white">{option.label}</span>
                      <button
                        onClick={() => toggleMode(option.value)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center hover:bg-white/20 rounded-full p-0.5"
                        aria-label={`Remove ${option.label}`}
                      >
                        <X className="w-3.5 h-3.5 text-white" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Access Field with Popover */}
          <div className="flex flex-col gap-[4px] w-full">
            <Label className="text-[12px] font-normal leading-[normal] text-[#10141a]">
              Access List
            </Label>
            <Popover open={isAccessOpen && !isSaving} onOpenChange={setIsAccessOpen}>
              <PopoverTrigger asChild>
                <button
                  disabled={isSaving}
                  className="flex items-center justify-between h-[44px] w-full rounded-[12px] border border-[#cccccd] bg-white px-[16px] hover:bg-[#fafafa] transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white"
                >
                  <span className="text-[14px] font-normal text-[#525253]">
                    {accessList.length > 0
                      ? `${accessList.length} selected`
                      : "Select Access"}
                  </span>
                  <ChevronDown className="w-5 h-5 text-[#10141a]" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                className="w-[var(--radix-popover-trigger-width)] bg-white border border-[#cccccd] rounded-[12px] p-0 shadow-lg"
                align="start"
              >
                <div className="flex flex-col max-h-[300px]">
                  {/* Header */}
                  <div className="px-[20px] pt-[12px] pb-0 shrink-0">
                    <p className="text-[12px] font-medium leading-[normal] text-[#808081]">
                      Choose which areas of the dashboard this person can access
                    </p>
                  </div>

                  {/* Options - Scrollable */}
                  <div
                    className="flex flex-col mt-[8px] overflow-y-auto"
                    onWheel={(e) => e.stopPropagation()}
                  >
                    {AGENCY_ACCESS_OPTIONS.map((option) => {
                      const isSelected = accessList.includes(option);
                      return (
                        <button
                          key={option}
                          onClick={() => toggleAccess(option)}
                          className={`flex items-center justify-between px-[20px] py-[12px] hover:bg-[#f5f5f5] transition-colors ${isSelected ? "bg-[#e5effa]" : ""
                            }`}
                        >
                          <span
                            className={`text-[14px] leading-[1.4] ${isSelected
                              ? "font-semibold text-[#007679]"
                              : "font-normal text-[#808081]"
                              }`}
                          >
                            {accessLabel(option)}
                          </span>
                          {isSelected && (
                            <Check className="w-5 h-5 text-[#007679]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Selected Access Badges */}
          {accessList.length > 0 && (
            <div className="flex flex-wrap gap-[8px] w-full">
              {accessList.map((access) => (
                <div
                  key={access}
                  className="group flex items-center gap-[6px] px-[10px] py-[6px] rounded-[6px] bg-[#003839] hover:bg-[#0b4c4d] transition-colors dark:bg-[#0f7e7d]"
                >
                  <span className="text-[14px] font-medium leading-[1.4] text-white">
                    {accessLabel(access)}
                  </span>
                  <button
                    onClick={() => toggleAccess(access)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center hover:bg-white/20 rounded-full p-0.5"
                    aria-label={`Remove ${accessLabel(access)}`}
                  >
                    <X className="w-3.5 h-3.5 text-white" />
                  </button>
                </div>
              ))}
            </div>
          )}
          </>}
        </div>

        {/* Footer Buttons */}
        <DialogFooter className="flex flex-row gap-[12px] items-stretch justify-center border-t border-[#eceef0] pt-4 pb-0 w-full shrink-0 mt-auto dark:border-white/10">
          <button
            onClick={handleClose}
            disabled={isSaving}
            className="flex-1 inline-flex min-h-10 py-2 text-center cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-[#dcdfe2] bg-white px-4 transition-colors hover:bg-[#f4f6f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/15 dark:bg-transparent dark:hover:bg-white/5"
          >
            <span className="text-[14px] font-semibold leading-[1.4] text-[#10141a] dark:text-[#f4f6f7]">
              Cancel
            </span>
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving || (reviewApplicant && !reviewAccountType) || (reviewAccountType !== "employee" && ((showModePicker && agencyModes.length === 0) || !canSave))}
            className="flex-1 inline-flex min-h-10 py-2 text-center cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#003839] px-4 transition-colors hover:bg-[#0b4c4d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#0f7e7d] dark:hover:bg-[#13908f]"
          >
            {isSaving && (
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-solid border-white border-r-transparent"></div>
            )}
            <span className="text-[14px] font-semibold leading-[1.4] text-white">
              {reviewApplicant ? isSaving ? "Creating..." : reviewAccountType === "agency_staff" ? "Create agency staff account" : reviewAccountType === "employee" ? `Create ${applicantRoleLabel} account` : "Select account type" : isSaving
                ? mode === "create"
                  ? "Adding..."
                  : "Saving..."
                : mode === "create"
                  ? "Add staff member"
                  : "Save changes"}
            </span>
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
