import {useState, useMemo} from "react";
import {format} from "date-fns";
import {Plus, Building2, ArrowUpRight, LayoutGrid, List} from "lucide-react";
import {useNavigate} from "react-router";
import {Routes} from "@/routes/constants";
import {
  AgencyListCard, AgencyPagination, AgencyPill, AgencySearchField, AgencySegmented, agencyPrimaryButton, agencyRowLink,
  agencyTd, agencyTh, agencyTheadRow, agencyTr, type AgencyTone,
} from "@/components/agency/AgencyListKit";
import type {Agency} from "@/lib/api/agencies";
import {AgencyPageHeader} from "@/components/agency/AgencyShell";
import {Skeleton} from "@/components/ui/skeleton";
import {cn} from "@/lib/utils";
import {useListAllAgenciesQuery} from "./api";

type FilterStatus = "all" | "active" | "inactive" | "pending";
type DirectoryView = "table" | "cards";

const VIEW_STORAGE_KEY = "superAdmin.agencyDirectory.view";
const VIEW_OPTIONS = [
  { value: "table", label: "Table view", icon: List },
  { value: "cards", label: "Card view", icon: LayoutGrid },
] as const;
/** Multiples of 2 and 3 so a page of cards fills its last row. */
const PAGE_SIZES = [12, 24, 48];

/** The last view the admin chose, so the directory reopens the same way. Table when nothing is stored. */
function storedView(): DirectoryView {
  try {
    return localStorage.getItem(VIEW_STORAGE_KEY) === "cards" ? "cards" : "table";
  } catch {
    return "table";
  }
}

