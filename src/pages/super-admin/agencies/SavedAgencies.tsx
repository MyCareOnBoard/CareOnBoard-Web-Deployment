import {useState} from "react";
import {AgencyListCard, AgencyPagination, AgencySearchField, agencyPrimaryButton} from "@/components/agency/AgencyListKit";
import {Skeleton} from "@/components/ui/skeleton";
import {Trash2} from "lucide-react";
import {useNavigate} from "react-router";
import {Routes} from "@/routes/constants";
import {AdminBackHeader} from "@/pages/super-admin/components/AdminBackHeader";
import { adminDangerOutlineButton } from "@/pages/super-admin/components/adminStyles";
import {
    useGetDraftAgenciesQuery,
    useDeleteDraftAgencyMutation
} from "@/pages/super-admin/agencies/api";
import {toast} from "sonner";

export default function SavedAgencies() {
    const navigate = useNavigate();
    const [searchQuery, setSearchQuery] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 8;

    const {data: draftAgencies, refetch, isLoading: isDraftingAgencies} = useGetDraftAgenciesQuery(undefined);

    const filteredAgencies = draftAgencies?.data?.filter((agency) =>
        agency?.draftName?.toLowerCase().includes(searchQuery.toLowerCase())
    ) || [];

    const [deleteDraftAgency] = useDeleteDraftAgencyMutation();

    const totalPages = Math.max(1, Math.ceil(filteredAgencies.length / itemsPerPage));
    // Deleting the last draft on a page must not leave the list on a page that no longer exists.
    const page = Math.min(currentPage, totalPages);
    const startIndex = (page - 1) * itemsPerPage;
    const paginatedAgencies = filteredAgencies.slice(startIndex, startIndex + itemsPerPage);

    const handleEdit = (draftId: string) => {
        navigate(Routes.superAdmin.addAgency + `?draftId=${draftId}`);
    };

    const handleDelete = async (draftId: string) => {
        try {
            await deleteDraftAgency(draftId).unwrap();
            toast.success("Agency deleted successfully");
            refetch();
        } catch (error) {
            console.error(error);
            toast.error("Could not delete the saved agency. Try again.");
        }
    };

    return (
        <div className="min-h-[calc(100vh-200px)] space-y-6 pb-6">
            <AdminBackHeader
                title="Saved agencies"
                description="Agency applications saved to finish later."
                backLabel="Back to agency directory"
                onBack={() => navigate(Routes.superAdmin.agencies)}
                actions={<AgencySearchField label="Search saved agencies" value={searchQuery} onChange={(value) => { setSearchQuery(value); setCurrentPage(1); }} className="w-full sm:w-[300px]" />}
            />

            <AgencyListCard label="Saved agencies">
                {isDraftingAgencies ? (
                    <div aria-label="Loading saved agencies" aria-busy="true" className="divide-y divide-[#eceef0] dark:divide-white/10">
                        {Array.from({length: 4}).map((_, index) => (
                            <div key={index} className="flex items-center justify-between gap-4 px-4 py-4">
                                <Skeleton className="h-5 w-48 rounded"/>
                                <Skeleton className="h-9 w-56 rounded-[10px]"/>
                            </div>
                        ))}
                    </div>
                ) : paginatedAgencies.length > 0 ? (
                    <ul className="divide-y divide-[#eceef0] dark:divide-white/10">
                        {paginatedAgencies.map((agency) => (
                            <li key={agency.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0">
                                    <p className="truncate text-[15px] font-medium text-[#10141a] dark:text-[#f4f6f7]">{agency.draftName}</p>
                                    <p className="mt-0.5 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">{agency.createdAt ? `Saved on ${new Date(agency.createdAt).toDateString()}` : "Saved date not available"}</p>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                    <button type="button" onClick={() => handleEdit(agency.id)} className={agencyPrimaryButton}>Edit application</button>
                                    <button
                                        type="button"
                                        onClick={() => handleDelete(agency.id)}
                                        aria-label={`Delete ${agency.draftName}`}
                                        className={adminDangerOutlineButton}
                                    >
                                        <Trash2 aria-hidden="true" className="h-4 w-4"/>
                                        Delete
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="px-6 py-14 text-center">
                        <p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">No saved agencies found</p>
                        <p className="mt-1 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">{searchQuery ? "Try another search." : "Applications you save while adding an agency appear here."}</p>
                    </div>
                )}

                {!isDraftingAgencies && filteredAgencies.length > 0 && (
                    <AgencyPagination
                        summary={`Showing ${paginatedAgencies.length} of ${filteredAgencies.length} saved ${filteredAgencies.length === 1 ? "agency" : "agencies"}`}
                        page={page}
                        pages={totalPages}
                        onPage={setCurrentPage}
                    />
                )}
            </AgencyListCard>
        </div>
    );
}
