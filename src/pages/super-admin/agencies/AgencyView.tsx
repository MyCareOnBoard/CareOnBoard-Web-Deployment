import {useState} from "react";
import {useParams, useNavigate} from "react-router";
import {
  useGetSingleAgencyClientsQuery,
  useGetSingleAgencyUsersQuery, useGetSummaryAgencyInfoQuery, useUpdateAgencyStatusMutation
} from "./api";
import {
  AgencyListCard, AgencyPagination, AgencyPerson, AgencyPill, AgencySearchField, AgencySegmented,
  agencyOutlineButton, agencyPrimaryButton, agencyTd, agencyTh, agencyTheadRow, agencyTr, type AgencyTone,
} from "@/components/agency/AgencyListKit";
import {Building2, Phone, MessageSquare, Edit, Loader2} from "lucide-react";
import {AdminBackHeader} from "@/pages/super-admin/components/AdminBackHeader";
import { adminDangerOutlineButton } from "@/pages/super-admin/components/adminStyles";
import {Routes} from "@/routes/constants";
import {toast} from "sonner";
import {cn} from "@/lib/utils";

function recordTone(status?: string): AgencyTone {
  const value = (status ?? "").toLowerCase();
  if (value === "active") return "green";
  if (value === "pending" || value === "suspended") return "amber";
  if (value === "inactive" || value === "terminated") return "red";
  return "grey";
}

