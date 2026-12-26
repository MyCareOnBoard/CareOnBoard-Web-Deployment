import {Label} from "@/components/ui/label";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import React, {useContext, useEffect, useState} from "react";
import {ReactReduxContext} from "react-redux";
import {Toggle} from "@/components/ui/toggle";
import {Input} from "@/components/ui/input";
import {cn} from "@/lib/utils"
import CustomDatePicker from "@/components/ui/datePicker";
import {format} from "date-fns";
import {useLazyLookupReferralCodeQuery} from "@/pages/super-admin/agencies/api";
import {useDebouncedCallback} from "@/hooks/useDebouncedCallback";
import {CheckCircle2, AlertCircle, Loader2} from "lucide-react";

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const UTC_MIDNIGHT_ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T00:00:00(?:\.000)?Z$/;
const REFERRAL_CODE_PATTERN = /^COB-[A-HJ-KM-NP-Z2-9]{4}-[A-HJ-KM-NP-Z2-9]{4}$/;
const PLAN_START_FUTURE_YEARS = 5;
const PLAN_END_FUTURE_YEARS = 10;

function formatPlanDateForStorage(date: Date): string {
    return `${format(date, "yyyy-MM-dd")}T12:00:00.000Z`;
}

function createValidatedLocalDate(year: number, month: number, day: number): Date | null {
    const localDate = new Date(year, month - 1, day);
    return localDate.getFullYear() === year &&
        localDate.getMonth() === month - 1 &&
        localDate.getDate() === day
        ? localDate
        : null;
}

function normalizeTimestampDate(date: Date): Date | null {
    if (Number.isNaN(date.getTime())) return null;
    if (
        date.getUTCHours() === 0 &&
        date.getUTCMinutes() === 0 &&
        date.getUTCSeconds() === 0 &&
        date.getUTCMilliseconds() === 0
    ) {
        return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    }
    return date;
}

function parsePlanDate(value: unknown): Date | null {
    if (!value) return null;
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value;
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) return null;
        const calendarMatch = DATE_ONLY_PATTERN.exec(trimmed) ?? UTC_MIDNIGHT_ISO_PATTERN.exec(trimmed);
        if (calendarMatch) {
            return createValidatedLocalDate(
                Number(calendarMatch[1]),
                Number(calendarMatch[2]),
                Number(calendarMatch[3])
            );
        }
        const parsed = new Date(trimmed);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    if (typeof value === "object") {
        const timestamp = value as {
            toDate?: () => Date;
            _seconds?: number;
            seconds?: number;
            _nanoseconds?: number;
            nanoseconds?: number;
        };
        if (typeof timestamp.toDate === "function") {
            const converted = timestamp.toDate();
            return converted instanceof Date ? normalizeTimestampDate(converted) : null;
        }
        const seconds = timestamp._seconds ?? timestamp.seconds;
        if (typeof seconds === "number" && Number.isFinite(seconds)) {
            const rawNanoseconds = timestamp._nanoseconds ?? timestamp.nanoseconds;
            const millisOffset =
                typeof rawNanoseconds === "number" && Number.isFinite(rawNanoseconds)
                    ? Math.trunc(rawNanoseconds / 1_000_000)
                    : 0;
            return normalizeTimestampDate(new Date(seconds * 1000 + millisOffset));
        }
    }
    return null;
}

