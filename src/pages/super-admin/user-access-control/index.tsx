import { agencyPrimaryButton } from "@/components/agency/AgencyListKit";
import { AgencyPageHeader } from "@/components/agency/AgencyShell";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ConfirmDialog,
  ConfirmDialogContent,
} from "@/components/ui/confirm-dialog";
import UserAccessModal from "./UserAccessModal";
import SuccessModal from "./SuccessModal";
import ErrorDialog from "./ErrorDialog";
import {
  createSuperAdminUser,
  getSuperAdminAccessConfig,
  listAssignableAgencies,
  listSuperAdminUsers,
  removeSuperAdminUser,
  updateSuperAdminUser,
  type SuperAdminAccessConfig,
  type SuperAdminUser,
} from "@/lib/api/super-admin-users";
import type { UserAccessFormValue } from "./userAccessTypes";
import { useAuth } from "@/utils/auth";
import { useAppDispatch } from "@/store/redux/hooks";
import { refreshCommittedAccessProfile } from "./postCommitAccessRefresh";
import { resetSuperAdminCaches } from "./resetSuperAdminCaches";

type AgencyOption = { id: string; name: string; status?: string };
const PAGE_SIZE = 10;

function normalizeUser(user: SuperAdminUser): SuperAdminUser {
  return {
    ...user,
    role: user.role || "Super Admin",
    roleTemplate: user.roleTemplate || "custom",
    accessList: user.accessList || [],
    agencyScope: user.agencyScope || "all",
    agencyIds: user.agencyIds || [],
  };
}

function TableSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading users"
      className="space-y-3 px-2 py-4"
    >
      {Array.from({ length: 5 }).map((_, index) => (
        <div
          key={index}
          className="grid grid-cols-4 gap-4 rounded-xl border border-[#e4e7ea] dark:border-white/10 p-4"
        >
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-20 justify-self-end" />
        </div>
      ))}
    </div>
  );
}

