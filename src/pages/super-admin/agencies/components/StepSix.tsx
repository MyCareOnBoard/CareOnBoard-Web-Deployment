import {Label} from "@/components/ui/label";
import React from "react";
import {Input} from "@/components/ui/input";
import {cn} from "@/lib/utils"
// import YesNoRadio from "@/components/ui/yesNoRadioInput";


export default function Step9Billing({formData, onChange, fieldsWithErrors}: any) {
    return (
        <div className="space-y-6">
            {/* Billing Format, DDD format, HHA eXchange Format */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                    <Label htmlFor="billingFormat" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        Preferred Billing Agency
                    </Label>
                    <Input
                        id="billingFormat"
                        value={formData.billingFormat}
                        onChange={(e) => onChange("billingFormat", e.target.value)}
                        placeholder="Enter preferred billing agency"
                        className={cn(
                            "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                            fieldsWithErrors.includes("billingFormat") && "border-[#e5484d]"
                        )}
                    />
                    {fieldsWithErrors.includes("billingFormat") && (
                        <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                            Preferred Billing Agency is required.
                        </p>
                    )}
                </div>

                {/*<div>*/}
                {/* <Label htmlFor="dddFormat" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">*/}
                {/*        DDD format*/}
                {/*    </Label>*/}
                {/*    <Input*/}
                {/*        id="dddFormat"*/}
                {/*        value={formData.dddFormat}*/}
                {/*        onChange={(e) => onChange("dddFormat", e.target.value)}*/}
                {/*        placeholder="Enter DDD format"*/}
                {/*        className={cn(*/}
                {/* "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",*/}
                {/* fieldsWithErrors.includes("dddFormat") && "border-[#e5484d]"*/}
                {/*        )}*/}
                {/*    />*/}
                {/*    {fieldsWithErrors.includes("dddFormat") && (*/}
                {/* <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">*/}
                {/*            DDD format is required.*/}
                {/*        </p>*/}
                {/*    )}*/}
                {/*</div>*/}

                {/*<div>*/}
                {/* <Label htmlFor="hhaExchangeFormat" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">*/}
                {/*        HHA eXchange Format*/}
                {/*    </Label>*/}
                {/*    <Input*/}
                {/*        id="hhaExchangeFormat"*/}
                {/*        value={formData.hhaExchangeFormat}*/}
                {/*        onChange={(e) => onChange("hhaExchangeFormat", e.target.value)}*/}
                {/*        placeholder="Enter HHA eXchange format"*/}
                {/*        className={cn(*/}
                {/* "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",*/}
                {/* fieldsWithErrors.includes("hhaExchangeFormat") && "border-[#e5484d]"*/}
                {/*        )}*/}
                {/*    />*/}
                {/*    {fieldsWithErrors.includes("hhaExchangeFormat") && (*/}
                {/* <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">*/}
                {/*            HHA eXchange format is required.*/}
                {/*        </p>*/}
                {/*    )}*/}
                {/*</div>*/}
            </div>

            {/* Allow custom report? */}
            {/*<div>*/}
            {/*    <YesNoRadio*/}
            {/*        label="Allow custom report?"*/}
            {/*        value={formData.allowCustomReport ? "yes" : "no"}*/}
            {/*        onChange={(v) => onChange("allowCustomReport", v === "yes")}*/}
            {/*    />*/}
            {/*</div>*/}

            {/* Invoice Contact */}
            <div>
                <h3 className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7] mb-4">Invoice Contact</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Name */}
                    <div>
                        <Label htmlFor="invoiceName" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            Name of Agency Contact Person
                        </Label>
                        <Input
                            id="invoiceName"
                            value={formData.invoiceName}
                            onChange={(e) => onChange("invoiceName", e.target.value)}
                            placeholder="Enter name"
                            className={cn(
                                "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                                fieldsWithErrors.includes("invoiceName") && "border-[#e5484d]"
                            )}
                        />
                        {fieldsWithErrors.includes("invoiceName") && (
                            <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                                Name of agency contact person is required.
                            </p>
                        )}
                    </div>

                    {/* Email */}
                    <div>
                        <Label htmlFor="invoiceEmail" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            Email
                        </Label>
                        <Input
                            id="invoiceEmail"
                            type="email"
                            value={formData.invoiceEmail}
                            onChange={(e) => onChange("invoiceEmail", e.target.value)}
                            placeholder="Enter email"
                            className={cn(
                                "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                                fieldsWithErrors.includes("invoiceEmail") && "border-[#e5484d]"
                            )}
                        />
                        {fieldsWithErrors.includes("invoiceEmail") && (
                            <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                                Invoice email is required.
                            </p>
                        )}
                    </div>

                    {/* Fax */}
                    {/*<div>*/}
                    {/* <Label htmlFor="invoiceFax" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">*/}
                    {/*        Fax (some still use fax)*/}
                    {/*    </Label>*/}
                    {/*    <Input*/}
                    {/*        id="invoiceFax"*/}
                    {/*        value={formData.invoiceFax}*/}
                    {/*        onChange={(e) => onChange("invoiceFax", e.target.value)}*/}
                    {/*        placeholder="Enter fax"*/}
                    {/*        className={cn(*/}
                    {/* "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",*/}
                    {/* fieldsWithErrors.includes("invoiceFax") && "border-[#e5484d]"*/}
                    {/*        )}*/}
                    {/*    />*/}
                    {/*</div>*/}

                    {/* Payroll System Integration */}
                    {/*<div>*/}
                    {/*    <Label htmlFor="payrollSystemIntegration"*/}
                    {/* className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">*/}
                    {/*        Payroll System Integration (optional)*/}
                    {/*    </Label>*/}
                    {/*    <Input*/}
                    {/*        id="payrollSystemIntegration"*/}
                    {/*        value={formData.payrollSystemIntegration}*/}
                    {/*        onChange={(e) => onChange("payrollSystemIntegration", e.target.value)}*/}
                    {/*        placeholder="Enter Payroll System Integration"*/}
                    {/*        className={cn(*/}
                    {/* "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",*/}
                    {/* fieldsWithErrors.includes("payrollSystemIntegration") && "border-[#e5484d]"*/}
                    {/*        )}*/}
                    {/*    />*/}
                    {/*    {fieldsWithErrors.includes("payrollSystemIntegration") && (*/}
                    {/* <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">*/}
                    {/*            Payroll System Integration is required.*/}
                    {/*        </p>*/}
                    {/*    )}*/}
                    {/*</div>*/}

                    {/* Quick Books */}
                    {/*<div>*/}
                    {/* <Label htmlFor="quickBooks" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">*/}
                    {/*        Quick Books*/}
                    {/*    </Label>*/}
                    {/*    <Input*/}
                    {/*        id="quickBooks"*/}
                    {/*        value={formData.quickBooks}*/}
                    {/*        onChange={(e) => onChange("quickBooks", e.target.value)}*/}
                    {/*        placeholder="Enter QuickBooks"*/}
                    {/*        className={cn(*/}
                    {/* "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",*/}
                    {/* fieldsWithErrors.includes("quickBooks") && "border-[#e5484d]"*/}
                    {/*        )}*/}
                    {/*    />*/}
                    {/*    {fieldsWithErrors.includes("quickBooks") && (*/}
                    {/* <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">*/}
                    {/*            QuickBooks is required.*/}
                    {/*        </p>*/}
                    {/*    )}*/}
                    {/*</div>*/}

                    {/* ADP */}
                    {/*<div>*/}
                    {/* <Label htmlFor="adp" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">*/}
                    {/*        ADP*/}
                    {/*    </Label>*/}
                    {/*    <Input*/}
                    {/*        id="adp"*/}
                    {/*        value={formData.adp}*/}
                    {/*        onChange={(e) => onChange("adp", e.target.value)}*/}
                    {/*        placeholder="Enter ADP"*/}
                    {/*        className={cn(*/}
                    {/* "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",*/}
                    {/* fieldsWithErrors.includes("adp") && "border-[#e5484d]"*/}
                    {/*        )}*/}
                    {/*    />*/}
                    {/*    {fieldsWithErrors.includes("adp") && (*/}
                    {/* <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">*/}
                    {/*            ADP is required.*/}
                    {/*        </p>*/}
                    {/*    )}*/}
                    {/*</div>*/}

                    {/* Paycheck */}
                    {/*<div>*/}
                    {/* <Label htmlFor="paycheck" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">*/}
                    {/*        Paycheck*/}
                    {/*    </Label>*/}
                    {/*    <Input*/}
                    {/*        id="paycheck"*/}
                    {/*        value={formData.paycheck}*/}
                    {/*        onChange={(e) => onChange("paycheck", e.target.value)}*/}
                    {/*        placeholder="Enter paycheck"*/}
                    {/*        className={cn(*/}
                    {/* "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",*/}
                    {/* fieldsWithErrors.includes("paycheck") && "border-[#e5484d]"*/}
                    {/*        )}*/}
                    {/*    />*/}
                    {/*    {fieldsWithErrors.includes("paycheck") && (*/}
                    {/* <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">*/}
                    {/*            Paycheck is required.*/}
                    {/*        </p>*/}
                    {/*    )}*/}
                    {/*</div>*/}
                </div>
            </div>
        </div>
    );
}