function ReferralCodeLookupStatus({
    code,
}: {
    code: string;
}) {
    const [lookupReferralCode, { isFetching, currentData, isError, originalArgs }] = useLazyLookupReferralCodeQuery();

    const debouncedLookup = useDebouncedCallback((nextCode: string) => {
        if (REFERRAL_CODE_PATTERN.test(nextCode)) {
            lookupReferralCode({ code: nextCode });
        }
    }, 400);

    useEffect(() => {
        if (REFERRAL_CODE_PATTERN.test(code)) {
            debouncedLookup(code);
        }
    }, [code, debouncedLookup]);

    const matchesCurrentCode = originalArgs?.code === code;
    const showVerifying = isFetching && (!originalArgs || matchesCurrentCode);
    const lookupResult = matchesCurrentCode ? currentData : undefined;
    const showError = !isFetching && isError && matchesCurrentCode;
    const showValid = !isFetching && !isError && lookupResult?.valid === true && Boolean(lookupResult.referringAgencyName);
    const showWarning = !isFetching && !isError && lookupResult?.valid === false;

    return (
        <>
            {showVerifying && (
                <div className="mt-2 flex items-center gap-2 text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying referral code…
                </div>
            )}
            {showValid && (
                <div className="mt-2 flex items-center gap-2 text-[13px] font-medium text-[#007679] dark:text-[#7fd3d3]">
                    <CheckCircle2 className="h-4 w-4" />
                    Referred by {lookupResult?.referringAgencyName}
                </div>
            )}
            {showWarning && (
                <div className="mt-2 flex items-center gap-2 text-[13px] text-[#b42318] dark:text-[#f8a1a1]">
                    <AlertCircle className="h-4 w-4" />
                    {lookupResult?.reason || "Invalid referral code."}
                </div>
            )}
            {showError && (
                <div role="alert" className="mt-2 flex items-center gap-2 text-[13px] text-[#b42318] dark:text-[#f8a1a1]">
                    <AlertCircle className="h-4 w-4" />
                    Could not verify referral code. You can still continue or try again.
                </div>
            )}
        </>
    );
}