export default function UserAccessControlPage() {
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [config, setConfig] = useState<SuperAdminAccessConfig | null>(null);
  const [users, setUsers] = useState<SuperAdminUser[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    total: null as number | null,
    totalPages: null as number | null,
    hasMore: false,
    nextCursor: null as string | null,
  });
  const [page, setPage] = useState(1);
  const [userCursors, setUserCursors] = useState<Array<string | null>>([null]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isConfigLoading, setIsConfigLoading] = useState(true);
  const [error, setError] = useState("");
  const [configError, setConfigError] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editingUser, setEditingUser] = useState<SuperAdminUser | null>(null);
  const [agencies, setAgencies] = useState<AgencyOption[]>([]);
  const [agencySearch, setAgencySearch] = useState("");
  const [debouncedAgencySearch, setDebouncedAgencySearch] = useState("");
  const [agencyCursor, setAgencyCursor] = useState<string | null>(null);
  const [isAgencyPageLoading, setIsAgencyPageLoading] = useState(false);
  const [isAgencyHydrationLoading, setIsAgencyHydrationLoading] =
    useState(false);
  const [agencyPageError, setAgencyPageError] = useState("");
  const [agencyHydrationError, setAgencyHydrationError] = useState("");
  const [pendingHydrationIds, setPendingHydrationIds] = useState<string[]>([]);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [successUserName, setSuccessUserName] = useState("");
  const [accessRefreshWarning, setAccessRefreshWarning] = useState("");
  const [isRetryingAccessRefresh, setIsRetryingAccessRefresh] = useState(false);
  const [showRemoveDialog, setShowRemoveDialog] = useState(false);
  const [userToRemove, setUserToRemove] = useState<SuperAdminUser | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [showErrorDialog, setShowErrorDialog] = useState(false);
  const [errorTitle, setErrorTitle] = useState("Error");
  const [errorMessage, setErrorMessage] = useState("");
  const agencyPageAbortRef = useRef<AbortController | null>(null);
  const agencyHydrationAbortRef = useRef<AbortController | null>(null);
  const agencyPageRequestRef = useRef(0);
  const agencyHydrationRequestRef = useRef(0);
  const userRequestRef = useRef(0);
  const configRequestRef = useRef(0);
  const selectedAgencyIdsRef = useRef<string[]>([]);
  const accessRefreshSessionRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
      setUserCursors([null]);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedAgencySearch(agencySearch.trim()),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [agencySearch]);

  const userCursor = userCursors[page - 1] || undefined;

  const loadUsers = useCallback(async ({
    shouldApply = () => true,
    showLoading = true,
    showError = true,
  }: {
    shouldApply?: () => boolean;
    showLoading?: boolean;
    showError?: boolean;
  } = {}): Promise<boolean> => {
    const requestId = ++userRequestRef.current;
    if (showLoading) setIsLoading(true);
    if (showError) setError("");
    try {
      const response = await listSuperAdminUsers({
        cursor: userCursor,
        limit: PAGE_SIZE,
        search: debouncedSearch,
        isActive: true,
      });
      if (requestId !== userRequestRef.current || !shouldApply()) return false;
      setUsers(response.data.map(normalizeUser));
      setPagination({
        page,
        total: response.pagination.total,
        totalPages: response.pagination.totalPages,
        hasMore: response.pagination.hasMore,
        nextCursor: response.pagination.nextCursor,
      });
      setUserCursors((current) => {
        const next = current.slice(0, page);
        if (response.pagination.hasMore && response.pagination.nextCursor) {
          next[page] = response.pagination.nextCursor;
        }
        return next;
      });
      return true;
    } catch (caught) {
      if (requestId !== userRequestRef.current || !shouldApply()) return false;
      if (showError) {
        setError(
          caught instanceof Error
            ? caught.message
            : "Unable to load user access.",
        );
      }
      return false;
    } finally {
      if (requestId === userRequestRef.current && showLoading) {
        setIsLoading(false);
      }
    }
  }, [debouncedSearch, page, userCursor]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);
  const loadConfig = useCallback(async () => {
    const requestId = ++configRequestRef.current;
    setIsConfigLoading(true);
    setConfigError("");
    try {
      const nextConfig = await getSuperAdminAccessConfig();
      if (requestId === configRequestRef.current) setConfig(nextConfig);
    } catch (caught) {
      if (requestId === configRequestRef.current)
        setConfigError(
          caught instanceof Error
            ? caught.message
            : "Unable to load access configuration.",
        );
    } finally {
      if (requestId === configRequestRef.current) setIsConfigLoading(false);
    }
  }, []);
  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);
  useEffect(() => () => {
    userRequestRef.current += 1;
    configRequestRef.current += 1;
    agencyPageAbortRef.current?.abort();
    agencyHydrationAbortRef.current?.abort();
  }, []);

  const mergeAgencies = (
    current: AgencyOption[],
    incoming: AgencyOption[],
    replace: boolean,
  ) => {
    const merged = new Map(
      (replace ? [] : current).map((agency) => [agency.id, agency]),
    );
    incoming.forEach((agency) => merged.set(agency.id, agency));
    return Array.from(merged.values());
  };

  const requestAgencyPage = useCallback(
    async ({
      cursor,
      append = false,
    }: { cursor?: string; append?: boolean } = {}) => {
      agencyPageAbortRef.current?.abort();
      const controller = new AbortController();
      agencyPageAbortRef.current = controller;
      const requestId = ++agencyPageRequestRef.current;
      setIsAgencyPageLoading(true);
      setAgencyPageError("");
      try {
        const response = await listAssignableAgencies({
          search: debouncedAgencySearch,
          cursor,
          limit: 50,
          signal: controller.signal,
        });
        if (requestId !== agencyPageRequestRef.current) return;
        setAgencies((current) => {
          const retained = append
            ? current
            : current.filter((agency) =>
                selectedAgencyIdsRef.current.includes(agency.id),
              );
          return mergeAgencies(retained, response.agencies, false);
        });
        setAgencyCursor(response.nextCursor);
      } catch (caught) {
        if (controller.signal.aborted) return;
        if (requestId === agencyPageRequestRef.current)
          setAgencyPageError(
            caught instanceof Error
              ? caught.message
              : "Unable to load agencies.",
          );
      } finally {
        if (requestId === agencyPageRequestRef.current)
          setIsAgencyPageLoading(false);
      }
    },
    [debouncedAgencySearch],
  );

  const hydrateAgencyIds = useCallback(async (ids: string[]) => {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (!uniqueIds.length) {
      setPendingHydrationIds([]);
      return;
    }
    agencyHydrationAbortRef.current?.abort();
    const controller = new AbortController();
    agencyHydrationAbortRef.current = controller;
    const requestId = ++agencyHydrationRequestRef.current;
    setPendingHydrationIds(uniqueIds);
    setIsAgencyHydrationLoading(true);
    setAgencyHydrationError("");
    try {
      const chunks: string[][] = [];
      for (let index = 0; index < uniqueIds.length; index += 50)
        chunks.push(uniqueIds.slice(index, index + 50));
      const pages = await Promise.all(
        chunks.map((chunk) =>
          listAssignableAgencies({
            ids: chunk,
            limit: 50,
            signal: controller.signal,
          }),
        ),
      );
      if (requestId !== agencyHydrationRequestRef.current) return;
      setAgencies((current) =>
        mergeAgencies(
          current,
          pages.flatMap((entry) => entry.agencies),
          false,
        ),
      );
      setPendingHydrationIds([]);
    } catch (caught) {
      if (controller.signal.aborted) return;
      if (requestId === agencyHydrationRequestRef.current)
        setAgencyHydrationError(
          caught instanceof Error
            ? caught.message
            : "Unable to load selected agencies.",
        );
    } finally {
      if (requestId === agencyHydrationRequestRef.current)
        setIsAgencyHydrationLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;
    void requestAgencyPage();
    return () => agencyPageAbortRef.current?.abort();
  }, [debouncedAgencySearch, isModalOpen, requestAgencyPage]);

  useEffect(() => {
    if (
      !isModalOpen ||
      modalMode !== "edit" ||
      !editingUser ||
      editingUser.agencyScope !== "selected"
    )
      return;
    void hydrateAgencyIds(editingUser.agencyIds);
    return () => agencyHydrationAbortRef.current?.abort();
  }, [editingUser, hydrateAgencyIds, isModalOpen, modalMode]);

  const openCreate = () => {
    selectedAgencyIdsRef.current = [];
    setPendingHydrationIds([]);
    setEditingUser(null);
    setModalMode("create");
    setAgencySearch("");
    setDebouncedAgencySearch("");
    setAgencies([]);
    setAgencyPageError("");
    setAgencyHydrationError("");
    setIsModalOpen(true);
  };
  const openEdit = (user: SuperAdminUser) => {
    selectedAgencyIdsRef.current =
      user.agencyScope === "selected" ? user.agencyIds : [];
    setPendingHydrationIds(selectedAgencyIdsRef.current);
    setEditingUser(user);
    setModalMode("edit");
    setAgencySearch("");
    setDebouncedAgencySearch("");
    setAgencies([]);
    setAgencyPageError("");
    setAgencyHydrationError("");
    setIsModalOpen(true);
  };

  const handleModalOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      agencyPageAbortRef.current?.abort();
      agencyHydrationAbortRef.current?.abort();
      agencyPageRequestRef.current += 1;
      agencyHydrationRequestRef.current += 1;
    }
    setIsModalOpen(nextOpen);
  };

  const runCurrentAdminAccessRefresh = async (sessionId: number) => {
    try {
      const refreshed = await refreshCommittedAccessProfile({
        refreshProfile,
        resetCaches: () => resetSuperAdminCaches(dispatch),
      });
      if (refreshed) {
        const refreshedAccess = refreshed.profile?.accessList;
        if (!refreshedAccess?.includes("User Access Control")) {
          setIsSuccessModalOpen(false);
          navigate("/super-admin/dashboard", { replace: true });
          return;
        }
        if (sessionId !== accessRefreshSessionRef.current) return;
        const reloaded = await loadUsers({
          shouldApply: () => sessionId === accessRefreshSessionRef.current,
          showLoading: false,
          showError: false,
        });
        if (sessionId !== accessRefreshSessionRef.current) return;
        setAccessRefreshWarning(
          reloaded
            ? ""
            : "Your access was refreshed, but the administrator list could not be reloaded. Retry before continuing.",
        );
      } else if (sessionId === accessRefreshSessionRef.current) {
        setAccessRefreshWarning(
          "Your changes were saved, but your access could not be refreshed. Retry before continuing.",
        );
      }
    } finally {
      if (sessionId === accessRefreshSessionRef.current) {
        setIsRetryingAccessRefresh(false);
      }
    }
  };

  const startCommittedAccessRefresh = () => {
    const sessionId = ++accessRefreshSessionRef.current;
    setAccessRefreshWarning("");
    setIsRetryingAccessRefresh(true);
    void runCurrentAdminAccessRefresh(sessionId);
  };

  const retryCurrentAccessRefresh = () => {
    if (!isSuccessModalOpen || !accessRefreshWarning || isRetryingAccessRefresh)
      return;
    const sessionId = accessRefreshSessionRef.current;
    setAccessRefreshWarning("");
    setIsRetryingAccessRefresh(true);
    void runCurrentAdminAccessRefresh(sessionId);
  };

  const handleSuccessModalOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      accessRefreshSessionRef.current += 1;
      setAccessRefreshWarning("");
      setIsRetryingAccessRefresh(false);
    }
    setIsSuccessModalOpen(nextOpen);
  };

  const saveUser = async (data: UserAccessFormValue) => {
    let refreshSignedInUser = false;
    try {
      if (modalMode === "create")
        await createSuperAdminUser({ ...data, phone: "" });
      else if (editingUser) {
        const { email: _email, password, ...updateData } = data;
        await updateSuperAdminUser(editingUser.id, {
          ...updateData,
          ...(password.trim() ? { password } : {}),
        });
        refreshSignedInUser =
          editingUser.uid === user?.uid || editingUser.id === user?.uid;
      }
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : "Unable to save user.";
      setErrorTitle(modalMode === "create" ? "Create failed" : "Update failed");
      setErrorMessage(message);
      setShowErrorDialog(true);
      throw caught;
    }
    accessRefreshSessionRef.current += 1;
    setAccessRefreshWarning("");
    setIsRetryingAccessRefresh(false);
    setSuccessUserName(data.name);
    setIsSuccessModalOpen(true);
    if (refreshSignedInUser) {
      startCommittedAccessRefresh();
    } else {
      await loadUsers();
    }
  };

  const confirmRemove = async () => {
    if (!userToRemove) return;
    setIsRemoving(true);
    try {
      await removeSuperAdminUser(userToRemove.id);
      await loadUsers();
      setShowRemoveDialog(false);
      setUserToRemove(null);
    } catch (caught) {
      setErrorTitle("Delete failed");
      setErrorMessage(
        caught instanceof Error ? caught.message : "Unable to remove user.",
      );
      setShowErrorDialog(true);
    } finally {
      setIsRemoving(false);
    }
  };

  const modalInitialData = useMemo(
    () =>
      editingUser
        ? {
            name: editingUser.name,
            email: editingUser.email,
            password: "",
            role: editingUser.role,
            roleTemplate: editingUser.roleTemplate,
            accessList: editingUser.accessList,
            agencyScope: editingUser.agencyScope,
            agencyIds: editingUser.agencyIds,
          }
        : undefined,
    [editingUser],
  );
  const defaultAgencyScope = useMemo(
    () =>
      config?.canAssignAllAgencies
        ? { agencyScope: "all" as const, agencyIds: [] }
        : { agencyScope: "selected" as const, agencyIds: [] },
    [config?.canAssignAllAgencies],
  );
  const isInitialLoading = (isLoading && users.length === 0) || isConfigLoading;
  const isAgenciesLoading = isAgencyPageLoading || isAgencyHydrationLoading;

  return (
    <div className="min-h-[calc(100vh-200px)] space-y-6">
      <AgencyPageHeader
        icon={ShieldCheck}
        title="User access control"
        description="Create focused roles and keep every administrator inside the right agency boundary."
        actions={
          <button type="button" onClick={openCreate} disabled={!config || isLoading} className={agencyPrimaryButton}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            New Access
          </button>
        }
      />

      <section className="overflow-hidden rounded-[16px] border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b]">
        <div className="flex flex-col gap-4 border-b border-[#e4e7ea] dark:border-white/10 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div>
            <h2 className="flex items-center gap-2 text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
              <ShieldCheck className="h-5 w-5 text-[#007679] dark:text-[#7fd3d3]" />
              Administrator access
            </h2>
            <p className="mt-1 text-[12px] text-[#4b535b] dark:text-[#9aa4a8]">
              {pagination.total === null
                ? `${users.length} account${users.length === 1 ? "" : "s"} shown`
                : `${pagination.total} active account${pagination.total === 1 ? "" : "s"}`}
            </p>
          </div>
          <div className="relative w-full sm:w-[320px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5b636b] dark:text-[#9aa4a8]" />
            <Input
              aria-label="Search users"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name or email"
              className="h-10 rounded-[10px] border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#151c22] pl-10 pr-4 text-[14px] focus-visible:ring-[#007679]/30"
            />
          </div>
        </div>
      {isInitialLoading ? (
          <TableSkeleton />
        ) : error || configError ? (
          <div role="alert" className="p-10 text-center">
            <p className="text-[13px] font-semibold text-[#b42318] dark:text-[#f8a1a1]">
              {error || configError}
            </p>
            <button
              onClick={() => {
                void loadUsers();
                if (!config) void loadConfig();
              }}
              className="mt-4 rounded-[10px] border border-[#007679] dark:border-[#7fd3d3] px-4 py-2 text-[12px] font-semibold text-[#007679] dark:text-[#7fd3d3]"
            >
              Try again
            </button>
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
              No administrators found
            </p>
            <p className="mt-1 text-[12px] text-[#4b535b] dark:text-[#9aa4a8]">
              Try a different search or create a new access level.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead>
                <tr className="border-y border-[#eceef0] bg-[#f8f9fa] dark:border-white/10 dark:bg-white/5">
                  {[
                    "User",
                    "Role",
                    "Permissions",
                    "Agency access",
                    "Actions",
                  ].map((label) => (
                    <th
                      key={label}
                      scope="col"
                      className={`px-5 py-2.5 text-[13px] font-normal text-[#4b535b] dark:text-[#9aa4a8] ${label === "Actions" ? "text-right" : "text-left"}`}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr
                    key={user.id}
                    className="border-b border-[#eceef0] dark:border-white/10 transition-colors last:border-b-0 hover:bg-[#f8f9fa] dark:hover:bg-white/5"
                  >
                    <td className="px-5 py-4">
                      <p className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                        {user.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#4b535b] dark:text-[#9aa4a8]">
                        {user.email}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                      {user.role}
                    </td>
                    <td className="px-5 py-4 text-[12px] text-[#4b535b] dark:text-[#9aa4a8]">
                      {user.accessList.length} permissions
                    </td>
                    <td className="px-5 py-4">
                      <span className="rounded-[6px] bg-[#e0f3f3] dark:bg-[#0f7e7d]/20 px-2 py-1 text-[12px] font-medium text-[#005c5e] dark:text-[#7fd3d3]">
                        {user.agencyScope === "all"
                          ? "All agencies"
                          : `${user.agencyIds.length} agencies`}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          aria-label={`Remove user ${user.name}`}
                          onClick={() => {
                            setUserToRemove(user);
                            setShowRemoveDialog(true);
                          }}
                          className="cursor-pointer rounded-[10px] border border-[#f0b8b3] dark:border-[#ff6b5e]/40 px-3 py-2 text-[12px] font-semibold text-[#b42318] dark:text-[#f8a1a1] hover:bg-[#fdf2f1] dark:hover:bg-[#ff6b5e]/10"
                        >
                          Remove
                        </button>
                        <button
                          aria-label={`Edit user ${user.name}`}
                          onClick={() => openEdit(user)}
                          className="cursor-pointer rounded-[10px] border border-[#dcdfe2] dark:border-white/15 px-3 py-2 text-[12px] font-semibold text-[#10141a] dark:text-[#f4f6f7] hover:bg-[#f4f6f7] dark:hover:bg-white/5"
                        >
                          Edit user
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      {!isInitialLoading && !error && !configError && (page > 1 || pagination.hasMore) && (
          <div className="flex items-center justify-center gap-3 border-t border-[#e4e7ea] dark:border-white/10 px-5 py-4">
            <button
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e4e7ea] dark:border-white/10 disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-[12px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
              Page {pagination.page}
            </span>
            <button
              aria-label="Next page"
              disabled={!pagination.hasMore}
              onClick={() => {
                if (!pagination.nextCursor) return;
                setUserCursors((current) => {
                  const next = [...current];
                  next[page] = pagination.nextCursor;
                  return next;
                });
                setPage((value) => value + 1);
              }}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e4e7ea] dark:border-white/10 disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </section>

      <UserAccessModal
        open={isModalOpen}
        onOpenChange={handleModalOpenChange}
        mode={modalMode}
        config={config || undefined}
        initialData={modalInitialData}
        onSave={saveUser}
        agencies={agencies}
        agencySearch={agencySearch}
        isAgenciesLoading={isAgenciesLoading}
        hasMoreAgencies={Boolean(agencyCursor)}
        agencyPageError={agencyPageError}
        agencyHydrationError={agencyHydrationError}
        defaultAgencyScope={defaultAgencyScope}
        onAgencySearchChange={setAgencySearch}
        onLoadMoreAgencies={() => {
          if (agencyCursor)
            void requestAgencyPage({ cursor: agencyCursor, append: true });
        }}
        onRetryAgencyPage={() => {
          void requestAgencyPage();
        }}
        onRetryAgencyHydration={() => {
          if (pendingHydrationIds.length)
            void hydrateAgencyIds(pendingHydrationIds);
        }}
      />
      <SuccessModal
        open={isSuccessModalOpen}
        onOpenChange={handleSuccessModalOpenChange}
        userName={successUserName}
        mode={modalMode}
        warning={accessRefreshWarning}
        isRetrying={isRetryingAccessRefresh}
        onRetry={retryCurrentAccessRefresh}
      />
      <ErrorDialog
        open={showErrorDialog}
        onOpenChange={setShowErrorDialog}
        title={errorTitle}
        message={errorMessage}
      />
      <ConfirmDialog open={showRemoveDialog} onOpenChange={setShowRemoveDialog}>
        <ConfirmDialogContent
          title="Delete User?"
          description={`Are you sure you want to permanently delete ${userToRemove?.name || "this user"}? This action cannot be undone.`}
          confirmText="Yes, Delete Permanently"
          cancelText="No, Keep It"
          onConfirm={confirmRemove}
          onCancel={() => setShowRemoveDialog(false)}
          isLoading={isRemoving}
          loadingText="Deleting..."
        />
      </ConfirmDialog>
    </div>
  );
}
