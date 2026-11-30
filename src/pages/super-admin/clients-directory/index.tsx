import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Building2, ChevronDown, Loader2, UserCheck, Users } from "lucide-react";
import { useNavigate } from "react-router";
import { format } from "date-fns";
import {
  AgencyListCard, AgencyPagination, AgencyPerson, AgencyPill, AgencySearchField, agencyField, agencyOutlineButton,
  agencyRowLink, agencyTd, agencyTh, agencyTheadRow, agencyTr, type AgencyTone,
} from "@/components/agency/AgencyListKit";
import { AgencyPageHeader, AgencyStatCard } from "@/components/agency/AgencyShell";
import { Skeleton } from "@/components/ui/skeleton";
import { Routes } from "@/routes/constants";
import { useListClientsQuery, useGetClientStatsQuery, type Client, type Agency } from "@/lib/api/clients";
import { useListAllAgenciesQuery } from "@/pages/super-admin/agencies/api";
import { countUniqueAssignedDspsForClient } from "@/lib/countUniqueAssignedDsps";
import { cn } from "@/lib/utils";
import { ADMIN_CONTROL_LABEL_CLASS, ADMIN_HEADER_LAYOUT_CLASS } from "@/pages/super-admin/shift-management/ShiftManagementHeader";

interface DisplayClient {
  id: string;
  name: string;
  status: "Active" | "Inactive" | "Pending" | "Archived";
  statusLabel: string;
  assignedStaff: number;
  accountCreated: string;
  avatarUrl?: string;
  agency?: Agency;
  type?: Client["type"];
}

function ClientDirectorySkeleton() {
  return (
    <div aria-label="Loading clients directory" aria-busy="true" className="divide-y divide-[#eceef0] border-t border-[#eceef0] dark:divide-white/10 dark:border-white/10">
      {Array.from({ length: 7 }).map((_, index) => (
        <div key={index} data-testid="client-directory-skeleton-row" className="grid min-w-[860px] grid-cols-[minmax(14rem,1.8fr)_8rem_8rem_minmax(10rem,1fr)_9rem_7rem] items-center gap-4 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
            <div className="space-y-2"><Skeleton className="h-4 w-36 rounded" /><Skeleton className="h-3 w-24 rounded" /></div>
          </div>
          <Skeleton className="h-6 w-16 rounded-[6px]" />
          <Skeleton className="h-4 w-8 rounded" />
          <Skeleton className="h-4 w-28 rounded" />
          <Skeleton className="h-4 w-20 rounded" />
          <Skeleton className="ml-auto h-4 w-20 rounded" />
        </div>
      ))}
    </div>
  );
}

function statusTone(status: DisplayClient["status"]): AgencyTone {
  if (status === "Active") return "green";
  if (status === "Pending") return "amber";
  if (status === "Archived") return "grey";
  return "red";
}

function clientTypeLabel(type?: Client["type"]) {
  if (type === "hha") return "HHA";
  if (type === "ddd") return "DDD";
  return "Unknown";
}

function clientTypeClass(type?: Client["type"]) {
  if (type === "hha") return "bg-[#e0f3f3] text-[#005c5e] dark:bg-[#0f7e7d]/20 dark:text-[#7fd3d3]";
  if (type === "ddd") return "bg-[#e3e8f0] text-[#2a3a52] dark:bg-[#3e63dd]/15 dark:text-[#a9bdf5]";
  return "bg-[#eef0f2] text-[#2a3138] dark:bg-white/10 dark:text-[#c9d1d4]";
}

