import React, { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, RefreshCw, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getSuperAdminAccessConfig,
  type RoleTemplateKey,
  type SuperAdminAccessConfig,
} from "@/lib/api/super-admin-users";
import RolePermissionsFields from "./RolePermissionsFields";
import AgencyScopeField from "./AgencyScopeField";
import type { UserAccessFormValue } from "./userAccessTypes";

interface UserAccessInitialData {
  name: string;
  email: string;
  password: string;
  role?: string;
  roleTemplate?: RoleTemplateKey;
  accessList: string[];
  agencyScope?: UserAccessFormValue["agencyScope"];
  agencyIds?: string[];
}

interface UserAccessModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  config?: SuperAdminAccessConfig;
  initialData?: UserAccessInitialData;
  onSave: (data: UserAccessFormValue) => Promise<void>;
  agencies?: Array<{ id: string; name: string; status?: string }>;
  agencySearch?: string;
  isAgenciesLoading?: boolean;
  hasMoreAgencies?: boolean;
  agencyPageError?: string;
  agencyHydrationError?: string;
  defaultAgencyScope?: Pick<UserAccessFormValue, "agencyScope" | "agencyIds">;
  onAgencySearchChange?: (search: string) => void;
  onLoadMoreAgencies?: () => void;
  onRetryAgencyPage?: () => void;
  onRetryAgencyHydration?: () => void;
}

type RoleAccessValue = Pick<
  UserAccessFormValue,
  "role" | "roleTemplate" | "accessList"
>;

const EMPTY_ROLE_ACCESS: RoleAccessValue = {
  role: "",
  roleTemplate: "custom",
  accessList: [],
};
const DEFAULT_AGENCY_ACCESS = {
  agencyScope: "all" as const,
  agencyIds: [] as string[],
};

function roleAccessFromInitialData(
  initialData?: UserAccessInitialData,
): RoleAccessValue {
  if (!initialData) return { ...EMPTY_ROLE_ACCESS };

  return {
    role: initialData.role || "Super Admin",
    roleTemplate: initialData.roleTemplate || "custom",
    accessList: [...initialData.accessList],
  };
}

function normalizeRoleAccess(
  value: RoleAccessValue,
  config: SuperAdminAccessConfig,
): RoleAccessValue {
  const selectedPermissions = new Set(value.accessList);

  return {
    ...value,
    accessList: config.accessScopes.filter((permission) =>
      selectedPermissions.has(permission),
    ),
  };
}

