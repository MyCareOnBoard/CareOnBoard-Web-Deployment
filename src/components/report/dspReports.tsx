import React, {useState, useMemo, useEffect} from "react";
import {Input} from "@/components/ui/input";
import {Button} from "@/components/ui/button";
import {Search, X, FileText, ExternalLink, Loader2, ArrowLeft} from "lucide-react";
import {Skeleton} from "@/components/ui/skeleton";
import CustomDatePicker from "@/components/ui/datePicker";
import {cn} from "@/lib/utils";
import {useAuth} from "@/utils/auth";
import {UserType} from "@/utils/auth/types";
import {useLocation, useNavigate} from "react-router";
import {Routes} from "@/routes/constants";
import {
    useGetDSPsReportQuery,
    useGetSuperAdminDSPsReportQuery,
    useGetDSPDocumentsQuery,
    DSPReport as DSPReportType,
    DSPDocument
} from "@/lib/api/reports";

export default function DSPReport() {
    const {user} = useAuth();
    const navigate = useNavigate();
    const isSuperAdmin = user?.userType === UserType.SUPER_ADMIN;

    const { state: locationState } = useLocation();

    const [dates, setDates] = useState<{
        startDate: Date | null;
        endDate: Date | null;
    }>({
        startDate: null,
        endDate: null
    });

    const [searchQuery, setSearchQuery] = useState<string>("");
    const [selectedDSP, setSelectedDSP] = useState<DSPReportType | null>(null);
    const [showDocumentsModal, setShowDocumentsModal] = useState<boolean>(false);
    const [status, setStatus] = useState<"active" | "inactive" | "all">("all");

    const handleDateSelect = (
        name: string,
        value: Date | null
    ) => {
        setDates((prev) => ({
            ...prev,
            [name]: value
        }));
    };

    const filters = useMemo(() => ({
        status,
        startDate: dates.startDate?.toISOString().slice(0, 10),
        endDate: dates.endDate?.toISOString().slice(0, 10),
        isLifetime: false
    }), [status, dates.startDate, dates.endDate]);

    const { data: agencyData, isLoading: agencyLoading } = useGetDSPsReportQuery(filters, {
        skip: isSuperAdmin
    });
    
    const { data: superAdminData, isLoading: superAdminLoading } = useGetSuperAdminDSPsReportQuery(filters, {
        skip: !isSuperAdmin
    });

    const data = isSuperAdmin ? superAdminData : agencyData;
    const isLoading = isSuperAdmin ? superAdminLoading : agencyLoading;

    const { data: documentsData, isLoading: documentsLoading } = useGetDSPDocumentsQuery(
        selectedDSP?.id || "",
        { skip: !selectedDSP }
    );

    const filteredDSPs = useMemo(() => {
        if (!data?.data) return [];
        
        return data.data.filter(dsp => 
            dsp.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
            dsp.email.toLowerCase().includes(searchQuery.toLowerCase())
        );
    }, [data?.data, searchQuery]);

    const handleDSPClick = (dsp: DSPReportType) => {
        setSelectedDSP(dsp);
        setShowDocumentsModal(true);
    };

    const handleDocumentClick = (fileUrl: string) => {
        window.open(fileUrl, "_blank");
    };

    const APPLICANT_DOCUMENT_LABELS: Record<string, any> = {
        "photo-id": "Photo ID (Driver's License, State ID, Passport)",
        "social-security-card": "Social Security Card",
        diploma: "School Diploma Certificate",
        certifications: "Extra Certificates",
        "hepatitis-b-vaccination": "Hepatitis B vaccination series documents",
        "hepatitis-b-immunity": "Hepatitis B immunity (titer result)",
        "tb-test": "TB test result",
        "i9-form": "I-9 Form",
        "w4-form": "W-4 Form",
    };

    useEffect(() => {
        if (locationState) {
            if (!locationState.isLifetime) {
                setDates({
                    startDate: locationState.startDate ? new Date(locationState.startDate) : null,
                    endDate: locationState.endDate ? new Date(locationState.endDate) : null,
                })
            }
        }
    }, [locationState]);

    return (
        <div className="min-h-[calc(100vh-200px)] flex flex-col">
            <div className={"mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#eceef0] pb-6 dark:border-white/10"}>
                <div className="flex items-center gap-4">
                    <Button
                        onClick={() => navigate(isSuperAdmin ? Routes.superAdmin.reports.index : Routes.agency.reports.index)}
                        variant="ghost"
                        aria-label="Back to reports"
                        className="h-12 w-12 shrink-0 rounded-full border border-[#dcdfe2] p-0 text-[#10141a] hover:bg-[#f4f6f7] dark:border-white/15 dark:text-[#f4f6f7] dark:hover:bg-white/5"
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <h1 className="text-[28px] font-medium leading-tight text-[#10141a] dark:text-[#f4f6f7]">
                        Report
                    </h1>
                </div>
                <div className={"flex gap-4"}>
                    <CustomDatePicker
                        placeholder={"Select start date"}
                        date={dates.startDate}
                        setDate={(e) => handleDateSelect("startDate", e)}
                    />
                    <CustomDatePicker
                        placeholder={"Select end date"}
                        date={dates.endDate}
                        setDate={(e) => handleDateSelect("endDate", e)}
                    />
                    <Button
                        className="h-10 rounded-[10px] bg-[#003839] dark:bg-[#0f7e7d] text-white"
                    >
                        Generate
                    </Button>
                </div>
            </div>
            <div className={"flex flex-1 flex-col rounded-[16px] border border-[#e4e7ea] bg-white p-4 dark:border-white/10 dark:bg-[#1b232b]"}>
                <div className={"flex items-center justify-between"}>
                    <div>
                        <h4 className={"text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]"}>DSPs Report</h4>
                        <p className={"text-[#5b636b] dark:text-[#9aa4a8]"}>Report For DSPs</p>
                    </div>
                    <div className={"flex items-center gap-4"}>
                        <div className="relative w-[240px] animate-in fade-in slide-in-from-right-2 duration-300">
                            <Search
                                className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-[#5b636b] dark:text-[#9aa4a8] pointer-events-none z-10"/>
                            <Input
                                type="text"
                                placeholder="Search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-10 pr-10 h-10 rounded-[10px] border border-[#dcdfe2] bg-white dark:border-white/15 dark:bg-[#151c22] focus-visible:ring-1 focus-visible:ring-[#007679] focus-visible:ring-offset-0"
                            />
                        </div>
                        <Button
                            className={cn("h-10 rounded-[10px] w-[80px]",
                                status === "all"
                                    ? "bg-[#003839] dark:bg-[#0f7e7d] text-white"
                                    : "bg-transparent border border-[#dcdfe2] dark:border-white/15 text-[#5b636b] dark:text-[#9aa4a8] hover:bg-[#e4e7ea] dark:hover:bg-white/10"
                            )}
                            onClick={() => setStatus("all")}
                        >
                            All
                        </Button>
                        <Button
                            className={cn(
                                "h-10 rounded-[10px] w-[80px]",
                                status === "active"
                                    ? "bg-[#003839] dark:bg-[#0f7e7d] text-white"
                                    : "bg-transparent border border-[#dcdfe2] dark:border-white/15 text-[#5b636b] dark:text-[#9aa4a8] hover:bg-[#e4e7ea] dark:hover:bg-white/10"
                            )}
                            onClick={() => setStatus("active")}
                        >
                            Active
                        </Button>
                        <Button
                            className={cn(
                                "h-10 rounded-[10px] w-[80px]",
                                status === "inactive"
                                    ? "bg-[#003839] dark:bg-[#0f7e7d] text-white"
                                    : "bg-transparent border border-[#dcdfe2] dark:border-white/15 text-[#5b636b] dark:text-[#9aa4a8] hover:bg-[#e4e7ea] dark:hover:bg-white/10"
                            )}
                            onClick={() => setStatus("inactive")}
                        >
                            Inactive
                        </Button>
                    </div>
                </div>

                <div className="flex-1 mt-6 overflow-auto">
                    {isLoading ? (
                        <div className="space-y-4">
                            {Array.from({ length: 5 }).map((_, i) => (
                                <div key={i} className="flex justify-between rounded-lg p-4">
                                    <div className="flex gap-4">
                                        <Skeleton className="w-12 h-12 rounded-[8px] flex-shrink-0" />
                                        <div className="space-y-2">
                                            <Skeleton className="h-4 w-32" />
                                            <Skeleton className="h-3 w-24" />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Skeleton className="h-3 w-16" />
                                        <Skeleton className="h-4 w-20" />
                                    </div>
                                    <Skeleton className="h-8 w-24 rounded-[10px]" />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {filteredDSPs.length > 0 ? (
                                filteredDSPs.map((dsp) => (
                                    <div
                                        key={dsp.id}
                                        className="flex justify-between gap-4 bg-white dark:bg-[#1b232b] rounded-[12px] border border-[#e4e7ea] dark:border-white/10 items-center p-4 cursor-pointer hover:bg-[#f8f9fa] dark:hover:bg-white/5 transition-colors"
                                        onClick={() => handleDSPClick(dsp)}
                                    >
                                        <div className={"flex gap-4 items-center"}>
                                            <div className="w-[52.5px] h-[60px] rounded-[8px] overflow-hidden flex-shrink-0">
                                                <div className="w-full h-full flex items-center justify-center bg-[#003839] dark:bg-[#0f7e7d] text-white rounded-[8px]">
                                                    {dsp.fullName.charAt(0).toUpperCase()}
                                                </div>
                                            </div>
                                            <div>
                                                <p className="text-[16px] font-semibold leading-[1.6] text-[#10141a] dark:text-[#f4f6f7]">
                                                    {dsp.fullName}
                                                </p>
                                                <p className="text-[12px] text-[#5b636b] dark:text-[#9aa4a8]">
                                                    {dsp.email}
                                                </p>
                                            </div>
                                        </div>

                                        <div className={cn(
                                            "rounded-[10px] px-4 py-2",
                                            dsp.status === "active" 
                                                ? "bg-[#e6f6ec] dark:bg-[#30a46c]/15"
                                                : "bg-[#fde8e6] dark:bg-[#ef4444]/15"
                                        )}>
                                            <p className={cn(
                                                "text-[12px] font-semibold",
                                                dsp.status === "active" ? "text-[#1a7f37] dark:text-[#7ee2a8]" : "text-[#b42318] dark:text-[#f8a1a1]"
                                            )}>
                                                {dsp.status === "active" ? "Active" : "Inactive"}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-[14px] font-medium text-[#5b636b] dark:text-[#9aa4a8] mb-0">
                                                Role
                                            </p>
                                            <p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                {dsp.role}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-[14px] font-medium text-[#5b636b] dark:text-[#9aa4a8] mb-0">
                                                Documents
                                            </p>
                                            <p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                {dsp.documentCount}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-[14px] font-medium text-[#5b636b] dark:text-[#9aa4a8] mb-0">
                                                Account Created
                                            </p>
                                            <p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                {dsp.createdAt ? new Date(dsp.createdAt).toLocaleDateString() : "N/A"}
                                            </p>
                                        </div>

                                        {isSuperAdmin && (
                                            <div>
                                                <p className="text-[14px] font-medium text-[#5b636b] dark:text-[#9aa4a8] mb-0">
                                                    Agency
                                                </p>
                                                <p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                    {(dsp as any).agencyName || "N/A"}
                                                </p>
                                            </div>
                                        )}

                                        <div className="flex items-center gap-2 flex-shrink-0">
                                            <Button
                                                className="bg-[#003839] dark:bg-[#0f7e7d] border border-[#007679] dark:border-[#7fd3d3] text-white hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] rounded-[10px] px-4 py-2 text-[12px] font-semibold h-auto min-w-[84px]"
                                            >
                                                View Documents
                                            </Button>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="flex items-center justify-center py-20">
                                    <p className="text-[16px] text-[#5b636b] dark:text-[#9aa4a8]">No DSPs found</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {showDocumentsModal && selectedDSP && (
                <>
                    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50" onClick={() => setShowDocumentsModal(false)} />
                    <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-3xl max-h-[80vh] overflow-hidden">
                        <div className="bg-white dark:bg-[#1b232b] rounded-lg shadow-xl">
                            <div className="flex items-center justify-between p-6 border-b">
                                <div>
                                    <h2 className="text-2xl font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                                        {selectedDSP.fullName}
                                    </h2>
                                    <p className="text-sm text-[#5b636b] dark:text-[#9aa4a8] mt-1">
                                        Documents ({documentsData?.data?.filter((f) => !!f.fileUrl.fileUrl)?.length || 0})
                                    </p>
                                </div>
                                <button
                                    onClick={() => setShowDocumentsModal(false)}
                                    className="text-[#5b636b] dark:text-[#9aa4a8] hover:text-[#4b535b] dark:hover:text-[#9aa4a8] transition-colors"
                                >
                                    <X className="h-6 w-6" />
                                </button>
                            </div>

                            <div className="p-6 overflow-y-auto max-h-[60vh]">
                                {documentsLoading ? (
                                    <div className="flex justify-center py-8">
                                        <Loader2 className="h-8 w-8 animate-spin text-[#007679] dark:text-[#7fd3d3]" />
                                    </div>
                                ) : documentsData?.data.filter((f) => !!f.fileUrl.fileUrl).length === 0 ? (
                                    <div className="text-center py-8">
                                        <FileText className="h-12 w-12 text-[#5b636b] dark:text-[#9aa4a8] mx-auto mb-4" />
                                        <p className="text-[#5b636b] dark:text-[#9aa4a8]">No documents found</p>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {documentsData?.data.filter((f) => !!f.fileUrl.fileUrl).map((doc: DSPDocument) => (
                                            <div
                                                key={doc.id}
                                                onClick={() => handleDocumentClick(doc.fileUrl.fileUrl)}
                                                className="flex items-center justify-between p-4 border rounded-lg hover:bg-[#f4f6f7] dark:hover:bg-white/5 cursor-pointer transition-colors group"
                                            >
                                                <div className="flex items-center space-x-3">
                                                    <FileText className="h-8 w-8 text-[#007679] dark:text-[#7fd3d3]" />
                                                    <div>
                                                        <p className="font-medium text-[#10141a] dark:text-[#f4f6f7] group-hover:text-[#007679] dark:group-hover:text-[#7fd3d3] transition-colors">
                                                            {doc.fileUrl?.fileName}
                                                        </p>
                                                        <p className="text-sm text-[#5b636b] dark:text-[#9aa4a8]">
                                                            {APPLICANT_DOCUMENT_LABELS?.[doc.fileUrl?.fileType] ?? ""} • Uploaded {new Date(doc.uploadDate).toLocaleDateString()}
                                                            {doc.expiryDate && ` • Expires ${new Date(doc.expiryDate).toLocaleDateString()}`}
                                                        </p>
                                                    </div>
                                                </div>
                                                <ExternalLink className="h-5 w-5 text-[#5b636b] dark:text-[#9aa4a8] group-hover:text-[#007679] dark:group-hover:text-[#7fd3d3] transition-colors" />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="flex justify-end p-6 border-t">
                                <Button
                                    onClick={() => setShowDocumentsModal(false)}
                                    className="bg-[#e4e7ea] dark:bg-white/10 text-[#10141a] dark:text-[#f4f6f7] hover:bg-[#e4e7ea] dark:hover:bg-white/10"
                                >
                                    Close
                                </Button>
                            </div>
                        </div>
                    </div>
                </>
            )}
        </div>
    )
}