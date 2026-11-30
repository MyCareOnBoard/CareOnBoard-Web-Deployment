import { useEffect, useMemo, useRef, useState } from "react";
import { Link, generatePath } from "react-router";
import { format } from "date-fns";
import { ArrowDownUp, Building2, Check, ChevronDown, Loader2, Search, ShieldCheck, UserCheck, UsersRound } from "lucide-react";
import {
  AgencyListCard, AgencyPagination, AgencyPerson, AgencyPill, agencyField, agencyMenuContent, agencyMenuItem,
  agencyOutlineButton, agencyRowLink, agencyTd, agencyTh, agencyTheadRow, agencyTr, type AgencyTone,
} from "@/components/agency/AgencyListKit";
import { AgencyPageHeader, AgencyStatCard } from "@/components/agency/AgencyShell";
import { Skeleton } from "@/components/ui/skeleton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/constants";
import { ADMIN_CONTROL_LABEL_CLASS, ADMIN_HEADER_LAYOUT_CLASS } from "@/pages/super-admin/shift-management/ShiftManagementHeader";
import {
  type StaffDirectoryAccountType,
  type StaffDirectoryStaffMember,
  type StaffDirectoryStatus,
  useListStaffDirectoryQuery,
} from "@/lib/api/staff-directory";

const PAGE_SIZE = 20;
const SEARCH_TOKEN_PATTERN = /^[a-z0-9]{2,32}$/;
const EMAIL_FRAGMENT_PATTERN = /^(?=.{2,254}$)(?=.*[a-z0-9])[a-z0-9.!#$%&'*+/=?^_`{|}~@-]+$/;
const UPDATED_SEARCH_GUIDANCE = "Search by one name, email term, email fragment, or complete email address.";

function StaffDirectorySkeleton() {
  return (
    <div aria-label="Loading staff directory" aria-busy="true" className="divide-y divide-[#eceef0] border-t border-[#eceef0] dark:divide-white/10 dark:border-white/10">
      {Array.from({ length: 7 }).map((_, index) => (
        <div
          key={index}
          data-testid="staff-directory-skeleton-row"
          className="grid min-w-[920px] grid-cols-[minmax(14rem,1.6fr)_9rem_minmax(11rem,1fr)_8rem_minmax(11rem,1fr)_9rem] items-center gap-4 px-4 py-3.5"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
            <div className="space-y-2"><Skeleton className="h-4 w-36 rounded" /><Skeleton className="h-3 w-44 rounded" /></div>
          </div>
          <Skeleton className="h-6 w-20 rounded-[6px]" />
          <Skeleton className="h-4 w-32 rounded" />
          <Skeleton className="h-6 w-16 rounded-[6px]" />
          <Skeleton className="h-4 w-28 rounded" />
          <Skeleton className="h-4 w-20 rounded" />
        </div>
      ))}
    </div>
  );
}

function accountTypeLabel(accountType: StaffDirectoryAccountType): string {
  if (accountType === "internal_user") return "Internal user";
  if (accountType === "agency_admin") return "Agency admin";
  return "Employee";
}

function accountTypeClass(accountType: StaffDirectoryAccountType): string {
  if (accountType === "internal_user") return "bg-[#e3e8f0] text-[#2a3a52] dark:bg-[#3e63dd]/15 dark:text-[#a9bdf5]";
  if (accountType === "agency_admin") return "bg-[#fcf5dc] text-[#7a5800] dark:bg-[#e0b400]/15 dark:text-[#f0cf6b]";
  return "bg-[#e0f3f3] text-[#005c5e] dark:bg-[#0f7e7d]/20 dark:text-[#7fd3d3]";
}

function statusLabel(status: StaffDirectoryStatus): string {
  return `${status.charAt(0).toUpperCase()}${status.slice(1)}`;
}

function statusTone(status: StaffDirectoryStatus): AgencyTone {
  if (status === "active") return "green";
  if (status === "suspended") return "amber";
  if (status === "terminated") return "grey";
  return "red";
}

function staffRoleLabel(member: StaffDirectoryStaffMember): string {
  if (member.accountType !== "employee") return member.role || "Not assigned";
  const role = member.role?.trim().toLowerCase();
  if (role === "ddd" || role === "dsp") return "DSP";
  if (role === "hha" || role === "caregiver") return "Caregiver";
  return member.role || "Not assigned";
}

function createdDate(value: string | null): string {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : format(date, "MMM d, yyyy");
}

export default function StaffDirectory() {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [selectedAgencyId, setSelectedAgencyId] = useState("");
  const [selectedAccountType, setSelectedAccountType] = useState<StaffDirectoryAccountType | "">("");
  const [createdSort, setCreatedSort] = useState<"asc" | "desc">("desc");
  const [sortOpen, setSortOpen] = useState(false);
  const [cursor, setCursor] = useState<string | undefined>();
  const [previousCursors, setPreviousCursors] = useState<Array<string | undefined>>([]);
  const debounceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const hasInvalidSearch = normalizedSearchQuery.length > 0 &&
    !SEARCH_TOKEN_PATTERN.test(normalizedSearchQuery) &&
    !EMAIL_FRAGMENT_PATTERN.test(normalizedSearchQuery);

  const { data, isLoading: isLoadingStaff, isFetching, isError, refetch } = useListStaffDirectoryQuery({
    agencyId: selectedAgencyId || undefined,
    search: debouncedSearchQuery.trim() || undefined,
    accountType: selectedAccountType || undefined,
    sort: createdSort,
    cursor,
    limit: PAGE_SIZE,
  });

  const agencies = useMemo(() => (data?.agencies ?? [])
    .filter((agency) => agency.id && agency.name)
    .sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id)), [data?.agencies]);
  const visibleData = hasInvalidSearch ? undefined : data;
  const staff = visibleData?.staff ?? [];
  const stats = visibleData?.stats;
  const isLoading = !hasInvalidSearch && isLoadingStaff && !data;
  const isLoadingAgencies = isLoadingStaff && !data;
  const showError = !hasInvalidSearch && isError;
  const selectedAgencyName = agencies.find((agency) => agency.id === selectedAgencyId)?.name;
  const currentPage = previousCursors.length + 1;

  useEffect(() => {
    if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
    if (hasInvalidSearch) return;
    debounceTimeoutRef.current = setTimeout(() => {
      setDebouncedSearchQuery(normalizedSearchQuery);
      setCursor(undefined);
      setPreviousCursors([]);
    }, 350);
    return () => {
      if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
    };
  }, [hasInvalidSearch, normalizedSearchQuery]);

  const resetPagination = () => {
    setCursor(undefined);
    setPreviousCursors([]);
  };

  const handleNextPage = () => {
    const nextCursor = data?.pagination.nextCursor;
    if (!data?.pagination.hasMore || !nextCursor) return;
    setPreviousCursors((history) => [...history, cursor]);
    setCursor(nextCursor);
  };

  const handlePreviousPage = () => {
    if (previousCursors.length === 0) return;
    setCursor(previousCursors[previousCursors.length - 1]);
    setPreviousCursors((history) => history.slice(0, -1));
  };

  return (
    <div className="min-h-[calc(100vh-200px)] space-y-6 pb-6">
      <header aria-labelledby="staff-directory-title">
        <AgencyPageHeader
          icon={UsersRound}
          title={<span id="staff-directory-title">Staff directory</span>}
          description="Review staff accounts across the agencies you are authorized to manage."
          className={ADMIN_HEADER_LAYOUT_CLASS}
          actions={
            <div className="w-full min-w-0 xl:w-[22rem]">
              <label htmlFor="staff-directory-agency" className={ADMIN_CONTROL_LABEL_CLASS}>Agency scope</label>
              <div className="relative">
                <Building2 aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#007679] dark:text-[#7fd3d3]" />
                <select
                  id="staff-directory-agency"
                  aria-label="Agency scope"
                  value={selectedAgencyId}
                  onChange={(event) => { setSelectedAgencyId(event.target.value); resetPagination(); }}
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

      <section aria-label="Staff summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { label: "Total staff", icon: UsersRound, value: stats?.total ?? 0, detail: selectedAgencyName ? `Within ${selectedAgencyName}` : "Across all authorized agencies" },
          { label: "Active staff", icon: UserCheck, value: stats?.active ?? 0, detail: "Available active accounts" },
          { label: "Internal users", icon: ShieldCheck, value: stats?.internalUsers ?? 0, detail: "CareOnboard operations accounts" },
        ].map((item) => (
          <AgencyStatCard
            key={item.label}
            icon={item.icon}
            label={item.label}
            value={isLoading ? <Skeleton className="h-8 w-16 rounded" /> : item.value}
            footnote={item.detail}
          />
        ))}
      </section>

      <AgencyListCard label="Staff records">
        <div className="px-4 py-4">
          <div>
            <h2 className="text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Staff records</h2>
            <p className="mt-0.5 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]" aria-live="polite">{isLoading ? "Loading staff records" : `${staff.length} record${staff.length === 1 ? "" : "s"} shown`}</p>
          </div>
          <div className="mt-4 flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start">
            <div className="min-w-0 lg:flex-[1.4]">
              <label htmlFor="staff-directory-search" className={ADMIN_CONTROL_LABEL_CLASS}>Search</label>
              <div className="relative">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b737a]" />
                <input
                  id="staff-directory-search"
                  type="text"
                  aria-label="Search staff"
                  aria-describedby="staff-directory-search-guidance"
                  aria-invalid={hasInvalidSearch || undefined}
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Name term or full email"
                  className={cn(agencyField, "h-10 pl-10 pr-10", hasInvalidSearch && "border-[#e5484d] focus:border-[#e5484d] focus:ring-[#e5484d]/15 dark:border-[#ff6b5e]/60")}
                />
                {!hasInvalidSearch && isFetching && !isLoading && <Loader2 aria-label="Searching staff" className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#5b636b] dark:text-[#9aa4a8]" />}
              </div>
              <p id="staff-directory-search-guidance" aria-live="polite" className={`mt-1.5 text-[12px] leading-4 ${hasInvalidSearch ? "font-medium text-[#b42318] dark:text-[#f8a1a1]" : "text-[#4b535b] dark:text-[#9aa4a8]"}`}>{UPDATED_SEARCH_GUIDANCE}</p>
            </div>
            <div className="min-w-0 lg:w-64">
              <label htmlFor="staff-directory-account-type" className={ADMIN_CONTROL_LABEL_CLASS}>Account type</label>
              <div className="relative">
                <select id="staff-directory-account-type" value={selectedAccountType} onChange={(event) => { setSelectedAccountType(event.target.value as StaffDirectoryAccountType | ""); resetPagination(); }} className={cn(agencyField, "h-10 cursor-pointer appearance-none pr-10")}>
                  <option value="">All account types</option>
                  <option value="employee">Employee</option>
                  <option value="internal_user">Agency Staff</option>
                  <option value="agency_admin">Agency Administrator</option>
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4b535b] dark:text-[#9aa4a8]" />
              </div>
            </div>
            <div className="self-start lg:pt-[25.5px]">
              <Popover open={sortOpen} onOpenChange={setSortOpen}>
                <PopoverTrigger asChild>
                  <button type="button" aria-label={`Sort by created date: ${createdSort === "desc" ? "Newest first" : "Oldest first"}`} className={cn(agencyOutlineButton, "w-10 px-0")}><ArrowDownUp aria-hidden="true" className="h-4 w-4" /></button>
                </PopoverTrigger>
                <PopoverContent align="end" className={cn(agencyMenuContent, "w-48")}>
                  {([{ value: "desc", label: "Newest first" }, { value: "asc", label: "Oldest first" }] as const).map((option) => (
                    <button key={option.value} type="button" aria-pressed={createdSort === option.value} onClick={() => { setCreatedSort(option.value); resetPagination(); setSortOpen(false); }} className={cn(agencyMenuItem, "w-full justify-between text-left hover:bg-[#f4f6f7] focus-visible:outline-2 focus-visible:outline-[#007679] dark:hover:bg-white/5")}>
                      <span>{option.label}</span>
                      <Check aria-hidden="true" className={`h-4 w-4 text-[#007679] dark:text-[#7fd3d3] ${createdSort === option.value ? "opacity-100" : "opacity-0"}`} />
                    </button>
                  ))}
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </div>

        {showError ? (
          <div role="alert" className="border-t border-[#eceef0] p-10 text-center dark:border-white/10">
            <p className="text-[14px] font-medium text-[#b42318] dark:text-[#f8a1a1]">Could not load staff records.</p>
            <button type="button" className={cn(agencyOutlineButton, "mt-4")} onClick={() => void refetch()}>Try again</button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {isLoading ? <StaffDirectorySkeleton /> : staff.length === 0 ? (
              <div className="border-t border-[#eceef0] p-12 text-center dark:border-white/10"><p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">{hasInvalidSearch ? "Correct the highlighted search" : "No staff found"}</p><p className="mt-1 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">{hasInvalidSearch ? "Update the search to continue." : "Try another search or filter."}</p></div>
            ) : (
              <table className="w-full min-w-[1050px]">
                <thead>
                  <tr className={agencyTheadRow}>
                    {["Staff member", "Account type", "Role", "Status", "Agency", "Created"].map((label) => <th key={label} scope="col" className={agencyTh}>{label}</th>)}
                    <th scope="col" className={cn(agencyTh, "text-right")}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((member) => (
                    <tr key={member.id} className={agencyTr}>
                      <td className={agencyTd}><AgencyPerson name={member.name} imageUrl={member.avatarUrl} detail={member.email || "No email on file"} /></td>
                      <td className={agencyTd}><span className={cn("inline-flex h-6 items-center whitespace-nowrap rounded-[6px] px-2 text-[12px] font-medium", accountTypeClass(member.accountType))}>{accountTypeLabel(member.accountType)}</span></td>
                      <td className={cn(agencyTd, "max-w-[190px] text-[#4b535b] dark:text-[#9aa4a8]")}><span className="block truncate">{staffRoleLabel(member)}</span></td>
                      <td className={agencyTd}><AgencyPill tone={statusTone(member.status)}>{statusLabel(member.status)}</AgencyPill></td>
                      <td className={cn(agencyTd, "max-w-[190px] text-[#4b535b] dark:text-[#9aa4a8]")}><span className="block truncate">{member.agency.name}</span></td>
                      <td className={cn(agencyTd, "whitespace-nowrap text-[#4b535b] dark:text-[#9aa4a8]")}>{createdDate(member.createdAt)}</td>
                      <td className={cn(agencyTd, "text-right")}><Link to={generatePath(Routes.superAdmin.staffDetails, { staffId: member.id })} className={cn(agencyRowLink, "whitespace-nowrap")}>View details</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {!isLoading && !showError && staff.length > 0 && (
          <AgencyPagination
            summary={`Page ${currentPage}`}
            page={currentPage}
            hasNext={!!data?.pagination.hasMore && !!data.pagination.nextCursor}
            disabled={isFetching}
            onPage={(page) => (page > currentPage ? handleNextPage() : handlePreviousPage())}
          />
        )}
      </AgencyListCard>
    </div>
  );
}
