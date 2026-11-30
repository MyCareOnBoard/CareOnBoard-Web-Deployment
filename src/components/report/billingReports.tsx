import React, {useState, useEffect, useCallback} from "react";
import {Skeleton} from "@/components/ui/skeleton";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {ChevronLeft, ChevronRight, ArrowLeft, Search} from "lucide-react";
import CustomDatePicker from "@/components/ui/datePicker";
import {useAuth} from "@/utils/auth";
import {useLocation, useNavigate} from "react-router";
import {Routes} from "@/routes/constants";
import {useGetBillingRecordsQuery} from "@/pages/agency/billing-and-approvals/api";
import {formatCurrency, buildServiceByCodeMap, getClientRate} from "@/pages/agency/billing-and-approvals/billingUtils";

export default function BillingReport() {
    const {user} = useAuth();
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState<"client" | "dsp">("client");
    const [currentPage, setCurrentPage] = useState(1);
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [dates, setDates] = useState<{
        startDate: Date | null;
        endDate: Date | null;
    }>({
        startDate: null,
        endDate: null
    });
    const itemsPerPage = 10;

    const {state: locationState} = useLocation();

    const handleDateSelect = (
        name: string,
        value: Date | null
    ) => {
        setDates((prev) => ({
            ...prev,
            [name]: value
        }));
    };

    const {data: billingData, isLoading, isFetching} = useGetBillingRecordsQuery(
        {
            context: { agencyId: user?.agencyId || '' },
            query: {
                billingStatus: "all",
                date: "all",
                serviceType: "all",
                limit: itemsPerPage,
                page: currentPage,
                groupBy: activeTab === "client" ? "client" : "dsp",
            },
        },
        {
            skip: !user?.agencyId,
        }
    );

    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab]);

    const handleGenerateReport = async (
        data: { client?: string; } | { employee: string },
    ) => {
        if (Object.keys(data).length === 0) return;

        if (activeTab === "client" && "client" in data) {
            navigate(Routes.agency.clientClaims.replace(
                ':clientId', data.client ?? ""
            ));
        } else if (activeTab === "dsp" && "employee" in data) {
            navigate(Routes.agency.dspClaims.replace(':dsp', data.employee ?? ""));
        }
    };

    const totalRecords = billingData?.total || 0;
    const totalPages = Math.ceil(totalRecords / itemsPerPage);
    const loading = isLoading || isFetching;

    const handlePreviousPage = useCallback(() => {
        setCurrentPage((p) => (p > 1 ? p - 1 : p));
    }, []);

    const handleNextPage = useCallback(() => {
        setCurrentPage((p) => (p < totalPages ? p + 1 : p));
    }, [totalPages]);

    const servicesGroupedByRole = billingData?.records || [];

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
        <div className="min-h-[calc(100vh-200px)]">
            {/* Header */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#eceef0] pb-6 dark:border-white/10">
                <div className="flex items-center gap-4">
                    <Button
                        onClick={() => navigate(Routes.agency.reports.index)}
                        variant="ghost"
                        aria-label="Back to reports"
                        className="h-12 w-12 shrink-0 rounded-full border border-[#dcdfe2] p-0 text-[#10141a] hover:bg-[#f4f6f7] dark:border-white/15 dark:text-[#f4f6f7] dark:hover:bg-white/5"
                    >
                        <ArrowLeft className="h-5 w-5"/>
                    </Button>
                    <h1 className="text-[28px] font-medium leading-tight text-[#10141a] dark:text-[#f4f6f7]">
                        Report
                    </h1>
                </div>
                <div className="flex gap-4 items-center">
                    <CustomDatePicker
                        placeholder="Start date"
                        date={dates.startDate}
                        setDate={(e) => handleDateSelect("startDate", e)}
                    />
                    <CustomDatePicker
                        placeholder="End date"
                        date={dates.endDate}
                        setDate={(e) => handleDateSelect("endDate", e)}
                    />
                    <Button
                        className="h-10 rounded-[10px] bg-[#003839] dark:bg-[#0f7e7d] text-white hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] px-6"
                    >
                        Generate
                    </Button>
                </div>
            </div>

            {/* Billing Section */}
            <div className="rounded-[16px] bg-white p-6 border border-[#e4e7ea] dark:border-white/10">
                <div className={"flex items-center justify-between mb-6"}>
                    <div>
                        <h2 className="text-[20px] font-medium text-[#10141a] dark:text-[#f4f6f7] mb-1">Billing Report</h2>
                        <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">
                            Billing overview by client or staff
                        </p>
                    </div>

                    {/* Search and Client/DSP Filters */}
                    <div className="flex gap-2 items-center">
                        <div className="relative w-[320px]">
                            <Search
                                className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-[#5b636b] dark:text-[#9aa4a8] pointer-events-none z-10"/>
                            <Input
                                type="text"
                                placeholder="Search by name or ID"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-10 pr-4 h-[36px] rounded-[10px] bg-white dark:bg-[#1b232b] backdrop-blur-[8px] border border-[#e4e7ea] dark:border-white/10 focus-visible:ring-1 focus-visible:ring-[#007679] focus-visible:ring-offset-0 text-[12px]"
                            />
                        </div>
                        <Button
                            onClick={() => setActiveTab("dsp")}
                            className={`${
                                activeTab === "dsp"
                                    ? "bg-[#003839] dark:bg-[#0f7e7d] text-white"
                                    : "bg-transparent border border-[#4b535b] dark:border-white/30 text-[#4b535b] dark:text-[#9aa4a8]"
                            } rounded-[10px] px-4 py-2 h-[36px] font-semibold text-[12px] hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] hover:text-white transition-all duration-200`}
                        >
                            DSPs
                        </Button>
                        <Button
                            onClick={() => setActiveTab("client")}
                            className={`${
                                activeTab === "client"
                                    ? "bg-[#003839] dark:bg-[#0f7e7d] text-white"
                                    : "bg-transparent border border-[#4b535b] dark:border-white/30 text-[#4b535b] dark:text-[#9aa4a8]"
                            } rounded-[10px] px-4 py-2 h-[36px] font-medium text-[12px] hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] hover:text-white transition-all duration-200`}
                        >
                            Clients
                        </Button>
                    </div>
                </div>

                {/* Billing Records */}
                {loading ? (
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
                ) : servicesGroupedByRole.length === 0 ? (
                    <div className="text-center py-12">
                        <p className="text-[16px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">
                            No billing records for this period
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {servicesGroupedByRole.map((record) => {
                            const clientName = record.client
                                ? `${record.client.firstName || ''} ${record.client.lastName || ''}`.trim() || 'Unknown Client'
                                : 'Unknown Client';

                            const dspName = record.employee?.fullName || 'Unknown DSP';

                            const serviceByCode = buildServiceByCodeMap(record.client?.services);

                            return (
                                <div
                                    key={record.id}
                                    className="flex justify-between rounded-lg hover:bg-[#f4f6f7] dark:hover:bg-white/5 transition-colors"
                                >
                                    {activeTab === "client" ? (
                                        <>
                                            {/* Client Info */}
                                            <div className="flex gap-4">
                                                <div
                                                    className="w-12 h-12 rounded-[8px] bg-[#003839] dark:bg-[#0f7e7d] flex items-center justify-center text-white text-lg font-semibold">
                                                    {clientName.charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                                                        {clientName}
                                                    </p>
                                                    <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">Client</p>
                                                </div>
                                            </div>

                                            {/* DSP Info - Multiple rows */}
                                            <div className="flex flex-col gap-4">
                                                {record.employees?.map((employee) => (
                                                    <div className="flex items-center gap-4 h-[60px]" key={employee.id}>
                                                        <div
                                                            className="w-12 h-12 rounded-[8px] bg-[#003839] dark:bg-[#0f7e7d] flex items-center justify-center text-white text-lg font-semibold">
                                                            {employee.fullName?.charAt(0) || 'D'}
                                                        </div>
                                                        <div>
                                                            <p className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                                                                {employee.fullName || 'Unknown DSP'}
                                                            </p>
                                                            <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">Staff</p>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            {/* DSP Info (First in DSP tab) */}
                                            <div className="flex gap-4">
                                                <div
                                                    className="w-12 h-12 rounded-[8px] bg-[#003839] dark:bg-[#0f7e7d] flex items-center justify-center text-white text-lg font-semibold">
                                                    {dspName.charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                                                        {dspName}
                                                    </p>
                                                    <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">Staff</p>
                                                </div>
                                            </div>

                                            {/* Client Info - Multiple rows */}
                                            <div className="flex flex-col gap-4">
                                                {record.clients?.map((client) => {
                                                    const clientDisplayName = client
                                                        ? `${client.firstName || ''} ${client.lastName || ''}`.trim() || 'Unknown Client'
                                                        : 'Unknown Client';

                                                    return (
                                                        <div className="flex items-center gap-4 h-[60px]"
                                                             key={client.id}>
                                                            <div
                                                                className="w-12 h-12 rounded-[8px] bg-[#003839] dark:bg-[#0f7e7d] flex items-center justify-center text-white text-lg font-semibold">
                                                                {clientDisplayName.charAt(0)}
                                                            </div>
                                                            <div>
                                                                <p className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                                                                    {clientDisplayName}
                                                                </p>
                                                                <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">Client</p>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </>
                                    )}

                                    {(() => {
                                        const items = activeTab === "client" ? record.employees : record.clients;
                                        const groupMap = new Map<string, { serviceCode: string; hours: number; count: number }>();
                                        (items ?? []).forEach((item) => {
                                            const serviceCode = activeTab === "client"
                                                ? (item as any).serviceCode
                                                : (item as any).serviceCode || (item as any).services?.[0]?.code;
                                            const code = serviceCode || "—";
                                            const hours = item.totalHours ?? 0;
                                            const key = `${code}|${hours}`;
                                            const existing = groupMap.get(key);
                                            if (existing) existing.count++;
                                            else groupMap.set(key, { serviceCode: code, hours, count: 1 });
                                        });
                                        const groupedServiceRows = Array.from(groupMap.entries()).map(([, { serviceCode, hours, count }]) => ({
                                            serviceCode,
                                            hours,
                                            count,
                                        }));
                                        return (
                                            <>
                                                {/* Service Code - Grouped by (serviceCode, hours) to avoid repetition */}
                                                <div className="flex flex-col gap-4">
                                                    {groupedServiceRows.map(({ serviceCode, count }, idx) => (
                                                        <div key={`sc-${serviceCode}-${idx}`} className="flex flex-col justify-center h-[60px]">
                                                            <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8] mb-1">Service Code</p>
                                                            <p className="text-[16px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                                {count > 1 ? `${serviceCode} × ${count}` : serviceCode}
                                                            </p>
                                                        </div>
                                                    ))}
                                                </div>
                                                {/* Total Hours - Grouped by (serviceCode, hours) to match Service Code */}
                                                <div className="flex flex-col gap-4">
                                                    {groupedServiceRows.map(({ hours, count }, idx) => (
                                                        <div key={`hr-${hours}-${idx}`} className="flex flex-col justify-center h-[60px]">
                                                            <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8] mb-1">Hours</p>
                                                            <p className="text-[16px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                                {count > 1 ? `${(hours).toFixed(2)} × ${count}` : (hours).toFixed(2)}
                                                            </p>
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        );
                                    })()}

                                    {/* Pay Rate - Grouped by (serviceCode, rate) to avoid repetition */}
                                    <div className="flex flex-col gap-4">
                                        {(() => {
                                            const map = new Map<string, { rate: number; count: number }>();
                                            (record.shifts ?? []).forEach((item) => {
                                                const serviceCode = item.serviceCode ?? "";
                                                let rateToShow = item.payRate;
                                                if (activeTab === "client" && serviceCode) {
                                                    const service = serviceByCode.get(String(serviceCode));
                                                    rateToShow = service ? getClientRate(service).rate || item.payRate : item.payRate;
                                                }
                                                const rate = rateToShow ?? 0;
                                                const key = `${serviceCode}|${rate}`;
                                                const existing = map.get(key);
                                                if (existing) existing.count++;
                                                else map.set(key, { rate, count: 1 });
                                            });
                                            const groupedRates = Array.from(map.entries()).map(([key, { rate, count }]) => {
                                                const [code] = key.split("|");
                                                return { serviceCode: code || null, rate, count };
                                            });
                                            return groupedRates.map(({ serviceCode, rate, count }, idx) => {
                                                const rateLabel = serviceCode
                                                    ? (count > 1 ? `Rate (${serviceCode}) × ${count}` : `Rate (${serviceCode})`)
                                                    : (count > 1 ? `Rate × ${count}` : "Rate");
                                                return (
                                                    <div key={`${serviceCode}-${rate}-${idx}`} className="flex flex-col justify-center h-[60px]">
                                                        <p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8] mb-1">{rateLabel}</p>
                                                        <p className="text-[16px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                            {formatCurrency(rate)}
                                                        </p>
                                                    </div>
                                                );
                                            });
                                        })()}
                                    </div>

                                    {/* Generate Report Button */}
                                    <div className={"flex flex-col gap-4"}>
                                        <div className="flex items-center h-[60px]">
                                            <Button
                                                onClick={() => handleGenerateReport(
                                                    activeTab === "client"
                                                        ? {client: record.client?.id}
                                                        : {employee: record.employee?.id}
                                                )}
                                                className="bg-[#e4e7ea] dark:bg-white/20 hover:bg-[#e4e7ea] dark:hover:bg-white/20 text-white rounded-full px-6 py-2 h-auto font-medium transition-all duration-200"
                                            >
                                                View claims
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Pagination */}
                {!loading && servicesGroupedByRole.length > 0 && (
                    <div className="flex items-center justify-center gap-4 mt-6">
                        <button
                            onClick={handlePreviousPage}
                            disabled={currentPage === 1}
                            className="p-2 rounded-lg hover:bg-[#f4f6f7] dark:hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            <ChevronLeft className="w-5 h-5 text-[#10141a] dark:text-[#f4f6f7]"/>
                        </button>

                        <span className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
              {currentPage}
            </span>

                        <button
                            onClick={handleNextPage}
                            disabled={currentPage >= totalPages}
                            className="p-2 rounded-lg hover:bg-[#f4f6f7] dark:hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            <ChevronRight className="w-5 h-5 text-[#10141a] dark:text-[#f4f6f7]"/>
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
