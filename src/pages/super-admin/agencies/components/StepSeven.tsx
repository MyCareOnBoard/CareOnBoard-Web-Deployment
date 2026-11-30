import {Label} from "@/components/ui/label";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import React from "react";
import {Toggle} from "@/components/ui/toggle";
import {Input} from "@/components/ui/input";
import {cn} from "@/lib/utils"
import CustomDatePicker from "@/components/ui/datePicker";


export default function Step10Subscription({formData, onChange, fieldsWithErrors}: any) {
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
                                onClick={() => onChange("subscriptionTier", tier.id)}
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
                            date={formData.planStartDate}
                            setDate={(e) => onChange("planStartDate", e)}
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
                            date={formData.planEndDate}
                            setDate={(e) => onChange("planEndDate", e?.toISOString()?.slice(0,10))}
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
        </div>
    );
}
