import React, { useState, useMemo, useCallback } from "react";
import { Plus, Search, Briefcase } from "lucide-react";
import { AgencyPagination, agencyPrimaryButton, agencyRowLink, agencyTh, agencyTheadRow, agencyTr } from "@/components/agency/AgencyListKit";
import { AgencyPageHeader } from "@/components/agency/AgencyShell";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ConfirmDialog, ConfirmDialogContent } from "@/components/ui/confirm-dialog";
import {
  useListServicesQuery,
  useCreateServiceMutation,
  useUpdateServiceMutation,
  useDeleteServiceMutation,
  type Service,
  type CreateServiceRequest,
} from "@/lib/api/services";
import { ServiceModal } from "./ServiceModal";

const ITEMS_PER_PAGE = 10;

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

export default function ServicesManagementPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [programFilter, setProgramFilter] = useState<"all" | "ddd" | "hha" | "sc">("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [serviceToDelete, setServiceToDelete] = useState<Service | null>(null);

  const debouncedSearch = useDebounce(searchQuery, 300);

  const { data, isLoading, isError, refetch } = useListServicesQuery({
    limit: 200,
    ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
  });

  const [createService, { isLoading: isCreating }] = useCreateServiceMutation();
  const [updateService, { isLoading: isUpdating }] = useUpdateServiceMutation();
  const [deleteService, { isLoading: isDeleting }] = useDeleteServiceMutation();

  const services = data?.services ?? [];
  const uniqueTypes = useMemo(
    () => Array.from(new Set(services.map((s) => s.type).filter(Boolean))).sort(),
    [services]
  );

  const filteredServices = useMemo(() => {
    let result = services;
    if (programFilter !== "all") {
      result = result.filter((s) => (s.program ?? "ddd") === programFilter);
    }
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.toLowerCase();
      result = result.filter(
        (s) =>
          s.name?.toLowerCase().includes(q) ||
          s.code?.toLowerCase().includes(q) ||
          s.type?.toLowerCase().includes(q)
      );
    }
    if (typeFilter !== "all") {
      result = result.filter((s) => s.type === typeFilter);
    }
    return result;
  }, [services, debouncedSearch, typeFilter, programFilter]);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(filteredServices.length / ITEMS_PER_PAGE)),
    [filteredServices.length]
  );
  const paginatedServices = useMemo(
    () =>
      filteredServices.slice(
        (currentPage - 1) * ITEMS_PER_PAGE,
        currentPage * ITEMS_PER_PAGE
      ),
    [filteredServices, currentPage]
  );

  const existingCodes = useMemo(
    () => services.map((s) => s.code).filter(Boolean),
    [services]
  );

  const handleAddService = useCallback(() => {
    setEditingService(null);
    setModalMode("create");
    setIsModalOpen(true);
  }, []);

  const handleEditService = useCallback((service: Service) => {
    setEditingService(service);
    setModalMode("edit");
    setIsModalOpen(true);
  }, []);

  const handleDeleteService = useCallback((service: Service) => {
    setServiceToDelete(service);
    setShowDeleteDialog(true);
  }, []);

  const handleConfirmDelete = useCallback(async () => {
    if (!serviceToDelete) return;
    const id = serviceToDelete.id;
    try {
      await deleteService(id).unwrap();
      setShowDeleteDialog(false);
      setServiceToDelete(null);
    } catch {
      // Error handled by RTK Query
    }
  }, [serviceToDelete, deleteService]);

  const handleTypeFilter = useCallback((type: string) => {
    setTypeFilter(type);
    setCurrentPage(1);
  }, []);
  const handleProgramFilter = useCallback((program: "all" | "ddd" | "hha" | "sc") => {
    setProgramFilter(program);
    setCurrentPage(1);
  }, []);

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  }, []);

  const handleSaveService = useCallback(
    async (payload: CreateServiceRequest) => {
      if (modalMode === "create") {
        await createService(payload).unwrap();
      } else if (editingService) {
        await updateService({
          serviceId: editingService.id,
          data: payload,
        }).unwrap();
      }
    },
    [modalMode, editingService, createService, updateService]
  );

  const isBusy = isLoading || isCreating || isUpdating || isDeleting;

  return (
    <div className="min-h-[calc(100vh-200px)]">
      <AgencyPageHeader
        icon={Briefcase}
        title="Services"
        description="Services that can be assigned to clients for billing and reporting."
        className="mb-6"
        actions={
          <button type="button" onClick={handleAddService} disabled={isBusy} className={agencyPrimaryButton}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            Add service
          </button>
        }
      />

      {/* Main Card */}
      <div className="relative overflow-hidden rounded-[16px] border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b]">
        <div className="relative p-4 sm:p-[19px]">
          {/* Section Header */}
          <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="flex flex-col gap-[4px]">
              <h2 className="text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                Service catalog
              </h2>
              <p className="text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">
                Filter by program and type, or search by name or code.
              </p>
            </div>

            {/* Search Bar */}
            <div className="relative flex h-10 w-full items-center gap-2.5 overflow-hidden rounded-[10px] border border-[#dcdfe2] bg-white pl-3.5 pr-4 focus-within:border-[#007679] focus-within:ring-2 focus-within:ring-[#007679]/15 dark:border-white/15 dark:bg-[#151c22] sm:w-[320px]">
              <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-[#6b737a]" />
              <Input
                value={searchQuery}
                onChange={handleSearchChange}
                placeholder="Search by name, code, or type"
                className="h-[20px] border-0 bg-transparent px-0 py-0 text-[14px] leading-[1.4] text-[#10141a] dark:text-[#f4f6f7] placeholder:text-[#5b636b] dark:placeholder:text-[#9aa4a8] shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
              />
            </div>
          </div>

          {/* Program Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {(["all", "ddd", "hha", "sc"] as const).map((program) => (
              <button
                type="button"
                key={program}
                onClick={() => handleProgramFilter(program)}
                aria-pressed={programFilter === program}
                className={cn(
                  "inline-flex h-9 cursor-pointer items-center justify-center rounded-[10px] px-3.5 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679]",
                  programFilter === program
                    ? "bg-[#003839] font-medium text-white dark:bg-[#0f7e7d]"
                    : "border border-[#dcdfe2] text-[#4b535b] hover:bg-[#f4f6f7] dark:border-white/15 dark:text-[#9aa4a8] dark:hover:bg-white/5",
                )}
              >
                {program === "all" ? "All programs" : program.toUpperCase()}
              </button>
            ))}
          </div>

          {/* Type Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 mb-6">
            <button
              type="button"
              onClick={() => handleTypeFilter("all")}
              aria-pressed={typeFilter === "all"}
              className={cn(
                "inline-flex h-9 cursor-pointer items-center justify-center rounded-[10px] px-3.5 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679]",
                typeFilter === "all"
                  ? "bg-[#003839] font-medium text-white dark:bg-[#0f7e7d]"
                  : "border border-[#dcdfe2] text-[#4b535b] hover:bg-[#f4f6f7] dark:border-white/15 dark:text-[#9aa4a8] dark:hover:bg-white/5",
              )}
            >
              All
            </button>
            {uniqueTypes.map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => handleTypeFilter(t)}
                aria-pressed={typeFilter === t}
                className={cn(
                  "inline-flex h-9 cursor-pointer items-center justify-center rounded-[10px] px-3.5 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679]",
                  typeFilter === t
                    ? "bg-[#003839] font-medium text-white dark:bg-[#0f7e7d]"
                    : "border border-[#dcdfe2] text-[#4b535b] hover:bg-[#f4f6f7] dark:border-white/15 dark:text-[#9aa4a8] dark:hover:bg-white/5",
                )}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Loading State */}
          {isLoading && (
            <div className="py-12 text-center">
              <div className="inline-block h-12 w-12 animate-spin rounded-full border-4 border-solid border-[#007679] dark:border-[#7fd3d3] border-r-transparent" />
              <p className="mt-4 text-sm text-[#5b636b] dark:text-[#9aa4a8]">Loading services...</p>
            </div>
          )}

          {/* Error State */}
          {!isLoading && isError && (
            <div className="py-12 text-center">
              <p className="text-[#b42318] dark:text-[#f8a1a1] mb-4">Failed to load services. Please try again.</p>
              <button
                type="button"
                onClick={() => refetch()}
                className="px-4 py-2 bg-[#003839] dark:bg-[#0f7e7d] text-white rounded-lg hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {/* Services Table */}
          {!isLoading && !isError && (
            <div className="overflow-x-auto">
              {paginatedServices.length === 0 ? (
                <div className="py-12 text-center">
                  <Briefcase className="w-16 h-16 text-[#5b636b] dark:text-[#9aa4a8] mx-auto mb-4" />
                  <p className="text-[14px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">
                    {searchQuery || typeFilter !== "all" || programFilter !== "all"
                      ? "No services match your filters."
                      : "No services yet. Add your first service to get started."}
                  </p>
                </div>
              ) : (
                <table className="w-full">
                  <thead>
                    <tr className={agencyTheadRow}>
                      <th scope="col" className={agencyTh}>
                        Name
                      </th>
                      <th scope="col" className={agencyTh}>
                        Code
                      </th>
                      <th scope="col" className={agencyTh}>
                        Program
                      </th>
                      <th scope="col" className={agencyTh}>
                        Type
                      </th>
                      <th scope="col" className={cn(agencyTh, "text-right")}>
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedServices.map((service) => (
                      <tr
                        key={service.id}
                        className={agencyTr}
                      >
                        <td className="px-4 py-3">
                          <p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            {service.name}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-[14px] text-[#10141a] dark:text-[#e6eaec]">
                            {service.code}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex h-6 items-center rounded-[6px] bg-[#e0f3f3] px-2 text-[12px] font-medium text-[#005c5e] dark:bg-[#0f7e7d]/20 dark:text-[#7fd3d3]">
                            {(service.program ?? "ddd").toUpperCase()}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-[14px] text-[#10141a] dark:text-[#e6eaec]">
                            {service.type}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-4">
                            <button type="button" onClick={() => handleEditService(service)} disabled={isBusy} className={agencyRowLink}>
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteService(service)}
                              disabled={isBusy}
                              className={cn(agencyRowLink, "text-[#b42318] hover:text-[#9a1d14] dark:text-[#f8a1a1]")}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {!isLoading && !isError && paginatedServices.length > 0 && (
            <div className="-mx-4 -mb-4 mt-2 sm:-mx-[19px] sm:-mb-[19px]">
              <AgencyPagination
                summary={`Showing ${paginatedServices.length} of ${filteredServices.length} service${filteredServices.length === 1 ? "" : "s"}`}
                page={currentPage}
                pages={totalPages}
                onPage={setCurrentPage}
              />
            </div>
          )}
        </div>
      </div>

      {/* Create/Edit Modal */}
      <ServiceModal
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        mode={modalMode}
        initialData={editingService ?? undefined}
        existingTypes={uniqueTypes}
        existingCodes={existingCodes}
        onSave={handleSaveService}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <ConfirmDialogContent
          title="Delete service?"
          description={`Delete "${serviceToDelete?.name ?? "this service"}"? This service may be assigned to clients. Deleting it cannot be undone.`}
          confirmText="Delete service"
          cancelText="Keep"
          onConfirm={handleConfirmDelete}
          onCancel={() => {
            setShowDeleteDialog(false);
            setServiceToDelete(null);
          }}
          isLoading={isDeleting}
          loadingText="Deleting..."
        />
      </ConfirmDialog>
    </div>
  );
}
