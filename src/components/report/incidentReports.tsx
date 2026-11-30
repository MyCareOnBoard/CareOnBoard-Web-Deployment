import React, {useState, useMemo, useEffect} from "react";
import {Input} from "@/components/ui/input";
import {Button} from "@/components/ui/button";
import {Search, X, AlertTriangle, Loader2, ArrowLeft} from "lucide-react";
import {Skeleton} from "@/components/ui/skeleton";
import CustomDatePicker from "@/components/ui/datePicker";
import {useAuth} from "@/utils/auth";
import {UserType} from "@/utils/auth/types";
import {useLocation, useNavigate} from "react-router";
import {Routes} from "@/routes/constants";
import {
    useGetIncidentReportQuery,
    useGetSuperAdminIncidentReportQuery,
    IncidentReport as IncidentReportType,
    IncidentDetail
} from "@/lib/api/reports";
import {cn} from "@/lib/utils";

export default function IncidentReport() {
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
    const [selectedDSP, setSelectedDSP] = useState<IncidentReportType | null>(null);
    const [showDetailsModal, setShowDetailsModal] = useState<boolean>(false);
    const [status, setStatus] = useState<"all" | "submitted" | "resolved" | "not_resolved">("all");
    const [triggerRefetch, setTriggerRefetch] = useState<number>(0);
    const [incidentDetails, setIncidentDetails] = useState<IncidentDetail[]>([]);

    const handleDateSelect = (
        name: string,
        value: Date | null
    ) => {
        setDates((prev) => ({
            ...prev,
            [name]: value
        }));
    };

    const handleGenerateReport = () => {
        setTriggerRefetch(prev => prev + 1);
    };

    const filters = useMemo(() => ({
        status,
        startDate: dates.startDate?.toISOString().slice(0, 10),
        endDate: dates.endDate?.toISOString().slice(0, 10),
        isLifetime: false,
        _trigger: triggerRefetch
    }), [status, dates.startDate, dates.endDate, triggerRefetch]);

    const { data: agencyData, isLoading: agencyLoading } = useGetIncidentReportQuery(filters, {
        skip: isSuperAdmin
    });
    
    const { data: superAdminData, isLoading: superAdminLoading } = useGetSuperAdminIncidentReportQuery(filters, {
        skip: !isSuperAdmin
    });

    const data = isSuperAdmin ? superAdminData : agencyData;
    const isLoading = isSuperAdmin ? superAdminLoading : agencyLoading;

    const filteredDSPs = useMemo(() => {
        if (!data?.data) return [];
        
        return data.data.filter(dsp => 
            dsp.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
            dsp.email.toLowerCase().includes(searchQuery.toLowerCase())
        );
    }, [data?.data, searchQuery]);

    const handleDSPClick = (dsp: IncidentReportType) => {
        setSelectedDSP(dsp);
        setShowDetailsModal(true);
        
        // Use incidents from the initial response
        if (dsp.incidents && dsp.incidents.length > 0) {
            setIncidentDetails(dsp.incidents);
        } else {
            setIncidentDetails([]);
        }
    };

    useEffect(() => {
        if (locationState) {
            if (!locationState.isLifetime) {
                setDates({
                    startDate: locationState.startDate ? new Date(locationState.startDate) : null,
                    endDate: locationState.endDate ? new Date(locationState.endDate) : null,
                })
                setStatus(locationState.status ?? "all")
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
                        onClick={handleGenerateReport}
                        className="h-10 rounded-[10px] bg-[#003839] dark:bg-[#0f7e7d] text-white hover:bg-[#0b4c4d] dark:hover:bg-[#13908f]"
                    >
                        Generate
                    </Button>
                </div>
            </div>
            <div className={"flex flex-1 flex-col rounded-[16px] border border-[#e4e7ea] bg-white p-4 dark:border-white/10 dark:bg-[#1b232b]"}>
                <div className={"flex items-center justify-between"}>
                    <div>
                        <h4 className={"text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]"}>Incident Report</h4>
                        <p className={"text-[#5b636b] dark:text-[#9aa4a8]"}>Report For Incidents</p>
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
                                "h-[44px] rounded-[16px] w-[100px]",
                                status === "submitted"
                                    ? "bg-[#003839] dark:bg-[#0f7e7d] text-white"
                                    : "bg-transparent border border-[#dcdfe2] dark:border-white/15 text-[#5b636b] dark:text-[#9aa4a8] hover:bg-[#e4e7ea] dark:hover:bg-white/10"
                            )}
                            onClick={() => setStatus("submitted")}
                        >
                            Under Review
                        </Button>
                        <Button
                            className={cn(
                                "h-[44px] rounded-[16px] w-[100px]",
                                status === "resolved"
                                    ? "bg-[#003839] dark:bg-[#0f7e7d] text-white"
                                    : "bg-transparent border border-[#dcdfe2] dark:border-white/15 text-[#5b636b] dark:text-[#9aa4a8] hover:bg-[#e4e7ea] dark:hover:bg-white/10"
                            )}
                            onClick={() => setStatus("resolved")}
                        >
                            Resolved
                        </Button>
                        <Button
                            className={cn(
                                "h-[44px] rounded-[16px] w-[100px]",
                                status === "not_resolved"
                                    ? "bg-[#003839] dark:bg-[#0f7e7d] text-white"
                                    : "bg-transparent border border-[#dcdfe2] dark:border-white/15 text-[#5b636b] dark:text-[#9aa4a8] hover:bg-[#e4e7ea] dark:hover:bg-white/10"
                            )}
                            onClick={() => setStatus("not_resolved")}
                        >
                            Not Resolved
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
                                                Total Incidents
                                            </p>
                                            <p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                {dsp.totalIncidents}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-[14px] font-medium text-[#5b636b] dark:text-[#9aa4a8] mb-0">
                                                Resolved
                                            </p>
                                            <p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                {dsp.resolvedIncidents}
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
                                                onClick={() => handleDSPClick(dsp)}
                                                className="bg-[#003839] dark:bg-[#0f7e7d] border border-[#007679] dark:border-[#7fd3d3] text-white hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] rounded-[10px] px-4 py-2 text-[12px] font-semibold h-auto min-w-[84px]"
                                            >
                                                View Details
                                            </Button>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="flex items-center justify-center py-20">
                                    <p className="text-[16px] text-[#5b636b] dark:text-[#9aa4a8]">No incident records found</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {showDetailsModal && selectedDSP && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div 
                        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                        onClick={() => setShowDetailsModal(false)}
                    />
                    <div className="relative w-full max-w-[90%] sm:max-w-[600px] lg:max-w-[800px] bg-white dark:bg-[#1b232b] rounded-[16px] sm:rounded-[16px] lg:rounded-[16px] shadow-lg max-h-[90vh] overflow-y-auto">
                        <div className="p-4 sm:p-6 lg:p-8">
                            {incidentDetails.length === 0 ? (
                                <div className="text-center py-8">
                                    <AlertTriangle className="h-12 w-12 text-[#5b636b] dark:text-[#9aa4a8] mx-auto mb-4" />
                                    <p className="text-[#5b636b] dark:text-[#9aa4a8]">No incident records found</p>
                                </div>
                            ) : (
                                <>
                                    {incidentDetails.map((incident: IncidentDetail, index: number) => (
                                        <div key={incident.id}>
                                            {index > 0 && <div className="my-6 border-t border-[#e4e7ea] dark:border-white/10" />}
                                            
                                            <div className="flex items-start justify-between mb-4 sm:mb-6">
                                                <div>
                                                    <h2 className="text-[20px] sm:text-[22px] lg:text-[24px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                                                        Incident Details
                                                    </h2>
                                                    <div className="flex flex-wrap items-center gap-2 mt-2 sm:gap-4">
                                                        <span className="text-[12px] sm:text-[13px] lg:text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">
                                                            <span className="font-medium">Type:</span> {incident.incidentType}
                                                        </span>
                                                        <span className="text-[12px] sm:text-[13px] lg:text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">
                                                            <span className="font-medium">Date:</span> {new Date(incident.date).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}
                                                        </span>
                                                    </div>
                                                </div>
                                                {index === 0 && (
                                                    <button
                                                        onClick={() => setShowDetailsModal(false)}
                                                        className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[#f4f6f7] dark:hover:bg-white/5 transition-colors flex-shrink-0"
                                                    >
                                                        <X className="w-5 h-5 text-[#5b636b] dark:text-[#9aa4a8]" />
                                                    </button>
                                                )}
                                            </div>

                                            <div className="flex flex-col gap-4 mb-4 sm:flex-row sm:gap-6 sm:mb-6">
                                                <div className="flex items-center gap-3">
                                                    <div className="flex items-center justify-center flex-shrink-0 w-10 h-10 overflow-hidden bg-gradient-to-br from-[#6366f1] to-[#4f46e5] rounded-full sm:w-12 sm:h-12">
                                                        <span className="text-[14px] sm:text-[16px] font-semibold text-white">
                                                            {selectedDSP.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                                                        </span>
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="text-[14px] sm:text-[15px] lg:text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7] truncate">
                                                            {selectedDSP.fullName}
                                                        </div>
                                                        <div className="text-[12px] sm:text-[13px] lg:text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">
                                                            DSP
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-3">
                                                    <div className="flex items-center justify-center flex-shrink-0 w-10 h-10 overflow-hidden bg-[#003839] dark:bg-[#0f7e7d] rounded-full sm:w-12 sm:h-12">
                                                        <span className="text-[14px] sm:text-[16px] font-semibold text-white">
                                                            {incident.clientName ? incident.clientName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) : '??'}
                                                        </span>
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="text-[14px] sm:text-[15px] lg:text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7] truncate">
                                                            {incident.clientName || 'N/A'}
                                                        </div>
                                                        <div className="text-[12px] sm:text-[13px] lg:text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">
                                                            Client
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="mb-4 sm:mb-6">
                                                <label className="block text-[13px] sm:text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7] mb-2">
                                                    Description
                                                </label>
                                                <div className="p-3 sm:p-4 bg-[#e6f6ec] dark:bg-[#30a46c]/15 rounded-lg sm:rounded-xl text-[13px] sm:text-[14px] text-[#10141a] dark:text-[#f4f6f7] leading-relaxed whitespace-pre-wrap">
                                                    {incident.description || 'N/A'}
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between">
                                                    <span className={`px-3 py-1 text-xs font-semibold rounded-full ${
                                                        incident.status === 'resolved' ? 'bg-[#e6f6ec] dark:bg-[#30a46c]/15 text-[#1a7f37] dark:text-[#7ee2a8]' :
                                                        incident.status === 'under_review' ? 'bg-[#e3e8f0] dark:bg-[#3e63dd]/15 text-[#2a3a52] dark:text-[#a9bdf5]' :
                                                        'bg-[#fcf5dc] dark:bg-[#e0b400]/15 text-[#7a5800] dark:text-[#f0cf6b]'
                                                    }`}>
                                                        {incident.status.replace('_', ' ').toUpperCase()}
                                                    </span>
                                                    {incident.severity && (
                                                        <span className={`text-xs font-medium ${
                                                            incident.severity === 'critical' ? 'text-[#b42318] dark:text-[#f8a1a1]' :
                                                            incident.severity === 'high' ? 'text-[#7a5800] dark:text-[#f0cf6b]' :
                                                            incident.severity === 'medium' ? 'text-[#7a5800] dark:text-[#f0cf6b]' :
                                                            'text-[#4b535b] dark:text-[#9aa4a8]'
                                                        }`}>
                                                            Severity: {incident.severity.toUpperCase()}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-[#5b636b] dark:text-[#9aa4a8]">
                                                    Submitted: {new Date(incident.submittedAt).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}
                                                </p>
                                            </div>
                                        </div>
                                    ))}

                                    <div className="flex justify-end mt-6">
                                        <Button
                                            onClick={() => setShowDetailsModal(false)}
                                            className="px-8 h-10 sm:h-11 bg-[#003839] dark:bg-[#0f7e7d] hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] text-white rounded-xl text-[13px] sm:text-[14px] font-medium transition-colors shadow-none"
                                        >
                                            Close
                                        </Button>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
