import React, {useState} from "react";
import {useToast} from "@/hooks/use-toast";
import {Label} from "@/components/ui/label";
import {Input} from "@/components/ui/input";
import {Eye, EyeOff, RefreshCw, ChevronDown, Check, X} from "lucide-react";
import {Popover, PopoverContent, PopoverTrigger} from "@/components/ui/popover";

import { cn } from "@/lib/utils";

interface Step3LeadershipProps {
  formData: any;
  onChange: (key: any, value: any) => void;
  services: {name: string; code: string; program?: string}[];
  fieldsWithErrors: string[];
}

export default function Step3Leadership({formData, onChange, services = [], fieldsWithErrors = []}: Step3LeadershipProps) {
    const [showPassword, setShowPassword] = useState(false);
    const [isServicesOpen, setIsServicesOpen] = useState(false);
    const [isClientTypesOpen, setIsClientTypesOpen] = useState(false);
    const {toast} = useToast();

    const generatePassword = () => {
        const length = 12;
        const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
        let password = "";
        for (let i = 0; i < length; i++) {
            password += charset.charAt(Math.floor(Math.random() * charset.length));
        }
        onChange("userPassword", password);
        setShowPassword(true);
        toast({
            title: "Password Generated",
            description: "A secure password has been generated",
        });
    };

    const toggleService = (serviceName: string) => {
        const currentServices = formData.services || [];
        const newServices = currentServices.includes(serviceName)
            ? currentServices.filter((s: string) => s !== serviceName)
            : [...currentServices, serviceName];
        onChange("services", newServices);
    };

    const CLIENT_TYPE_OPTIONS: { value: "ddd" | "hha" | "sc"; label: string }[] = [
        { value: "ddd", label: "DDD" },
        { value: "hha", label: "HHA" },
        { value: "sc", label: "Support Coordination" },
    ];

    // A service's effective program; services default to "ddd" on the backend,
    // so treat any service missing `program` as DDD rather than hiding it.
    const serviceProgram = (service: { program?: string }): "ddd" | "hha" | "sc" =>
        (service.program === "sc" ? "sc" : service.program === "hha" ? "hha" : "ddd");

    const selectedClientTypes: ("ddd" | "hha" | "sc")[] = formData.supportedClientTypes || [];

    // Services available for selection depend on the supported client types.
    // No client type selected -> no services to choose; once chosen, show only
    // services for those programs.
    const visibleServices =
        selectedClientTypes.length > 0
            ? services.filter((s) => selectedClientTypes.includes(serviceProgram(s)))
            : [];

    const toggleClientType = (clientType: "ddd" | "hha" | "sc") => {
        const currentTypes: ("ddd" | "hha" | "sc")[] = formData.supportedClientTypes || [];
        const newTypes = currentTypes.includes(clientType)
            ? currentTypes.filter((t) => t !== clientType)
            : [...currentTypes, clientType];
        onChange("supportedClientTypes", newTypes);

        // Keep the Services selection consistent: drop any selected service whose
        // program is no longer among the supported client types.
        if (newTypes.length > 0) {
            const currentServices: string[] = formData.services || [];
            const prunedServices = currentServices.filter((name) => {
                const svc = services.find((s) => s.name === name);
                if (!svc) return true; // unknown service — leave the selection as-is
                return newTypes.includes(serviceProgram(svc));
            });
            if (prunedServices.length !== currentServices.length) {
                onChange("services", prunedServices);
            }
        }
    };

    return (
        <div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* User Name */}
                <div>
                    <Label htmlFor="userName" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        User Name
                    </Label>
                    <Input
                        id="userName"
                        value={formData.userName}
                        onChange={(e) => onChange("userName", e.target.value)}
                        placeholder="Enter user name"
                        className={cn(
                            "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                            fieldsWithErrors.includes("userName") && "border-[#e5484d]"
                        )}
                    />
                    {fieldsWithErrors.includes("userName") && (
                        <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                            User name is required.
                        </p>
                    )}
                </div>

                {/* Phone Number */}
                <div>
                    <Label htmlFor="userPhone" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        Phone Number
                    </Label>
                    <Input
                        id="userPhone"
                        value={formData.userPhone}
                        onChange={(e) => onChange("userPhone", e.target.value)}
                        placeholder="Enter Phone Number"
                        className={cn(
                            "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                            fieldsWithErrors.includes("userPhone") && "border-[#e5484d]"
                        )}
                    />
                    {fieldsWithErrors.includes("userPhone") && (
                        <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                            Phone number is required.
                        </p>
                    )}
                </div>

                {/* Email Address */}
                <div>
                    <Label htmlFor="userEmail" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        Email Address
                    </Label>
                    <Input
                        id="userEmail"
                        type="email"
                        value={formData.userEmail}
                        onChange={(e) => onChange("userEmail", e.target.value)}
                        placeholder="Enter email"
                        className={cn(
                            "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                            fieldsWithErrors.includes("userEmail") && "border-[#e5484d]"
                        )}
                    />
                    {fieldsWithErrors.includes("userEmail") && (
                        <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                            Email is required.
                        </p>
                    )}
                </div>

                {/* Generate Password */}
                <div>
                    <div className="flex items-center justify-between mb-2">
                        <Label htmlFor="userPassword" className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            Generate password
                        </Label>
                        <button
                            type="button"
                            onClick={generatePassword}
                            className="flex items-center gap-2 text-[#007679] dark:text-[#7fd3d3] hover:text-[#007679] dark:hover:text-[#7fd3d3] transition-colors"
                        >
                            <RefreshCw className="w-4 h-4"/>
                        </button>
                    </div>
                    <div className="relative">
                        <Input
                            id="userPassword"
                            type={showPassword ? "text" : "password"}
                            value={formData.userPassword}
                            onChange={(e) => onChange("userPassword", e.target.value)}
                            placeholder="Generated password"
                            className={cn(
                                "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679] pr-10",
                                fieldsWithErrors.includes("userPassword") && "border-[#e5484d]"
                            )}
                        />
                        {fieldsWithErrors.includes("userPassword") && (
                            <p className="text-[#b42318] dark:text-[#f8a1a1] text-sm mt-1">
                                Password is required.
                            </p>
                        )}
                        <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5b636b] dark:text-[#9aa4a8] hover:text-[#10141a] dark:hover:text-[#f4f6f7]"
                        >
                            {showPassword ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
                        </button>
                    </div>
                </div>
            </div>
            <div className="mt-8">
                <div className="mt-2">
                    <p className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                        4. Service Configuration
                    </p>
                    <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8] mt-1">
                        Used to auto-populate billing, scheduling, and EVV rules.
                    </p>
                </div>
                <div className="space-y-6 mt-6">
                    {/* Supported Client Types (DDD / HHA / Both) */}
                    <div className="flex flex-col gap-[4px] w-full max-w-[350px]">
                        <Label className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            Supported Client Types
                        </Label>

                        <Popover open={isClientTypesOpen} onOpenChange={setIsClientTypesOpen}>
                            <PopoverTrigger asChild>
                                <button
                                    className={cn(
                                        "flex items-center justify-between h-[44px] w-full rounded-[12px] border border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#1b232b] px-[16px] hover:bg-[#f4f6f7] dark:hover:bg-white/5 transition-colors",
                                        fieldsWithErrors.includes("supportedClientTypes") && "border-[#e5484d]"
                                    )}
                                >
                                    <span className="text-[14px] font-normal text-[#4b535b] dark:text-[#9aa4a8]">
                                        {formData.supportedClientTypes && formData.supportedClientTypes.length > 0
                                            ? formData.supportedClientTypes.length === CLIENT_TYPE_OPTIONS.length
                                                ? "Both (DDD & HHA)"
                                                : CLIENT_TYPE_OPTIONS
                                                      .filter((o) => formData.supportedClientTypes.includes(o.value))
                                                      .map((o) => o.label)
                                                      .join(", ")
                                            : "Select Client Types"}
                                    </span>
                                    <ChevronDown className="w-5 h-5 text-[#10141a] dark:text-[#f4f6f7]" />
                                </button>
                            </PopoverTrigger>
                            <PopoverContent
                                className="w-[var(--radix-popover-trigger-width)] bg-white dark:bg-[#1b232b] border border-[#dcdfe2] dark:border-white/15 rounded-[12px] p-0 shadow-lg"
                                align="start"
                            >
                                <div className="flex flex-col max-h-[300px]">
                                    {/* Header */}
                                    <div className="px-[20px] pt-[12px] pb-0 shrink-0">
                                        <p className="text-[12px] font-medium leading-[normal] text-[#5b636b] dark:text-[#9aa4a8]">
                                            Select client types
                                        </p>
                                    </div>

                                    {/* Options */}
                                    <div className="flex flex-col mt-[8px] overflow-y-auto">
                                        {CLIENT_TYPE_OPTIONS.map((option) => {
                                            const isSelected = formData.supportedClientTypes?.includes(option.value) || false;
                                            return (
                                                <button
                                                    key={option.value}
                                                    onClick={() => toggleClientType(option.value)}
                                                    className={`flex items-center justify-between px-[20px] py-[12px] hover:bg-[#f4f6f7] dark:hover:bg-white/5 transition-colors ${
                                                        isSelected ? "bg-[#e3e8f0] dark:bg-[#3e63dd]/15" : ""
                                                    }`}
                                                >
                                                    <span
                                                        className={`text-[14px] leading-[1.4] ${
                                                            isSelected
                                                                ? "font-semibold text-[#007679] dark:text-[#7fd3d3]"
                                                                : "font-normal text-[#5b636b] dark:text-[#9aa4a8]"
                                                        }`}
                                                    >
                                                        {option.label}
                                                    </span>
                                                    {isSelected && (
                                                        <Check className="w-5 h-5 text-[#007679] dark:text-[#7fd3d3]" />
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </PopoverContent>
                        </Popover>

                        {fieldsWithErrors.includes("supportedClientTypes") && (
                            <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                                Supported client types are required.
                            </p>
                        )}
                    </div>
                    {/* Selected Client Type Badges */}
                    {formData.supportedClientTypes && formData.supportedClientTypes.length > 0 && (
                        <div className="flex flex-wrap gap-[8px] w-full">
                            {CLIENT_TYPE_OPTIONS
                                .filter((option) => formData.supportedClientTypes.includes(option.value))
                                .map((option) => (
                                    <div
                                        key={option.value}
                                        className="group flex items-center gap-[6px] px-[10px] py-[6px] rounded-[6px] bg-[#003839] dark:bg-[#0f7e7d] border-[0.5px] border-[#dcdfe2] dark:border-white/15 hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] transition-colors"
                                    >
                                        <span className="text-[14px] font-medium leading-[1.4] text-white">
                                            {option.label}
                                        </span>
                                        <button
                                            onClick={() => toggleClientType(option.value)}
                                            className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center hover:bg-white/20 rounded-full p-0.5"
                                            aria-label={`Remove ${option.label}`}
                                        >
                                            <X className="w-3.5 h-3.5 text-white" />
                                        </button>
                                    </div>
                                ))}
                        </div>
                    )}
                    <div className="flex flex-col gap-[4px] w-full max-w-[350px]">
                        <Label className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            Select Services
                        </Label>
                        
                        <Popover open={isServicesOpen} onOpenChange={setIsServicesOpen}>
                            <PopoverTrigger asChild>
                                <button
                                    className={cn(
                                        "flex items-center justify-between h-[44px] w-full rounded-[12px] border border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#1b232b] px-[16px] hover:bg-[#f4f6f7] dark:hover:bg-white/5 transition-colors",
                                        fieldsWithErrors.includes("services") && "border-[#e5484d]"
                                    )}
                                >
                                    <span className="text-[14px] font-normal text-[#4b535b] dark:text-[#9aa4a8]">
                                        {formData.services && formData.services.length > 0
                                            ? `${formData.services.length} selected`
                                            : "Select Services"}
                                    </span>
                                    <ChevronDown className="w-5 h-5 text-[#10141a] dark:text-[#f4f6f7]" />
                                </button>
                            </PopoverTrigger>
                            <PopoverContent
                                className="w-[var(--radix-popover-trigger-width)] bg-white dark:bg-[#1b232b] border border-[#dcdfe2] dark:border-white/15 rounded-[12px] p-0 shadow-lg"
                                align="start"
                            >
                                <div className="flex flex-col max-h-[300px]">
                                    {/* Header */}
                                    <div className="px-[20px] pt-[12px] pb-0 shrink-0">
                                        <p className="text-[12px] font-medium leading-[normal] text-[#5b636b] dark:text-[#9aa4a8]">
                                            Select services
                                        </p>
                                    </div>

                                    {/* Options - Scrollable */}
                                    <div className="flex flex-col mt-[8px] overflow-y-auto">
                                        {visibleServices.length === 0 && (
                                            <p className="px-[20px] py-[12px] text-[14px] font-normal text-[#5b636b] dark:text-[#9aa4a8]">
                                                {selectedClientTypes.length > 0
                                                    ? "No services available for the selected client types."
                                                    : "Select supported client types first."}
                                            </p>
                                        )}
                                        {visibleServices.map((service) => {
                                            const isSelected = formData.services?.includes(service.name) || false;
                                            return (
                                                <button
                                                    key={service.code}
                                                    onClick={() => toggleService(service.name)}
                                                    className={`flex items-center justify-between px-[20px] py-[12px] hover:bg-[#f4f6f7] dark:hover:bg-white/5 transition-colors ${
                                                        isSelected ? "bg-[#e3e8f0] dark:bg-[#3e63dd]/15" : ""
                                                    }`}
                                                >
                                                    <span
                                                        className={`text-[14px] leading-[1.4] ${
                                                            isSelected
                                                                ? "font-semibold text-[#007679] dark:text-[#7fd3d3]"
                                                                : "font-normal text-[#5b636b] dark:text-[#9aa4a8]"
                                                        }`}
                                                    >
                                                        {service.name}
                                                    </span>
                                                    {isSelected && (
                                                        <Check className="w-5 h-5 text-[#007679] dark:text-[#7fd3d3]" />
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </PopoverContent>
                        </Popover>
                        
                        {fieldsWithErrors.includes("services") && (
                            <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                                Services are required.
                            </p>
                        )}

                    </div>
                    {/* Selected Services Badges */}
                    {formData.services && formData.services.length > 0 && (
                        <div className="flex flex-wrap gap-[8px] w-full">
                            {formData.services.map((serviceName: string) => (
                                <div
                                    key={serviceName}
                                    className="group flex items-center gap-[6px] px-[10px] py-[6px] rounded-[6px] bg-[#003839] dark:bg-[#0f7e7d] border-[0.5px] border-[#dcdfe2] dark:border-white/15 hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] transition-colors"
                                >
                                    <span className="text-[14px] font-medium leading-[1.4] text-white">
                                        {serviceName}
                                    </span>
                                    <button
                                        onClick={() => toggleService(serviceName)}
                                        className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center hover:bg-white/20 rounded-full p-0.5"
                                        aria-label={`Remove ${serviceName}`}
                                    >
                                        <X className="w-3.5 h-3.5 text-white" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}