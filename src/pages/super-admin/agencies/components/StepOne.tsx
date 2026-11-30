import {Label} from "@/components/ui/label";
import {Input} from "@/components/ui/input";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import {useEffect, useRef} from "react";
import {cn} from "@/lib/utils";
import {useGooglePlacesAutocomplete} from "@/hooks/useGooglePlacesAutocomplete";

export default function Step1AgencyIdentity({formData, onChange, fieldsWithErrors}: any) {
    const addressInputRef = useRef<HTMLDivElement>(null);
    const {
        suggestions,
        isSearching,
        showSuggestions,
        setShowSuggestions,
        handleInputChange,
        selectSuggestion,
    } = useGooglePlacesAutocomplete();

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (addressInputRef.current && !addressInputRef.current.contains(event.target as Node)) {
                setShowSuggestions(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [setShowSuggestions]);

    const handleSelectAddressSuggestion = async (placeId: string) => {
        const details = await selectSuggestion(placeId);
        if (details) {
            const countyStateValue =
                details.county && details.state
                    ? `${details.county} / ${details.state}`
                    : details.county || details.state;
            onChange("primaryAddress", details.formattedAddress);
            onChange("county_or_state", countyStateValue);
            onChange("zipCode", details.zipCode);
        }
    };
    const mainPhone = formData.mainPhone ?? "";
    const mainPhoneError = fieldsWithErrors.includes("mainPhone") || Boolean(mainPhone && !/^\d{10}$/.test(mainPhone));

    return (
        <div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Agency Name */}
                <div>
                    <Label htmlFor="agencyName" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        Agency Name
                    </Label>
                    <Input
                        id="agencyName"
                        value={formData.agencyName}
                        onChange={(e) => onChange("agencyName", e.target.value)}
                        placeholder="Enter agency name"
                        className={cn(
                            "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                            fieldsWithErrors.includes("agencyName") && "border-[#e5484d]"
                        )}
                    />
                    {fieldsWithErrors.includes("agencyName") && (
                        <p className="text-[#b42318] dark:text-[#f8a1a1] text-sm mt-1">
                            Agency name is required.
                        </p>
                    )}
                </div>

                {/* Legal Business Name */}
                <div>
                    <Label htmlFor="legalBusinessName" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        Legal Business Name (if different)
                    </Label>
                    <Input
                        id="legalBusinessName"
                        value={formData.legalBusinessName}
                        onChange={(e) => onChange("legalBusinessName", e.target.value)}
                        placeholder="Enter legal business name"
                        className="h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]"
                    />
                </div>

                {/* DBA */}
                <div>
                    <Label htmlFor="dba" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        DBA (Doing Business As)
                    </Label>
                    <Input
                        id="dba"
                        value={formData.dba}
                        onChange={(e) => onChange("dba", e.target.value)}
                        placeholder="Enter DBA"
                        className="h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]"
                    />
                </div>

                {/* Agency Type */}
                <div>
                    <Label htmlFor="agencyType" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        Agency Type
                    </Label>
                    <Select
                        required
                        value={formData.agencyType}
                        onValueChange={(value) => onChange("agencyType", value)}
                    >
                        <SelectTrigger className={cn(
                            "w-full h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                            fieldsWithErrors.includes("agencyType") && "border-[#e5484d]"
                        )}>
                            <SelectValue placeholder="Select agency type"/>
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="provider">Provider Agency</SelectItem>
                            <SelectItem value="support_coordination">Support Coordination Agency</SelectItem>
                            <SelectItem value="others">Others</SelectItem>
                        </SelectContent>
                    </Select>
                    {fieldsWithErrors.includes("agencyType") && (
                        <p className="text-[#b42318] dark:text-[#f8a1a1] text-sm mt-1">
                            Agency type is required.
                        </p>
                    )}
                </div>

                {/* Time zone: fixed, every agency runs on Eastern time */}
                <div>
                    <Label htmlFor="agencyTimezone" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        Time zone
                    </Label>
                    <Input
                        id="agencyTimezone"
                        value="Eastern Time (New York)"
                        readOnly
                        aria-describedby="agency-timezone-help"
                        className="h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 bg-[#f8f9fa] dark:bg-white/5 text-[#10141a] dark:text-[#f4f6f7]"
                    />
                    <p id="agency-timezone-help" className="mt-1 text-xs text-[#5b636b] dark:text-[#9aa4a8]">
                        CareOnboard runs on Eastern Time for every agency.
                    </p>
                </div>

                {/* NPI Number */}
                <div>
                    <Label htmlFor="npi" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        NPI Number (if applicable)
                    </Label>
                    <Input
                        id="npi"
                        value={formData.npi}
                        onChange={(e) => onChange("npi", e.target.value)}
                        placeholder="Enter NPI"
                        className="h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]"
                    />
                </div>

                {/* Provider ID */}
                <div>
                    <Label htmlFor="providerId" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        Provider ID
                    </Label>
                    <Input
                        id="providerId"
                        value={formData.providerId}
                        onChange={(e) => onChange("providerId", e.target.value)}
                        placeholder="Enter provider ID"
                        className="h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]"
                    />
                </div>

                {/* Medicaid/CDD Provider ID */}
                <div>
                    <Label htmlFor="medicaidProviderId" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        Medicaid/CDD Provider ID
                    </Label>
                    <Input
                        id="medicaidProviderId"
                        value={formData.medicaidProviderId}
                        onChange={(e) => onChange("medicaidProviderId", e.target.value)}
                        placeholder="Enter DDD ID"
                        className="h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]"
                    />
                </div>
            </div>
            <div className={"mt-10"}>
                <div className="mt-2 mb-6">
                    <p className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                        2. Contact Information
                    </p>
                    <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8] mt-1">
                        Used for communication, verification, and notifications.
                    </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Primary Agency Address */}
                    <div>
                        <Label htmlFor="primaryAddress" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            Primary Agency Address
                        </Label>
                        <div className="relative" ref={addressInputRef}>
                            <Input
                                id="primaryAddress"
                                value={formData.primaryAddress}
                                onChange={(e) => {
                                    onChange("primaryAddress", e.target.value);
                                    handleInputChange(e.target.value);
                                }}
                                onFocus={() => {
                                    if (suggestions.length > 0) {
                                        setShowSuggestions(true);
                                    }
                                }}
                                placeholder="Enter primary address"
                                className={cn(
                                    "h-[44px] rounded-[12px] border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#1b232b] focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                                    fieldsWithErrors.includes("primaryAddress") && "border-[#e5484d]"
                                )}
                            />
                            {showSuggestions && suggestions.length > 0 && (
                                <div className="absolute z-50 w-full mt-1 bg-white dark:bg-[#1b232b] border border-[#e4e7ea] dark:border-white/10 rounded-md shadow-lg max-h-[200px] overflow-y-auto">
                                    {isSearching && (
                                        <div className="px-4 py-3 text-sm text-[#5b636b] dark:text-[#9aa4a8] flex items-center gap-2">
                                            <div className="h-4 w-4 animate-spin rounded-full border-2 border-solid border-[#007679] dark:border-[#7fd3d3] border-r-transparent" />
                                            Searching...
                                        </div>
                                    )}
                                    {!isSearching &&
                                        suggestions.map((suggestion) => (
                                            <div
                                                key={suggestion.placeId}
                                                onClick={() => handleSelectAddressSuggestion(suggestion.placeId)}
                                                className="px-4 py-3 text-sm text-[#10141a] dark:text-[#f4f6f7] hover:bg-[#f8f9fa] dark:hover:bg-white/5 cursor-pointer border-b border-[#e4e7ea] dark:border-white/10 last:border-b-0 transition-colors"
                                            >
                                                <span className="line-clamp-2">
                                                    {suggestion.description}
                                                </span>
                                            </div>
                                        ))}
                                </div>
                            )}
                        </div>
                        {fieldsWithErrors.includes("primaryAddress") && (
                            <p className="text-[#b42318] dark:text-[#f8a1a1] text-sm mt-1">
                                Primary address is required.
                            </p>
                        )}
                    </div>

                    {/* County / State */}
                    <div>
                        <Label htmlFor="county_or_state" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            County / State
                        </Label>
                        <Input
                            id="county_or_state"
                            value={formData.county_or_state}
                            onChange={(e) => onChange("county_or_state", e.target.value)}
                            placeholder="Enter County / State"
                            className={cn(
                                "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                                fieldsWithErrors.includes("county_or_state") && "border-[#e5484d]"
                            )}
                        />
                        {fieldsWithErrors.includes("county_or_state") && (
                            <p className="text-[#b42318] dark:text-[#f8a1a1] text-sm mt-1">
                                County/State is required.
                            </p>
                        )}
                    </div>

                    {/* Zip Code */}
                    <div>
                        <Label htmlFor="zipCode" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            Zip Code
                        </Label>
                        <Input
                            id="zipCode"
                            value={formData.zipCode}
                            onChange={(e) => onChange("zipCode", e.target.value)}
                            placeholder="Enter Zip Code"
                            className={cn(
                                "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                                fieldsWithErrors.includes("zipCode") && "border-[#e5484d]"
                            )}
                        />
                        {fieldsWithErrors.includes("zipCode") && (
                            <p className="text-[#b42318] dark:text-[#f8a1a1] text-sm mt-1">
                                Zip code is required.
                            </p>
                        )}
                    </div>

                    {/* Main Phone Number */}
                    <div>
                        <Label htmlFor="mainPhone" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            Main Phone Number
                        </Label>
                        <div className={cn("flex h-[44px] overflow-hidden rounded-[8px] border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] focus-within:border-[#007679] dark:focus-within:border-[#7fd3d3] focus-within:ring-1 focus-within:ring-[#007679]", mainPhoneError && "border-[#e5484d]")}><span aria-hidden="true" className="flex items-center border-r border-[#e4e7ea] dark:border-white/10 bg-muted px-3 text-sm font-medium text-muted-foreground">+1</span><Input id="mainPhone" type="tel" inputMode="numeric" autoComplete="tel" maxLength={10} value={mainPhone} aria-invalid={mainPhoneError} aria-describedby={mainPhoneError ? "mainPhone-error" : "mainPhone-help"} onChange={(e) => { if (/^\d{0,10}$/.test(e.target.value)) onChange("mainPhone", e.target.value); }} onPaste={(event) => { const pasted = event.clipboardData.getData("text"); if (!/^\d{0,10}$/.test(pasted) || mainPhone.length + pasted.length > 10) { event.preventDefault(); return; } event.preventDefault(); onChange("mainPhone", `${mainPhone}${pasted}`); }} placeholder="5125550123" className="h-full rounded-none border-0 focus-visible:ring-0" /></div>
                        <p id="mainPhone-help" className="mt-1 text-xs text-[#5b636b] dark:text-[#9aa4a8]">Enter a U.S. ten-digit phone number. +1 is added automatically.</p>
                        {mainPhoneError && <p id="mainPhone-error" role="alert" className="text-[#b42318] dark:text-[#f8a1a1] text-sm mt-1">Enter a valid US ten-digit company phone number.</p>}
                    </div>

                    {/* Support/Office Email */}
                    <div>
                        <Label htmlFor="supportEmail" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            Support/Office Email
                        </Label>
                        <Input
                            id="supportEmail"
                            type="email"
                            value={formData.supportEmail}
                            onChange={(e) => onChange("supportEmail", e.target.value)}
                            placeholder="Enter Support/Office Email"
                            className={cn(
                                "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                                fieldsWithErrors.includes("supportEmail") && "border-[#e5484d]"
                            )}
                        />
                        {fieldsWithErrors.includes("supportEmail") && (
                            <p className="text-[#b42318] dark:text-[#f8a1a1] text-sm mt-1">
                                Support email is required and must be valid.
                            </p>
                        )}
                    </div>

                    {/* Website URL (optional) */}
                    <div>
                        <Label htmlFor="websiteUrl" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            Website URL (optional)
                        </Label>
                        <Input
                            id="websiteUrl"
                            value={formData.websiteUrl}
                            onChange={(e) => onChange("websiteUrl", e.target.value)}
                            placeholder="Enter Website URL"
                            className="h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
