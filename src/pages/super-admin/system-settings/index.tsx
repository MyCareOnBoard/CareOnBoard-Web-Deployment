import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import NotificationPreferencesTab from "@/pages/shared/settings/NotificationPreferencesTab";
import { getAccountInfo, updateAccountInfo } from "@/lib/api/settings";
import { deleteAccount } from "@/lib/api/profile";
import { DeleteConfirmationModal } from "@/components/modals/DeleteConfirmationModal";
import { Loader2, CheckCircle2, AlertCircle, MapPin, Settings, User } from "lucide-react";
import { AgencySegmented } from "@/components/agency/AgencyListKit";
import { AgencyPageHeader } from "@/components/agency/AgencyShell";
import { Routes } from "@/routes/constants";

const LOCATION_STORAGE_KEY = "super_admin_location_access";

type LocationStatus = {
  message: string;
  tone: "success" | "error" | "info";
};

type TabKey = "account" | "notification";

export default function SuperAdminSystemSettingsPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("account");

  return (
    <div className="pb-10">
      <AgencyPageHeader
        icon={Settings}
        title="System Settings"
        description="Manage personal details, notifications, and location access."
        className="mb-6"
      />

      <AgencySegmented<TabKey>
        label="Settings sections"
        value={activeTab}
        onChange={setActiveTab}
        className="mb-6 w-fit"
        options={[
          { value: "account", label: "Account" },
          { value: "notification", label: "Notification" },
        ]}
      />

      <div className="rounded-[16px] border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] p-5 md:p-7 lg:p-8">
        {activeTab === "account" ? <AccountSettingsPanel /> : <NotificationPanel />}
      </div>
    </div>
  );
}

