import React, {useEffect, useState} from "react";
import {Label} from "@/components/ui/label";
import {Upload} from "lucide-react";
import {cn} from "@/lib/utils"


export default function Step8Branding(
    {formData, onChange, fieldsWithErrors, imagesPreview}: any
) {
    const [logoPreview, setLogoPreview] = useState<string | null>(null);
    const [letterheadPreview, setLetterheadPreview] = useState<string | null>(null);

    const predefinedColors = [
        "#D53411",
        "#D5B111",
        "#0EAF52",
        "#115CD5",
        "#11CBD5",
    ];

    const handleFileUpload = (field: "logo" | "letterhead", file: File | null) => {
        onChange(field, file);
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                if (field === "logo") {
                    setLogoPreview(reader.result as string);
                } else {
                    setLetterheadPreview(reader.result as string);
                }
            };
            reader.readAsDataURL(file);
        } else {
            if (field === "logo") {
                setLogoPreview(null);
            } else {
                setLetterheadPreview(null);
            }
        }
    };

    useEffect(() => {
        if (imagesPreview) {
            setLogoPreview(imagesPreview.logo);
            setLetterheadPreview(imagesPreview.letterHead);
        }
    }, [imagesPreview]);

    return (
        <div className="space-y-6 w-[50%]">
            {/* Upload Logo */}
            <div>
                <Label className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7] block">Upload Logo</Label>
                <div
                    className={cn(
                        "border-2 bg-white dark:bg-[#1b232b] border-[#e4e7ea] dark:border-white/10 rounded-[12px] h-[71px] flex items-center justify-center hover:border-[#007679] dark:hover:border-[#7fd3d3] transition-colors cursor-pointer",
                        fieldsWithErrors.includes("logo") && "border-[#e5484d]"
                    )}>
                    <label htmlFor="logo-upload" className="flex items-center gap-2 cursor-pointer">
                        <Upload className="w-5 h-5 text-[#5b636b] dark:text-[#9aa4a8]"/>
                        <span className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">
              {logoPreview ? "Change logo" : "Upload logo here"}
            </span>
                        <input
                            id="logo-upload"
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleFileUpload("logo", e.target.files?.[0] || null)}
                            className="hidden"
                        />
                    </label>
                </div>
                {logoPreview && (
                    <div className="mt-3">
                        <img src={logoPreview} alt="Logo preview" className="h-16 object-contain"/>
                    </div>
                )}
                {fieldsWithErrors.includes("logo") && (
                    <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                        Logo is required.
                    </p>
                )}
            </div>

            {/* Theme */}
            <div>
                <Label className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7] block">Theme</Label>
                <div className="flex items-center gap-3">
                    {predefinedColors.map((color) => (
                        <button
                            key={color}
                            type="button"
                            disabled={true}
                            onClick={() => onChange("themeColor", color)}
                            className={`w-6 h-6 rounded-full transition-all opacity-[0.2] ${
                                formData.themeColor === color ? "ring-2 ring-offset-2 ring-[#007679]" : ""
                            }`}
                            style={{backgroundColor: color}}
                        />
                    ))}
                    <div className="flex items-center gap-2 ml-2">
                        <span className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">Custom</span>
                        <div>
                            <input
                                type="color"
                                disabled={true}
                                value={formData.themeColor}
                                onChange={(e) => onChange("themeColor", e.target.value)}
                                className="w-6 h-6 rounded-full opacity-[0.6]"
                            />
                        </div>
                        <input
                            type="text"
                            value={formData.themeColor}
                            onChange={(e) => onChange("themeColor", e.target.value)}
                            placeholder="#000000"
                            disabled={true}
                            className={cn(
                                "text-[14px] font-mono text-[#10141a] dark:text-[#f4f6f7] bg-white dark:bg-[#1b232b] py-1 px-4 border border-[#e4e7ea] dark:border-white/10 rounded focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-1 focus:ring-[#007679] outline-none w-28",
                                fieldsWithErrors.includes("themeColor") && "border-[#e5484d]"
                            )}
                        />
                        {fieldsWithErrors.includes("themeColor") && (
                            <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                                Theme color is required.
                            </p>
                        )}
                    </div>
                </div>
                <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8] mt-2">Choose preferred theme for the app.</p>
            </div>

            {/* Letterhead / Footer for Reports */}
            <div>
                <Label className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7] block">
                    Letterhead / Footer for Reports
                </Label>
                <div
                    className={cn(
                        "border-2 bg-white dark:bg-[#1b232b] border-[#e4e7ea] dark:border-white/10 rounded-[12px] h-[71px] flex items-center justify-center hover:border-[#007679] dark:hover:border-[#7fd3d3] transition-colors cursor-pointer",
                        fieldsWithErrors.includes("letterhead") && "border-[#e5484d]"
                    )}
                >
                    <label htmlFor="letterhead-upload" className="flex items-center gap-2 pointer-events-none">
                        <Upload className="w-5 h-5 text-[#5b636b] dark:text-[#9aa4a8] opacity-[0.2]"/>
                        <span className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8] opacity-[0.2]">
              {letterheadPreview ? "Change letterhead" : "Upload here"}
            </span>
                        <input
                            id="letterhead-upload"
                            type="file"
                            accept="image/*,.pdf"
                            onChange={(e) => handleFileUpload("letterhead", e.target.files?.[0] || null)}
                            className="hidden"
                            disabled={true}
                        />
                    </label>
                </div>
                {letterheadPreview && (
                    <div className="mt-3">
                        <img src={letterheadPreview} alt="Letterhead preview" className="h-16 object-contain"/>
                    </div>
                )}
                {fieldsWithErrors.includes("letterhead") && (
                    <p className="text-[#b42318] dark:text-[#f8a1a1] mt-1 text-[12px]">
                        Letterhead is required.
                    </p>
                )}
            </div>
        </div>
    );
}