export default function Step10Subscription({formData, onChange, fieldsWithErrors = [], isEditing = false}: any) {
    const currentYear = new Date().getFullYear();
    const parsedPlanStartDate = parsePlanDate(formData.planStartDate);
    const parsedPlanEndDate = parsePlanDate(formData.planEndDate);
    const planStartMaxYear = Math.max(
        currentYear + PLAN_START_FUTURE_YEARS,
        parsedPlanStartDate ? parsedPlanStartDate.getFullYear() : currentYear
    );
    const planEndBaseYear = Math.max(
        currentYear,
        parsedPlanStartDate ? parsedPlanStartDate.getFullYear() : currentYear
    );
    const planEndMaxYear = Math.max(
        planEndBaseYear + PLAN_END_FUTURE_YEARS,
        parsedPlanEndDate ? parsedPlanEndDate.getFullYear() : currentYear
    );
    const planStartEndMonth = new Date(planStartMaxYear, 11, 1);
    const planEndEndMonth = new Date(planEndMaxYear, 11, 1);
    const planEndMinDate = parsedPlanStartDate
        ? new Date(
            parsedPlanStartDate.getFullYear(),
            parsedPlanStartDate.getMonth(),
            parsedPlanStartDate.getDate()
        )
        : undefined;
    const planEndStartMonth = (() => {
        if (!parsedPlanStartDate) return undefined;
        const startAnchor = new Date(
            parsedPlanStartDate.getFullYear(),
            parsedPlanStartDate.getMonth(),
            1
        );
        if (!parsedPlanEndDate) return startAnchor;
        const endAnchor = new Date(
            parsedPlanEndDate.getFullYear(),
            parsedPlanEndDate.getMonth(),
            1
        );
        return endAnchor < startAnchor ? endAnchor : startAnchor;
    })();
    const tiers = [
        {id: "basic", label: "Basic (50DSPs)"},
        {id: "professional", label: "Professional (90DSPs)"},
        {id: "enterprise", label: "Enterprise (Unlimited)"},
    ];

    const addOns = ["All features", "EVV", "Payroll sync"];

    const toggleAddOn = (addOn: string) => {
        const currentAddOns = formData.addOns || [];
        if (currentAddOns.includes(addOn)) {
            onChange("addOns", currentAddOns.filter((a: string) => a !== addOn));
        } else {
            onChange("addOns", [...currentAddOns, addOn]);
        }
    };

    const ToggleSwitch = ({checked, onChange}: { checked: boolean; onChange: () => void }) => (
        <Toggle
            className={"h-8 w-14"}
            pressed={checked}
            onPressedChange={onChange}
        />
    );

    const reduxContext = useContext(ReactReduxContext);
    const hasReduxStore = Boolean(reduxContext?.store);
    const [referralInput, setReferralInput] = useState(formData.referralCode || "");
    const [referralTouched, setReferralTouched] = useState(false);

    useEffect(() => {
        setReferralInput(formData.referralCode || "");
    }, [formData.referralCode]);

    const handleReferralChange = (value: string) => {
        const upper = value.toUpperCase();
        setReferralInput(upper);
        onChange("referralCode", upper);
    };

    const trimmedReferralCode = referralInput.trim().toUpperCase();
    const isValidReferralFormat = REFERRAL_CODE_PATTERN.test(trimmedReferralCode);
    const showFormatGuidance =
        Boolean(trimmedReferralCode) &&
        !isValidReferralFormat &&
        (referralTouched || trimmedReferralCode.length >= 13);

    return (
        <div>
            <div className="space-y-6">
                {/* Subscription Tier */}
                <div>
                    <Label className="mb-3 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7] block">
                        Subscription Tier
                    </Label>
                    <div className="flex items-center gap-3">
                        {tiers.map((tier) => (
                            <button
                                key={tier.id}
                                type="button"
                                onClick={() => {
                                    onChange("subscriptionTier", tier.id);
                                    if (tier.id === "basic" && formData.planEndDate) {
                                        onChange("planEndDate", null);
                                    }
                                }}
                                className={`px-6 py-2 rounded text-[14px] font-medium transition-colors ${
                                    formData.subscriptionTier === tier.id
                                        ? "bg-[#003839] dark:bg-[#0f7e7d] text-white"
                                        : "bg-transparent border border-[#dcdfe2] dark:border-white/15 text-[#10141a] dark:text-[#f4f6f7] hover:bg-[#e4e7ea] dark:hover:bg-white/10"
                                }`}
                            >
                                {tier.label}
                            </button>
                        ))}
                    </div>
                </div>
                <div className={"flex space-x-6 max-w-[50%]"}>
                    <div>
                        <Label htmlFor="planStartDate" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            Plan start date
                        </Label>
                        <CustomDatePicker
                            ariaLabel="Plan start date"
                            date={parsedPlanStartDate}
                            setDate={(e) => {
                                onChange("planStartDate", e ? formatPlanDateForStorage(e) : "");
                                if (
                                    e &&
                                    parsedPlanEndDate &&
                                    format(parsedPlanEndDate, "yyyy-MM-dd") < format(e, "yyyy-MM-dd")
                                ) {
                                    onChange("planEndDate", null);
                                }
                            }}
                            endMonth={planStartEndMonth}
                            className={cn(
                                "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                                fieldsWithErrors.includes("planStartDate") && "border-[#e5484d]"
                            )}
                        />
                        {fieldsWithErrors.includes("planStartDate") && (
                            <p className="text-[#b42318] dark:text-[#f8a1a1] text-sm mt-1">
                                Plan start date is required.
                            </p>
                        )}
                    </div>
                    {formData.subscriptionTier !== "basic" && <div>
                        <Label htmlFor="planEndDate" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            Plan End Date
                        </Label>
                        <CustomDatePicker
                            ariaLabel="Plan End Date"
                            date={parsedPlanEndDate}
                            setDate={(e) => onChange("planEndDate", e ? formatPlanDateForStorage(e) : null)}
                            startMonth={planEndStartMonth}
                            endMonth={planEndEndMonth}
                            minDate={planEndMinDate}
                            className={cn(
                                "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                                fieldsWithErrors.includes("planEndDate") && "border-[#e5484d]"
                            )}
                        />
                        {fieldsWithErrors.includes("planEndDate") && (
                            <p className="text-[#b42318] dark:text-[#f8a1a1] text-sm mt-1">
                                Plan end date is required.
                            </p>
                        )}
                    </div>}
                </div>

                {/* Select Add-ons */}
                <div>
                    <Label className="mb-3 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7] block">Select Add-ons</Label>
                    <div className="flex items-center gap-3">
                        {addOns.map((addOn) => (
                            <button
                                key={addOn}
                                type="button"
                                onClick={() => toggleAddOn(addOn)}
                                className={`px-6 py-2 rounded text-[14px] font-medium transition-colors ${
                                    (formData.addOns || []).includes(addOn)
                                        ? "bg-[#003839] dark:bg-[#0f7e7d] text-white"
                                        : "bg-transparent border border-[#dcdfe2] dark:border-white/15 text-[#10141a] dark:text-[#f4f6f7] hover:bg-[#e4e7ea] dark:hover:bg-white/10"
                                }`}
                            >
                                {addOn}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
            <div className={"mt-10"}>
                <div className="mt-2">
                    <p className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                        11. Security & Compliance Settings
                    </p>
                    <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8] mt-1">
                        Define user management and access levels.
                    </p>
                </div>
                <div className="space-y-6">
                    {/* Permission Templates */}
                    <div className="flex items-center justify-between py-3 border-b border-[#e4e7ea] dark:border-white/10 max-w-sm">
                        <Label className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">Permission Templates</Label>
                        <ToggleSwitch
                            checked={formData.permissionTemplates}
                            onChange={() => onChange("permissionTemplates", !formData.permissionTemplates)}
                        />
                    </div>

                    <div className={"flex space-x-10 max-w-4xl"}>
                        {/* Audit retention period */}
                        <div className={"w-full"}>
                            <Label htmlFor="auditRetentionPeriod"
                                   className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                Audit retention period
                            </Label>
                            <Select
                                value={formData.auditRetentionPeriod}
                                onValueChange={(value) => onChange("auditRetentionPeriod", value)}
                            >
                                <SelectTrigger
                                    className={cn("w-full", fieldsWithErrors.includes("auditRetentionPeriod") && "border-[#e5484d]")}
                                >
                                    <SelectValue placeholder="Select time"/>
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={"monthly"}>Monthly</SelectItem>
                                    <SelectItem value={"yearly"}>Yearly</SelectItem>
                                </SelectContent>
                            </Select>
                            {fieldsWithErrors.includes("auditRetentionPeriod") && (
                                <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                                    Please select an audit retention period.
                                </p>
                            )}
                        </div>
                        {/* Audit retention period */}
                        <div className={"w-full"}>
                            <Label htmlFor="auditRetentionPeriodNumber"
                                   className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                Audit retention period Number
                            </Label>
                            <Input
                                id="auditRetentionPeriodNumber"
                                type="number"
                                value={formData.auditRetentionPeriodNumber}
                                onChange={(e) => onChange("auditRetentionPeriodNumber", e.target.value)}
                                placeholder="Enter retention period number"
                                className={cn(
                                    "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                                    fieldsWithErrors.includes("auditRetentionPeriodNumber") && "border-[#e5484d]"
                                )}
                            />
                            {fieldsWithErrors.includes("auditRetentionPeriodNumber") && (
                                <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                                    Please enter an audit retention period number.
                                </p>
                            )}
                        </div>
                    </div>

                </div>

            </div>
            {!isEditing && (
                <div className="mt-10">
                    <div className="mt-2">
                        <p className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                            Referral Code
                        </p>
                        <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8] mt-1">
                            Optional. Enter a referral code if this agency was referred.
                        </p>
                    </div>
                    <div className="mt-4 max-w-md">
                        <Input
                            aria-label="Referral Code (Optional)"
                            type="text"
                            value={referralInput}
                            onChange={(e) => handleReferralChange(e.target.value)}
                            onBlur={() => setReferralTouched(true)}
                            placeholder="COB-XXXX-XXXX"
                            className={cn(
                                "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                            )}
                        />
                        {showFormatGuidance && (
                            <div className="mt-2 flex items-center gap-2 text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
                                <AlertCircle className="h-4 w-4" />
                                Enter a referral code in the format COB-XXXX-XXXX.
                            </div>
                        )}
                        {hasReduxStore && isValidReferralFormat && (
                            <ReferralCodeLookupStatus code={trimmedReferralCode} />
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