export default function ClientsDirectory() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [selectedAgencyId, setSelectedAgencyId] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 7;
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const { data: agenciesData, isLoading: isLoadingAgencies } = useListAllAgenciesQuery({
    status: "active",
    limit: 100,
    features: "id,name,status",
  });
  const { data: clientsData, isLoading: isLoadingClients, isFetching, isError, refetch } = useListClientsQuery({
    agencyId: selectedAgencyId || undefined,
    search: debouncedSearchQuery.trim() || undefined,
    limit: 100,
    agency: true,
  });
  const { data: statsData } = useGetClientStatsQuery(
    selectedAgencyId ? { agencyId: selectedAgencyId } : undefined,
    { skip: !!debouncedSearchQuery.trim() },
  );

  const clients = clientsData?.clients || [];
  const isLoading = isLoadingClients && clients.length === 0;
  const totalClients = statsData?.stats?.total ?? clientsData?.total ?? 0;
  const activeClients = statsData?.stats?.active ?? clients.filter((client) => client.status === "active").length;
  const agencies = useMemo(() => (agenciesData?.agencies ?? [])
    .filter((agency) => agency.id && agency.name)
    .sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id)), [agenciesData]);

  const formatClientName = useCallback((client: Client): string => {
    const parts = [client.firstName, client.middleName, client.lastName].filter(Boolean);
    return parts.join(" ") || "Unnamed client";
  }, []);

  const formatDate = useCallback((dateValue?: string | { _seconds?: number; _nanoseconds?: number } | Date): string => {
    if (!dateValue) return "Not available";
    try {
      const date = typeof dateValue === "object" && "_seconds" in dateValue && dateValue._seconds
        ? new Date(dateValue._seconds * 1000)
        : dateValue instanceof Date ? dateValue : typeof dateValue === "string" ? new Date(dateValue) : null;
      return date && !Number.isNaN(date.getTime()) ? format(date, "MMM d, yyyy") : "Not available";
    } catch {
      return "Not available";
    }
  }, []);

  useEffect(() => {
    if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
    debounceTimeoutRef.current = setTimeout(() => setDebouncedSearchQuery(searchQuery), 350);
    return () => { if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current); };
  }, [searchQuery]);

  const displayClients = useMemo<DisplayClient[]>(() => clients.map((client) => {
    const status = (client.status || "active");
    const normalizedStatus = `${status.charAt(0).toUpperCase()}${status.slice(1)}` as DisplayClient["status"];
    return {
      id: client.id,
      name: formatClientName(client),
      status: normalizedStatus,
      statusLabel: status === "pending" ? "Pending setup" : normalizedStatus,
      assignedStaff: countUniqueAssignedDspsForClient(client),
      accountCreated: formatDate(client.createdAt),
      avatarUrl: client.profileImage,
      agency: client.agency,
      type: client.type,
    };
  }), [clients, formatClientName, formatDate]);

  const totalPages = Math.max(1, Math.ceil(displayClients.length / itemsPerPage));
  const paginatedClients = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return displayClients.slice(start, start + itemsPerPage);
  }, [currentPage, displayClients]);

  useEffect(() => { if (currentPage > totalPages) setCurrentPage(totalPages); }, [currentPage, totalPages]);

  const selectedAgencyName = agencies.find((agency) => agency.id === selectedAgencyId)?.name;
  const handleAgencyChange = (agencyId: string) => {
    setSelectedAgencyId(agencyId);
    setCurrentPage(1);
  };

  return (
    <div className="min-h-[calc(100vh-200px)] space-y-6 pb-6">
      <header aria-labelledby="clients-directory-title">
        <AgencyPageHeader
          icon={Users}
          title={<span id="clients-directory-title">Clients Directory</span>}
          description="Review client records across the agencies you are authorized to manage."
          className={ADMIN_HEADER_LAYOUT_CLASS}
          actions={
            <div className="w-full min-w-0 xl:w-[22rem]">
              <label htmlFor="client-directory-agency" className={ADMIN_CONTROL_LABEL_CLASS}>Agency scope</label>
              <div className="relative">
                <Building2 aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#007679] dark:text-[#7fd3d3]" />
                <select
                  id="client-directory-agency"
                  aria-label="Agency scope"
                  value={selectedAgencyId}
                  onChange={(event) => handleAgencyChange(event.target.value)}
                  disabled={isLoadingAgencies}
                  className={cn(agencyField, "min-h-11 cursor-pointer appearance-none py-2 pl-10 pr-10 font-medium disabled:cursor-wait")}
                >
                  <option value="">All authorized agencies</option>
                  {agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4b535b] dark:text-[#9aa4a8]" />
              </div>
            </div>
          }
        />
      </header>

      <section aria-label="Client summary" className="grid gap-4 sm:grid-cols-2 xl:max-w-[44rem]">
        <AgencyStatCard
          icon={Users}
          label="Registered clients"
          value={isLoading ? <Skeleton className="h-8 w-16 rounded" /> : totalClients}
          footnote={selectedAgencyName ? `Within ${selectedAgencyName}` : "Across all authorized agencies"}
        />
        <AgencyStatCard
          icon={UserCheck}
          label="Active clients"
          value={isLoading ? <Skeleton className="h-8 w-16 rounded" /> : activeClients}
          footnote="Ready for active service delivery"
        />
      </section>

      <AgencyListCard label="Client records">
        <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Client records</h2>
            <p className="mt-0.5 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">{isLoading ? "Loading client records" : `${displayClients.length} record${displayClients.length === 1 ? "" : "s"} shown`}</p>
          </div>
          <div className="relative min-w-0 sm:w-[300px]">
            <AgencySearchField label="Search clients" value={searchQuery} onChange={(value) => { setSearchQuery(value); setCurrentPage(1); }} placeholder="Search name" className="[&_input]:pr-10" />
            {isFetching && <Loader2 aria-label="Searching clients" className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#5b636b] dark:text-[#9aa4a8]" />}
          </div>
        </div>

        {isError ? (
          <div role="alert" className="border-t border-[#eceef0] p-10 text-center dark:border-white/10">
            <p className="text-[14px] font-medium text-[#b42318] dark:text-[#f8a1a1]">Could not load client records.</p>
            <button type="button" className={cn(agencyOutlineButton, "mt-4")} onClick={() => void refetch()}>Try again</button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {isLoading ? <ClientDirectorySkeleton /> : paginatedClients.length === 0 ? (
              <div className="border-t border-[#eceef0] p-12 text-center dark:border-white/10"><p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">No clients found</p><p className="mt-1 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">Try another search or agency scope.</p></div>
            ) : (
              <table className="w-full min-w-[860px]">
                <thead>
                  <tr className={agencyTheadRow}>
                    {["Client", "Status", "Assigned staff", "Agency", "Created"].map((label) => <th key={label} scope="col" className={agencyTh}>{label}</th>)}
                    <th scope="col" className={cn(agencyTh, "text-right")}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedClients.map((client) => (
                    <tr key={client.id} className={agencyTr}>
                      <td className={agencyTd}>
                        <AgencyPerson
                          name={client.name}
                          imageUrl={client.avatarUrl}
                          detail={<span className={cn("inline-flex h-5 items-center rounded-[6px] px-1.5 text-[11px] font-medium", clientTypeClass(client.type))}>{clientTypeLabel(client.type)}</span>}
                        />
                      </td>
                      <td className={agencyTd}><AgencyPill tone={statusTone(client.status)}>{client.statusLabel}</AgencyPill></td>
                      <td className={cn(agencyTd, "tabular-nums")}>{client.assignedStaff}</td>
                      <td className={cn(agencyTd, "max-w-[190px] text-[#4b535b] dark:text-[#9aa4a8]")}><span className="block truncate">{client.agency?.name || "Not assigned"}</span></td>
                      <td className={cn(agencyTd, "whitespace-nowrap text-[#4b535b] dark:text-[#9aa4a8]")}>{client.accountCreated}</td>
                      <td className={cn(agencyTd, "text-right")}><button type="button" className={agencyRowLink} aria-label={`View details for ${client.name}`} onClick={() => navigate(Routes.superAdmin.clientDetails.replace(":clientId", client.id))}>View details</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
        {!isLoading && !isError && paginatedClients.length > 0 && (
          <AgencyPagination
            summary={`Showing ${paginatedClients.length} of ${displayClients.length} client${displayClients.length === 1 ? "" : "s"}`}
            page={currentPage}
            pages={totalPages}
            onPage={setCurrentPage}
          />
        )}
      </AgencyListCard>
    </div>
  );
}