export default function UserAccessModal({
  open,
  onOpenChange,
  mode,
  config,
  initialData,
  onSave,
  agencies = [],
  agencySearch = "",
  isAgenciesLoading = false,
  hasMoreAgencies = false,
  agencyPageError = "",
  agencyHydrationError = "",
  defaultAgencyScope = DEFAULT_AGENCY_ACCESS,
  onAgencySearchChange = () => undefined,
  onLoadMoreAgencies = () => undefined,
  onRetryAgencyPage = () => undefined,
  onRetryAgencyHydration = () => undefined,
}: UserAccessModalProps) {
  const [name, setName] = useState(initialData?.name || "");
  const [email, setEmail] = useState(initialData?.email || "");
  const [password, setPassword] = useState(initialData?.password || "");
  const [roleAccess, setRoleAccess] = useState<RoleAccessValue>(() =>
    roleAccessFromInitialData(initialData),
  );
  const [agencyAccess, setAgencyAccess] = useState(() => ({
    agencyScope: initialData?.agencyScope || defaultAgencyScope.agencyScope,
    agencyIds: [...(initialData?.agencyIds || defaultAgencyScope.agencyIds)],
  }));
  const [resolvedConfig, setResolvedConfig] =
    useState<SuperAdminAccessConfig | null>(config || null);
  const [configError, setConfigError] = useState("");
  const [isConfigLoading, setIsConfigLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [popoverContainer, setPopoverContainer] =
    useState<HTMLDivElement | null>(null);
  const previousOpenRef = useRef(false);
  const configRequestRef = useRef(0);
  const saveInFlightRef = useRef(false);
  const sessionGenerationRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    if (config) {
      setResolvedConfig(config);
      setConfigError("");
    }
  }, [config]);

  const loadConfig = async () => {
    if (config) return;
    const requestId = configRequestRef.current + 1;
    configRequestRef.current = requestId;
    setIsConfigLoading(true);
    setConfigError("");

    try {
      const nextConfig = await getSuperAdminAccessConfig();
      if (configRequestRef.current === requestId) {
        setResolvedConfig(nextConfig);
      }
    } catch (error) {
      if (configRequestRef.current === requestId) {
        setConfigError(
          error instanceof Error
            ? error.message
            : "Unable to load role configuration.",
        );
      }
    } finally {
      if (configRequestRef.current === requestId) {
        setIsConfigLoading(false);
      }
    }
  };

  useEffect(() => {
    const justOpened = open && !previousOpenRef.current;

    if (justOpened) {
      sessionGenerationRef.current += 1;
      setName(initialData?.name || "");
      setEmail(initialData?.email || "");
      setPassword(initialData?.password || "");
      const nextRoleAccess = roleAccessFromInitialData(initialData);
      const activeConfig = config || resolvedConfig;
      setRoleAccess(
        activeConfig
          ? normalizeRoleAccess(nextRoleAccess, activeConfig)
          : nextRoleAccess,
      );
      setAgencyAccess({
        agencyScope: initialData?.agencyScope || defaultAgencyScope.agencyScope,
        agencyIds: [
          ...(initialData?.agencyIds || defaultAgencyScope.agencyIds),
        ],
      });
      setShowPassword(false);
      setIsSaving(saveInFlightRef.current);

      if (!config && !resolvedConfig) {
        void loadConfig();
      }
    }

    previousOpenRef.current = open;
  }, [config, defaultAgencyScope, initialData, open, resolvedConfig]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      configRequestRef.current += 1;
    };
  }, []);

  const handleGeneratePassword = () => {
    const chars =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*";
    let newPassword = "";
    for (let index = 0; index < 12; index += 1) {
      newPassword += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPassword(newPassword);
  };

  const normalizedRoleAccess = resolvedConfig
    ? normalizeRoleAccess(roleAccess, resolvedConfig)
    : roleAccess;
  const customTitleLength = normalizedRoleAccess.role.trim().length;
  const roleIsInvalid =
    customTitleLength === 0 ||
    (normalizedRoleAccess.roleTemplate === "custom" &&
      (customTitleLength < 2 || customTitleLength > 60));
  const saveIsDisabled =
    isSaving ||
    saveInFlightRef.current ||
    isConfigLoading ||
    !resolvedConfig ||
    roleIsInvalid ||
    normalizedRoleAccess.accessList.length === 0 ||
    (agencyAccess.agencyScope === "selected" &&
      agencyAccess.agencyIds.length === 0);

  const handleSave = async () => {
    if (saveIsDisabled || saveInFlightRef.current) return;

    const saveSession = sessionGenerationRef.current;
    saveInFlightRef.current = true;
    setIsSaving(true);
    try {
      await onSave({
        name,
        email,
        password,
        role: normalizedRoleAccess.role.trim(),
        roleTemplate: normalizedRoleAccess.roleTemplate,
        accessList: [...normalizedRoleAccess.accessList],
        agencyScope: agencyAccess.agencyScope,
        agencyIds:
          agencyAccess.agencyScope === "all"
            ? []
            : [...new Set(agencyAccess.agencyIds)],
      });
      if (sessionGenerationRef.current === saveSession) {
        onOpenChange(false);
      }
    } catch (error) {
      console.error("Error saving user:", error);
      // Keep the modal open so the same form can be retried.
    } finally {
      saveInFlightRef.current = false;
      if (mountedRef.current) setIsSaving(false);
    }
  };

  const handleClose = () => {
    if (!saveInFlightRef.current) onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen || !saveInFlightRef.current) onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        ref={setPopoverContainer}
        className="flex h-[min(940px,calc(100vh-24px))] w-[min(720px,calc(100vw-24px))] max-w-[720px] flex-col gap-0 rounded-[16px] border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] p-0 shadow-[0_24px_70px_rgba(21,54,55,0.18)] sm:h-[min(940px,calc(100vh-40px))] sm:rounded-[16px] md:!left-auto md:!right-6 md:!translate-x-0"
        showCloseButton={false}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#e4e7ea] dark:border-white/10 px-5 py-4 sm:px-7 sm:py-5">
          <div className="space-y-0.5">
            <DialogTitle className="text-[20px] font-semibold leading-7 text-[#10141a] dark:text-[#f4f6f7]">
              {mode === "create" ? "Add new user" : "Edit user"}
            </DialogTitle>
            <DialogDescription className="text-[12px] leading-5 text-[#4b535b] dark:text-[#9aa4a8]">
              Assign a clear role and review the final access before saving.
            </DialogDescription>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSaving}
            aria-label="Close user access form"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e4e7ea] dark:border-white/10 bg-[#f4f5f6] dark:bg-white/5 text-[#10141a] dark:text-[#f4f6f7] transition-colors hover:bg-[#e4e7ea] dark:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label
                  htmlFor="user-access-name"
                  className="text-[12px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
                >
                  Name
                </Label>
                <Input
                  id="user-access-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Enter name"
                  disabled={isSaving}
                  className="h-11 rounded-xl border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#1b232b] px-4 text-[14px] text-[#10141a] dark:text-[#f4f6f7] placeholder:text-[#5b636b] dark:placeholder:text-[#9aa4a8] focus-visible:border-[#007679] dark:focus-visible:border-[#7fd3d3] focus-visible:ring-2 focus-visible:ring-[#007679]/20"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label
                  htmlFor="user-access-email"
                  className="text-[12px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
                >
                  Email
                </Label>
                <Input
                  id="user-access-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Enter email"
                  disabled={mode === "edit" || isSaving}
                  className="h-11 rounded-xl border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#1b232b] px-4 text-[14px] text-[#10141a] dark:text-[#f4f6f7] placeholder:text-[#5b636b] dark:placeholder:text-[#9aa4a8] focus-visible:border-[#007679] dark:focus-visible:border-[#7fd3d3] focus-visible:ring-2 focus-visible:ring-[#007679]/20 disabled:bg-[#f4f5f6] dark:disabled:bg-white/5"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <Label
                  htmlFor="user-access-password"
                  className="text-[12px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
                >
                  Password
                </Label>
                <button
                  type="button"
                  onClick={handleGeneratePassword}
                  disabled={isSaving}
                  className="rounded-md px-2 py-1 text-[11px] font-semibold text-[#007679] dark:text-[#7fd3d3] transition-colors hover:bg-[#e0f3f3] dark:hover:bg-[#0f7e7d]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Generate password
                </button>
              </div>
              <div className="relative">
                <Input
                  id="user-access-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={
                    mode === "edit"
                      ? "Leave blank to keep current password"
                      : "Enter password"
                  }
                  disabled={isSaving}
                  className="h-11 rounded-xl border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#1b232b] pl-4 pr-11 text-[14px] text-[#10141a] dark:text-[#f4f6f7] placeholder:text-[#5b636b] dark:placeholder:text-[#9aa4a8] focus-visible:border-[#007679] dark:focus-visible:border-[#7fd3d3] focus-visible:ring-2 focus-visible:ring-[#007679]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  disabled={isSaving}
                  className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#5b636b] dark:text-[#9aa4a8] transition-colors hover:bg-[#f4f6f7] dark:hover:bg-white/5 hover:text-[#10141a] dark:hover:text-[#f4f6f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679] disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4.5 w-4.5" />
                  ) : (
                    <Eye className="h-4.5 w-4.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="h-px bg-[#e4e7ea] dark:bg-white/10" />

            {resolvedConfig ? (
              <RolePermissionsFields
                config={resolvedConfig}
                value={normalizedRoleAccess}
                disabled={isSaving}
                onChange={setRoleAccess}
              />
            ) : isConfigLoading ? (
              <div
                role="status"
                className="space-y-3"
                aria-label="Loading roles"
              >
                <div className="h-4 w-28 animate-pulse rounded bg-[#e4e7ea] dark:bg-white/10" />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[0, 1, 2, 3].map((item) => (
                    <div
                      key={item}
                      className="h-16 animate-pulse rounded-xl bg-[#f4f5f6] dark:bg-white/5"
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-xl border border-[#f5c2c0] dark:border-[#ff6b5e]/30 bg-[#fdf2f1] dark:bg-[#ff6b5e]/10 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-[13px] font-semibold text-[#b42318] dark:text-[#f8a1a1]">
                    Roles could not be loaded
                  </p>
                  <p className="mt-1 text-[12px] leading-5 text-[#b42318] dark:text-[#f8a1a1]">
                    {configError ||
                      "Try loading the access configuration again."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadConfig()}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-[#e5484d] px-4 text-[12px] font-semibold text-[#b42318] dark:text-[#f8a1a1] transition-colors hover:bg-[#fdf2f1] dark:hover:bg-[#ff6b5e]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5484d] focus-visible:ring-offset-2"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry
                </button>
              </div>
            )}

            {resolvedConfig && (
              <>
                <div className="h-px bg-[#e4e7ea] dark:bg-white/10" />
                <AgencyScopeField
                  agencies={agencies}
                  canAssignAllAgencies={resolvedConfig.canAssignAllAgencies}
                  isLoading={isAgenciesLoading}
                  hasMore={hasMoreAgencies}
                  search={agencySearch}
                  value={agencyAccess}
                  disabled={isSaving}
                  popoverContainer={popoverContainer}
                  pageError={agencyPageError}
                  hydrationError={agencyHydrationError}
                  onSearchChange={onAgencySearchChange}
                  onLoadMore={onLoadMoreAgencies}
                  onRetryPage={onRetryAgencyPage}
                  onRetryHydration={onRetryAgencyHydration}
                  onChange={setAgencyAccess}
                />
              </>
            )}
          </div>
        </div>

        <DialogFooter className="flex shrink-0 flex-row gap-3 border-t border-[#e4e7ea] dark:border-white/10 bg-[#f4f5f6] dark:bg-white/5 px-5 py-4 sm:px-7">
          <button
            type="button"
            onClick={handleClose}
            disabled={isSaving}
            className="flex min-h-11 flex-1 items-center justify-center rounded-full border border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#1b232b] px-4 text-[14px] font-semibold text-[#4b535b] dark:text-[#9aa4a8] transition-colors hover:bg-[#f4f6f7] dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saveIsDisabled}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#003839] dark:bg-[#0f7e7d] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#e4e7ea] dark:disabled:bg-white/20 disabled:text-[#f4f7f7]"
          >
            {isSaving && (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-r-transparent" />
            )}
            {isSaving
              ? mode === "create"
                ? "Adding user..."
                : "Updating user..."
              : mode === "create"
                ? "Add User"
                : "Update User"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export type { UserAccessModalProps };