function AccountSettingsPanel() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [fullName, setFullName] = useState("");
  const [initialName, setInitialName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [profileImage, setProfileImage] = useState("");
  const [tempImage, setTempImage] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [locationEnabled, setLocationEnabled] = useState(false);
  const [locationPending, setLocationPending] = useState(false);
  const [locationStatus, setLocationStatus] = useState<LocationStatus | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (stored === "granted") {
      setLocationEnabled(true);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await getAccountInfo();
        if (!mounted) return;
        setFullName(data.fullName || "");
        setInitialName(data.fullName || "");
        setEmail(data.email || "");
        setProfileImage(data.profilePicture || "");
      } catch (err: any) {
        if (!mounted) return;
        setError(err?.message || "Failed to load account info");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const hasChanges = useMemo(() => {
    return fullName.trim() !== initialName.trim() || !!imageFile;
  }, [fullName, initialName, imageFile]);

  const handleSave = async () => {
    setError("");
    setSuccess("");

    if (!hasChanges) {
      setError("No changes to save");
      return;
    }

    if (!fullName.trim()) {
      setError("Full name is required");
      return;
    }

    setSaving(true);
    try {
      const updated = await updateAccountInfo({
        fullName: fullName.trim() !== initialName.trim() ? fullName.trim() : undefined,
        profilePictureFile: imageFile || undefined,
      });
      setInitialName(updated.fullName);
      setProfileImage(updated.profilePicture || "");
      setTempImage(null);
      setImageFile(null);
      setSuccess("Changes saved successfully");
    } catch (err: any) {
      setError(err?.message || "Failed to save changes");
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setFullName(initialName);
    setTempImage(null);
    setImageFile(null);
    setError("");
    setSuccess("");
  };

  const handleDeleteConfirm = async () => {
    setDeleting(true);
    setError("");
    try {
      await deleteAccount();
      localStorage.clear();
      sessionStorage.clear();
      navigate(Routes.auth.login, { replace: true });
    } catch (err: any) {
      setError(err?.message || "Failed to delete account. Please try again.");
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setError("Image must be under 2MB");
        return;
      }
      if (!file.type.startsWith("image/")) {
        setError("Only JPG and PNG images are supported");
        return;
      }
      setError("");
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        const preview = reader.result as string;
        setTempImage(preview);
      };
      reader.readAsDataURL(file);
    }
  };

  const displayImage = tempImage || profileImage;

  const requestLocation = () => {
    setLocationStatus({ message: "Requesting location access...", tone: "info" });
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationEnabled(false);
      setLocationStatus({ message: "Geolocation is not supported in this browser.", tone: "error" });
      return;
    }

    setLocationPending(true);
    navigator.geolocation.getCurrentPosition(
      () => {
        setLocationPending(false);
        setLocationEnabled(true);
        localStorage.setItem(LOCATION_STORAGE_KEY, "granted");
        setLocationStatus({ message: "Location access enabled.", tone: "success" });
      },
      (err) => {
        setLocationPending(false);
        setLocationEnabled(false);
        localStorage.setItem(LOCATION_STORAGE_KEY, "off");
        setLocationStatus({ message: err?.message || "Location permission denied.", tone: "error" });
      }
    );
  };

  const handleLocationToggle = (next: boolean) => {
    if (next) {
      requestLocation();
      return;
    }
    setLocationEnabled(false);
    localStorage.setItem(LOCATION_STORAGE_KEY, "off");
    setLocationStatus({ message: "Location access disabled.", tone: "info" });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#007679] dark:text-[#7fd3d3]" />
          <p className="text-sm text-[#4b535b] dark:text-[#9aa4a8]">Loading account information...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2 p-3 text-sm text-[#b42318] dark:text-[#f8a1a1] border border-[#f5c2c0] dark:border-[#ff6b5e]/30 rounded-xl bg-[#fdf2f1] dark:bg-[#ff6b5e]/10">
          <AlertCircle className="w-4 h-4 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 p-3 text-sm border text-[#1a7f37] dark:text-[#7ee2a8] rounded-xl bg-[#e6f6ec] dark:bg-[#30a46c]/15 border-[#bfe5cc] dark:border-[#30a46c]/30">
          <CheckCircle2 className="w-4 h-4 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      <section className="space-y-1">
        <h2 className="text-[22px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Account Info</h2>
        <p className="text-sm text-[#4b535b] dark:text-[#9aa4a8]">Manage your personal details and secure your login credentials.</p>
      </section>

      <div className="grid gap-6 py-4 border-t border-[#e4e7ea] dark:border-white/10 lg:grid-cols-2">
        <div>
          <h3 className="text-lg font-semibold text-[#10141a] dark:text-[#f4f6f7]">Profile Picture</h3>
          <p className="text-sm text-[#4b535b] dark:text-[#9aa4a8]">Upload a photo so your team can recognize you.</p>
        </div>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          {displayImage ? (
            <img
              src={displayImage}
              alt="Profile"
              className="object-cover rounded-full w-14 h-14 ring-2 ring-offset-2 ring-[#dcdfe2] dark:ring-white/15"
            />
          ) : (
            <div className="flex items-center justify-center bg-[#f4f5f6] dark:bg-white/5 border border-[#e4e7ea] dark:border-white/10 rounded-full w-14 h-14 ring-2 ring-offset-2 ring-[#dcdfe2] dark:ring-white/15">
              <User className="w-6 h-6 text-[#5b636b] dark:text-[#9aa4a8]" />
            </div>
          )}
          <div className="flex flex-col items-start gap-3 lg:flex-row lg:items-center">
            <label className="bg-[#003839] dark:bg-[#0f7e7d] hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] text-white font-medium px-5 py-2 rounded-full transition cursor-pointer disabled:opacity-60">
              {saving ? "Uploading..." : displayImage ? "Change Image" : "Upload Image"}
              <input
                type="file"
                accept="image/*"
                aria-label="Upload Image"
                onChange={handleImageChange}
                className="hidden"
                disabled={saving}
              />
            </label>
            {tempImage && (
              <button
                type="button"
                onClick={() => {
                  setTempImage(null);
                  setImageFile(null);
                }}
                disabled={saving}
                className="text-sm text-[#b42318] dark:text-[#f8a1a1] hover:underline"
              >
                Remove
              </button>
            )}
            <p className="text-sm text-[#4b535b] dark:text-[#9aa4a8]">JPG/PNG, max 2MB</p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 py-4 border-t border-[#e4e7ea] dark:border-white/10 lg:grid-cols-2">
        <div>
          <h3 className="text-lg font-semibold text-[#10141a] dark:text-[#f4f6f7]">Full Name</h3>
          <p className="text-sm text-[#4b535b] dark:text-[#9aa4a8]">This name will appear in your profile.</p>
        </div>
        <Input
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Enter full name"
          disabled={saving}
          className="bg-white dark:bg-[#1b232b]"
        />
      </div>

      <div className="grid gap-6 py-4 border-t border-[#e4e7ea] dark:border-white/10 lg:grid-cols-2">
        <div>
          <h3 className="text-lg font-semibold text-[#10141a] dark:text-[#f4f6f7]">Email</h3>
          <p className="text-sm text-[#4b535b] dark:text-[#9aa4a8]">Used for login and receiving notifications.</p>
        </div>
        <Input value={email} disabled readOnly className="text-[#4b535b] dark:text-[#9aa4a8] bg-[#f4f5f6] dark:bg-white/5" />
      </div>

      <div className="grid gap-6 py-4 border-t border-[#e4e7ea] dark:border-white/10 lg:grid-cols-2">
        <div>
          <div className="flex items-center gap-2 text-lg font-semibold text-[#10141a] dark:text-[#f4f6f7]">
            <MapPin className="w-5 h-5 text-[#007679] dark:text-[#7fd3d3]" />
            <span>Location Access</span>
          </div>
          <p className="text-sm text-[#4b535b] dark:text-[#9aa4a8]">The device will use GPS in the background</p>
          {locationStatus && (
            <p className={`mt-2 text-sm ${
              locationStatus.tone === "success"
                ? "text-[#1a7f37] dark:text-[#7ee2a8]"
                : locationStatus.tone === "error"
                ? "text-[#b42318] dark:text-[#f8a1a1]"
                : "text-[#4b535b] dark:text-[#9aa4a8]"
            }`}>
              {locationStatus.message}
            </p>
          )}
        </div>
        <div className="flex items-center justify-end">
          <Switch
            aria-label="Location access"
            checked={locationEnabled}
            disabled={locationPending}
            onCheckedChange={handleLocationToggle}
          />
        </div>
      </div>

      <div className="grid gap-6 px-6 pt-6 pb-6 -mx-6 border-t-2 border-[#f5c2c0] dark:border-[#ff6b5e]/30 bg-[#fdf2f1]/60 dark:bg-[#ff6b5e]/5 lg:grid-cols-2 rounded-2xl">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-semibold text-[#b42318] dark:text-[#f8a1a1]">
            <AlertCircle className="w-5 h-5" />
            Delete My Account
          </h3>
          <p className="text-sm text-[#4b535b] dark:text-[#9aa4a8] mt-2">Permanently delete the account.</p>
        </div>
        <div className="flex items-start justify-end">
          <Button
            type="button"
            variant="destructive"
            onClick={() => setShowDeleteConfirm(true)}
            disabled={deleting}
            className="flex items-center gap-2 rounded-full bg-[#b42318] dark:bg-[#d93a2f] hover:bg-[#9a1d14] dark:hover:bg-[#c2322a]"
          >
            {deleting ? "Deleting..." : "Delete Account"}
          </Button>
        </div>
      </div>

      <div className="flex flex-col justify-end gap-3 pt-6 border-t border-[#e4e7ea] dark:border-white/10 lg:flex-row">
        <Button
          type="button"
          variant="outline"
          onClick={handleCancel}
          disabled={saving || !hasChanges}
          className="rounded-full border-[#007679] dark:border-[#7fd3d3] text-[#007679] dark:text-[#7fd3d3] hover:bg-[#e0f3f3] dark:hover:bg-[#0f7e7d]/20"
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={handleSave}
          disabled={saving || !hasChanges}
          className="rounded-full bg-[#003839] dark:bg-[#0f7e7d] text-white hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] disabled:opacity-60"
        >
          {saving ? (
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Saving...
            </span>
          ) : (
            "Save Changes"
          )}
        </Button>
      </div>

      <DeleteConfirmationModal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteConfirm}
        isDeleting={deleting}
        title="Delete Account?"
        message="Are you sure you want to permanently delete your account? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
      />
    </div>
  );
}

function NotificationPanel() {
  return (
    <div className="space-y-4">
      <NotificationPreferencesTab />
    </div>
  );
}