export default function AgencyView() {
  const {id} = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<"user" | "client">("user");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  const {data: agency, isLoading, refetch} = useGetSummaryAgencyInfoQuery(id!, {
    skip: !id
  });
  const [updateAgencyStatus, {isLoading: updateAgencyStatusLoading}] = useUpdateAgencyStatusMutation();
  const {data: users = []} = useGetSingleAgencyUsersQuery(id!, {
    skip: !id
  });
  const {data: clients = []} = useGetSingleAgencyClientsQuery(id!, {
    skip: !id
  });

  const useCaseUsers = filterTab === "user" ? users : clients;

  const filteredUsers = (searchQuery
    ? useCaseUsers?.filter(user => user?.fullName?.toLowerCase().includes(searchQuery.toLowerCase()))
    : useCaseUsers) ?? [];
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / itemsPerPage));
  const page = Math.min(currentPage, totalPages);
  const startIndex = (page - 1) * itemsPerPage;
  const paginatedUsers = filteredUsers.slice(startIndex, startIndex + itemsPerPage);

  const handleStatusUpdate = async () => {
    if (!agency) return;

    try {
      const {message} = await updateAgencyStatus({
        agencyId: agency?.agencyData.id,
        data: {
          status: agency.agencyData.status === "active" ? "inactive" : "active"
        }
      }).unwrap();
      toast.success(message);
      refetch();
    } catch (error: any) {
      console.error(error);
      toast.error(error.message);
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-6">
        <div
          role="status"
          aria-label="Loading agency"
          aria-live="polite"
          className="flex flex-col items-center gap-4 text-center"
        >
          <Loader2
            aria-hidden="true"
            className="h-10 w-10 animate-spin text-[#007679] dark:text-[#7fd3d3] motion-reduce:animate-none"
          />
          <p className="text-sm font-medium text-[#5b636b] dark:text-[#9aa4a8]">Loading agency...</p>
        </div>
      </div>
    );
  }

  if (!agency) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="text-[14px] text-[#4b535b] dark:text-[#9aa4a8]">Agency not found</p>
        <button type="button" className={agencyOutlineButton} onClick={() => navigate(Routes.superAdmin.agencies)}>Back to agency directory</button>
      </div>
    );
  }

  const isActive = agency.agencyData?.status === "active";
  const status = agency.agencyData?.status ?? "pending";

  return (
    <div className="min-h-[calc(100vh-200px)] space-y-6 pb-6">
      <AdminBackHeader
        title="Agency management"
        description={agency.agencyData?.name}
        backLabel="Back to agency directory"
        onBack={() => navigate(Routes.superAdmin.agencies)}
        actions={
          <button
            type="button"
            onClick={handleStatusUpdate}
            disabled={updateAgencyStatusLoading}
            className={isActive ? adminDangerOutlineButton : agencyPrimaryButton}
          >
            {updateAgencyStatusLoading ? "Updating..." : isActive ? "Deactivate agency" : "Activate agency"}
          </button>
        }
      />

      <section aria-label="Agency profile" className="flex flex-col gap-5 rounded-[16px] border border-[#e4e7ea] bg-white p-5 dark:border-white/10 dark:bg-[#1b232b] sm:flex-row sm:items-start">
        <div
          className="grid h-[112px] w-[112px] shrink-0 place-items-center overflow-hidden rounded-[12px] bg-[#f4f5f6] dark:bg-white/5"
          style={agency.agencyData?.logo || !agency.agencyData?.primaryColor ? undefined : { backgroundColor: agency.agencyData.primaryColor }}
        >
          {agency.agencyData?.logo ? (
            <img src={agency.agencyData.logo} alt="" className="h-full w-full object-cover" />
          ) : (
            <Building2 aria-hidden="true" className={cn("h-9 w-9", agency.agencyData?.primaryColor ? "text-white/90" : "text-[#6b737a]")} />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-[22px] font-semibold leading-tight text-[#10141a] dark:text-[#f4f6f7]">{agency.agencyData?.name}</h2>
            <AgencyPill tone={status === "active" ? "green" : status === "inactive" ? "red" : "amber"}>{status.charAt(0).toUpperCase() + status.slice(1)}</AgencyPill>
          </div>
          <dl className="mt-3 grid gap-x-8 gap-y-2 text-[14px] sm:grid-cols-[auto_auto_1fr]">
            <div><dt className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">Admin</dt><dd className="font-medium text-[#10141a] dark:text-[#f4f6f7]">{agency.user?.fullName || "Not assigned"}</dd></div>
            <div><dt className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">Expires</dt><dd className="font-medium text-[#10141a] dark:text-[#f4f6f7]">February 2025</dd></div>
            <div className="min-w-0"><dt className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">Agency ID</dt><dd className="truncate font-medium text-[#10141a] dark:text-[#f4f6f7]">{agency.agencyData?.id}</dd></div>
          </dl>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button type="button" disabled className={agencyPrimaryButton}>
              <Phone aria-hidden="true" className="h-4 w-4" />
              Call
            </button>
            <button type="button" onClick={() => navigate(Routes.superAdmin.corporateSupport)} className={agencyOutlineButton}>
              <MessageSquare aria-hidden="true" className="h-4 w-4" />
              Chat
            </button>
            <button type="button" onClick={() => navigate(Routes.superAdmin.addAgency + `?agencyId=${agency.agencyData?.id}`)} className={agencyOutlineButton}>
              <Edit aria-hidden="true" className="h-4 w-4" />
              Edit profile
            </button>
          </div>
        </div>
      </section>

      <AgencyListCard label="Global access given">
        <div className="flex flex-col gap-3 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Global access given</h2>
            <p className="mt-0.5 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">Users and clients that belong to this agency.</p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <AgencySearchField label={filterTab === "user" ? "Search users" : "Search clients"} value={searchQuery} onChange={(value) => { setSearchQuery(value); setCurrentPage(1); }} className="sm:w-[280px]" />
            <AgencySegmented<"user" | "client">
              label="Record type"
              value={filterTab}
              onChange={(value) => { setFilterTab(value); setCurrentPage(1); }}
              options={[{ value: "user", label: "Users", count: users.length }, { value: "client", label: "Clients", count: clients.length }]}
            />
          </div>
        </div>

        {paginatedUsers.length === 0 ? (
          <div className="border-t border-[#eceef0] p-12 text-center dark:border-white/10">
            <p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">{filterTab === "user" ? "No users found" : "No clients found"}</p>
            <p className="mt-1 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">{searchQuery ? "Try another search." : "Nothing has been added to this agency yet."}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead>
                <tr className={agencyTheadRow}>
                  <th scope="col" className={agencyTh}>{filterTab === "user" ? "User" : "Client"}</th>
                  <th scope="col" className={agencyTh}>Status</th>
                  <th scope="col" className={agencyTh}>{filterTab === "user" ? "Clients" : "DSPs"}</th>
                  <th scope="col" className={agencyTh}>{filterTab === "user" ? "Training" : "Account created"}</th>
                </tr>
              </thead>
              <tbody>
                {paginatedUsers.map((user) => (
                  <tr key={user.id} className={agencyTr}>
                    <td className={agencyTd}><AgencyPerson name={user.fullName || "Unnamed"} imageUrl={user.profilePictureUrl} /></td>
                    <td className={agencyTd}><AgencyPill tone={recordTone(user.status)} className="capitalize">{user.status || "Unknown"}</AgencyPill></td>
                    <td className={cn(agencyTd, "tabular-nums")}>{filterTab === "user" ? user.clients : user.employees}</td>
                    <td className={cn(agencyTd, "whitespace-nowrap text-[#4b535b] dark:text-[#9aa4a8]")}>
                      {filterTab === "user"
                        ? `${user?.training?.completed ?? 0} of ${user?.training?.total ?? 0} completed`
                        : user?.createdAt ? new Date(user.createdAt).toDateString() : "Not available"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filteredUsers.length > 0 && (
          <AgencyPagination
            summary={`Showing ${paginatedUsers.length} of ${filteredUsers.length} ${filterTab === "user" ? "user" : "client"}${filteredUsers.length === 1 ? "" : "s"}`}
            page={page}
            pages={totalPages}
            onPage={setCurrentPage}
          />
        )}
      </AgencyListCard>
    </div>
  );
}