function statusLabel(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

/** The API sends created dates as ISO strings or Firestore timestamps. */
function createdDate(value: unknown): string {
  const seconds = typeof value === "object" && value !== null ? (value as { _seconds?: number })._seconds : undefined;
  const date = seconds ? new Date(seconds * 1000) : typeof value === "string" || value instanceof Date ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? format(date, "MMM d, yyyy") : "Not available";
}

function AgencyLogo({ agency, className, iconClassName }: { agency: Agency; className: string; iconClassName: string }) {
  return (
    <div
      className={cn("grid shrink-0 place-items-center overflow-hidden bg-[#f4f5f6] dark:bg-white/5", className)}
      style={agency.logo || !agency.primaryColor ? undefined : { backgroundColor: agency.primaryColor }}
    >
      {agency.logo ? (
        <img src={agency.logo} alt="" className="h-full w-full object-cover" />
      ) : (
        <Building2 aria-hidden="true" className={cn(iconClassName, agency.primaryColor ? "text-white/90" : "text-[#6b737a]")} />
      )}
    </div>
  );
}

function statusTone(status: string): AgencyTone {
  if (status === "active") return "green";
  if (status === "inactive") return "red";
  return "amber";
}

export default function AgenciesPage() {
  const navigate = useNavigate();
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [view, setView] = useState<DirectoryView>(storedView);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);

  const changeView = (next: DirectoryView) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Storage can be blocked; the view still changes for this visit.
    }
  };

  const {data: agencies, isLoading: loadingAgencies} = useListAllAgenciesQuery({});


  const filteredAgencies = useMemo(() => {
    if (!agencies?.agencies) return [];
    
    let filtered = agencies.agencies;
    
    // Filter by status
    if (filterStatus !== "all") {
      filtered = filtered.filter(agency => agency.status === filterStatus);
    }
    
    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(agency => 
        agency.name.toLowerCase().includes(query) ||
        agency.email.toLowerCase().includes(query) ||
        agency.id.toLowerCase().includes(query)
      );
    }
    
    return filtered;
  }, [agencies, filterStatus, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredAgencies.length / pageSize));
  // A narrower filter or search can leave fewer pages than the one that was open.
  const page = Math.min(currentPage, totalPages);
  const firstIndex = (page - 1) * pageSize;
  const pageAgencies = filteredAgencies.slice(firstIndex, firstIndex + pageSize);

  const pagination = (
    <AgencyPagination
      summary={
        <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>{`Showing ${firstIndex + 1} to ${firstIndex + pageAgencies.length} of ${filteredAgencies.length} ${filteredAgencies.length === 1 ? "agency" : "agencies"}`}</span>
          <label className="flex items-center gap-2">
            <span>Per page</span>
            <select
              value={pageSize}
              onChange={(event) => { setPageSize(Number(event.target.value)); setCurrentPage(1); }}
              className="h-8 cursor-pointer rounded-[8px] border border-[#dcdfe2] bg-white px-2 text-[13px] text-[#10141a] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#007679] dark:border-white/15 dark:bg-[#151c22] dark:text-[#f4f6f7]"
            >
              {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        </span>
      }
      page={page}
      pages={totalPages}
      onPage={setCurrentPage}
    />
  );

  const viewAgency = (agencyId: string) => {
      navigate(Routes.superAdmin.agencyView.replace(":id", agencyId))
  }

  const counts = useMemo(() => {
    const list = agencies?.agencies ?? [];
    const of = (status: string) => list.filter((agency) => agency.status === status).length;
    return { all: list.length, active: of("active"), inactive: of("inactive"), pending: of("pending") };
  }, [agencies]);

  return (
    <div className="min-h-[calc(100vh-200px)] space-y-6 pb-6">
      <AgencyPageHeader
        icon={Building2}
        title="Agency Directory"
        description="Every agency on the CareOnboard network."
        actions={
          <button type="button" onClick={() => navigate(Routes.superAdmin.addAgency)} className={agencyPrimaryButton}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            Add agency
          </button>
        }
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <AgencySegmented<FilterStatus>
          label="Agency status"
          value={filterStatus}
          onChange={(status) => { setFilterStatus(status); setCurrentPage(1); }}
          options={[
            { value: "all", label: "All", count: loadingAgencies ? undefined : counts.all },
            { value: "active", label: "Active", count: loadingAgencies ? undefined : counts.active },
            { value: "inactive", label: "Inactive", count: loadingAgencies ? undefined : counts.inactive },
            { value: "pending", label: "Pending", count: loadingAgencies ? undefined : counts.pending },
          ]}
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <AgencySearchField label="Search agencies" value={searchQuery} onChange={(value) => { setSearchQuery(value); setCurrentPage(1); }} placeholder="Search agency" className="w-full sm:w-[280px]" />
          <div role="group" aria-label="Directory view" className="flex w-fit rounded-[12px] bg-[#f4f5f6] p-1 dark:bg-white/5">
            {VIEW_OPTIONS.map((option) => {
              const on = option.value === view;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-label={option.label}
                  title={option.label}
                  aria-pressed={on}
                  onClick={() => changeView(option.value)}
                  className={cn(
                    "grid h-9 w-10 cursor-pointer place-items-center rounded-[9px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#007679]",
                    on ? "bg-[#003839] text-white shadow-[0_1px_2px_rgba(16,20,26,0.12)] dark:bg-[#0f7e7d]"
                      : "text-[#4b535b] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:text-[#f4f6f7]",
                  )}
                >
                  <option.icon aria-hidden="true" className="h-[18px] w-[18px]" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {loadingAgencies && view === "table" ? (
        <AgencyListCard label="Agencies">
          <div aria-label="Loading agencies" aria-busy="true" className="divide-y divide-[#eceef0] dark:divide-white/10">
            {Array.from({ length: 7 }).map((_, index) => (
              <div key={index} className="flex items-center gap-4 px-4 py-3.5">
                <Skeleton className="h-10 w-10 shrink-0 rounded-[10px]" />
                <div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-4 w-44 max-w-full rounded" /><Skeleton className="h-3 w-56 max-w-full rounded" /></div>
                <Skeleton className="hidden h-6 w-16 rounded-[6px] sm:block" />
                <Skeleton className="hidden h-4 w-28 rounded md:block" />
                <Skeleton className="h-4 w-20 rounded" />
              </div>
            ))}
          </div>
        </AgencyListCard>
      ) : loadingAgencies ? (
        <div aria-label="Loading agencies" aria-busy="true" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="rounded-[16px] border border-[#e4e7ea] bg-white p-4 dark:border-white/10 dark:bg-[#1b232b]">
              <div className="flex items-center gap-4">
                <Skeleton className="h-16 w-16 shrink-0 rounded-[12px]" />
                <div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-5 w-40 max-w-full rounded" /><Skeleton className="h-5 w-16 rounded-[6px]" /></div>
              </div>
              <Skeleton className="mt-5 h-9 w-full rounded" />
            </div>
          ))}
        </div>
      ) : filteredAgencies.length > 0 && view === "table" ? (
        <AgencyListCard label="Agencies">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px]">
              <thead>
                <tr className={cn(agencyTheadRow, "border-t-0")}>
                  {["Agency", "Status", "Admin", "Phone", "Created"].map((label) => <th key={label} scope="col" className={agencyTh}>{label}</th>)}
                  <th scope="col" className={cn(agencyTh, "text-right")}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {pageAgencies.map((agency) => (
                  <tr key={agency.id} className={agencyTr}>
                    <td className={agencyTd}>
                      <div className="flex min-w-0 items-center gap-3">
                        <AgencyLogo agency={agency} className="h-10 w-10 rounded-[10px]" iconClassName="h-5 w-5" />
                        <div className="min-w-0">
                          <p className="max-w-[280px] truncate font-medium text-[#10141a] dark:text-[#f4f6f7]">{agency.name}</p>
                          {agency.email ? <p className="max-w-[280px] truncate text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">{agency.email}</p> : null}
                        </div>
                      </div>
                    </td>
                    <td className={agencyTd}><AgencyPill tone={statusTone(agency.status)}>{statusLabel(agency.status)}</AgencyPill></td>
                    <td className={cn(agencyTd, "max-w-[200px]")}><span className="block truncate">{agency.owner?.fullName || "Admin user"}</span></td>
                    <td className={cn(agencyTd, "whitespace-nowrap text-[#4b535b] dark:text-[#9aa4a8]")}>{agency.phone || "Not available"}</td>
                    <td className={cn(agencyTd, "whitespace-nowrap text-[#4b535b] dark:text-[#9aa4a8]")}>{createdDate(agency.createdAt)}</td>
                    <td className={cn(agencyTd, "text-right")}>
                      <button type="button" onClick={() => viewAgency(agency.id)} className={cn(agencyRowLink, "whitespace-nowrap")} aria-label={`View ${agency.name}`}>
                        View agency
                        <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pagination}
        </AgencyListCard>
      ) : filteredAgencies.length > 0 ? (
        <div className="space-y-4">
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {pageAgencies.map((agency) => (
              <li key={agency.id} className="flex min-w-0 flex-col rounded-[16px] border border-[#e4e7ea] bg-white p-4 dark:border-white/10 dark:bg-[#1b232b]">
                <div className="flex min-w-0 items-center gap-4">
                  <AgencyLogo agency={agency} className="h-16 w-16 rounded-[12px]" iconClassName="h-6 w-6" />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-[18px] font-semibold leading-snug text-[#10141a] dark:text-[#f4f6f7]">{agency.name}</h2>
                    {agency.email ? <p className="truncate text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">{agency.email}</p> : null}
                    <AgencyPill tone={statusTone(agency.status)} className="mt-1.5">{statusLabel(agency.status)}</AgencyPill>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#eceef0] pt-3.5 dark:border-white/10">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">{agency.owner?.fullName || "Admin user"}</p>
                    <p className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">Admin</p>
                  </div>
                  <button type="button" onClick={() => viewAgency(agency.id)} className={cn(agencyRowLink, "shrink-0")} aria-label={`View ${agency.name}`}>
                    View agency
                    <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="overflow-hidden rounded-[16px] border border-[#e4e7ea] bg-white dark:border-white/10 dark:bg-[#1b232b] [&>div]:border-t-0">
            {pagination}
          </div>
        </div>
      ) : (
        <div className="rounded-[16px] border border-[#e4e7ea] px-6 py-14 text-center dark:border-white/10">
          <Building2 aria-hidden="true" className="mx-auto h-10 w-10 text-[#9aa1a7]" />
          <p className="mt-3 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">No agencies found</p>
          <p className="mt-1 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">{searchQuery ? "Try another search or status." : "Add the first agency to get started."}</p>
        </div>
      )}
    </div>
  );
}
