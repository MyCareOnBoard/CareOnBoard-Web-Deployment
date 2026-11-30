import {useState, useMemo} from "react";
import {Plus, Building2, ArrowUpRight} from "lucide-react";
import {useNavigate} from "react-router";
import {Routes} from "@/routes/constants";
import {
  AgencyPill, AgencySearchField, AgencySegmented, agencyPrimaryButton, agencyRowLink, type AgencyTone,
} from "@/components/agency/AgencyListKit";
import {AgencyPageHeader} from "@/components/agency/AgencyShell";
import {Skeleton} from "@/components/ui/skeleton";
import {cn} from "@/lib/utils";
import {useListAllAgenciesQuery} from "./api";

type FilterStatus = "all" | "active" | "inactive" | "pending";

function statusTone(status: string): AgencyTone {
  if (status === "active") return "green";
  if (status === "inactive") return "red";
  return "amber";
}

export default function AgenciesPage() {
  const navigate = useNavigate();
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");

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
        title="Agency directory"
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
          onChange={setFilterStatus}
          options={[
            { value: "all", label: "All", count: loadingAgencies ? undefined : counts.all },
            { value: "active", label: "Active", count: loadingAgencies ? undefined : counts.active },
            { value: "inactive", label: "Inactive", count: loadingAgencies ? undefined : counts.inactive },
            { value: "pending", label: "Pending", count: loadingAgencies ? undefined : counts.pending },
          ]}
        />
        <AgencySearchField label="Search agencies" value={searchQuery} onChange={setSearchQuery} placeholder="Search agency" className="w-full md:w-[320px]" />
      </div>

      {loadingAgencies ? (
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
      ) : filteredAgencies.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredAgencies.map((agency) => (
            <li key={agency.id} className="flex min-w-0 flex-col rounded-[16px] border border-[#e4e7ea] bg-white p-4 dark:border-white/10 dark:bg-[#1b232b]">
              <div className="flex min-w-0 items-center gap-4">
                <div
                  className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-[12px] bg-[#f4f5f6] dark:bg-white/5"
                  style={agency.logo || !agency.primaryColor ? undefined : { backgroundColor: agency.primaryColor }}
                >
                  {agency.logo ? (
                    <img src={agency.logo} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Building2 aria-hidden="true" className={cn("h-6 w-6", agency.primaryColor ? "text-white/90" : "text-[#6b737a]")} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-[18px] font-semibold leading-snug text-[#10141a] dark:text-[#f4f6f7]">{agency.name}</h2>
                  {agency.email ? <p className="truncate text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">{agency.email}</p> : null}
                  <AgencyPill tone={statusTone(agency.status)} className="mt-1.5">{agency.status.charAt(0).toUpperCase() + agency.status.slice(1)}</AgencyPill>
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
