import { useRef, useState, useEffect } from "react"
import { useNavigate } from "react-router"
import { useDispatch } from "react-redux"
import { updateUserProfile } from "@/utils/auth/store/authSlice"
import type { AppDispatch } from "@/store/redux/store"
import { Button } from "@/components/ui/button"
import {
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Briefcase,
  X,
  Trash2,
  CalendarIcon,
  Plus,
  Building2,
  Camera,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { motion, AnimatePresence } from "framer-motion"
import DatePicker from "react-datepicker"
import PhoneInput from "react-phone-number-input"
import "react-datepicker/dist/react-datepicker.css"
import "react-phone-number-input/style.css"
import { Routes } from "@/routes/constants"
import {
  getProfileInfo,
  updateProfileInfo,
  deleteAccount,
  type ProfileInfo,
} from "@/lib/api/profile"
import { updateAccountInfo } from "@/lib/api/settings"
import { auth } from "@/lib/firebase"
import { DeleteConfirmationModal } from "@/components/modals/DeleteConfirmationModal"
import { VoiceRecordingProvider } from "@/contexts/VoiceRecordingContext"
import VoiceInputButton from "@/components/VoiceInputButton"
import VoiceEnabledTextarea from "@/components/VoiceEnabledTextarea"

const PROFILE_SUMMARY_MAX = 500

function formatISODateToLong(iso: string) {
  if (!iso) return "N/A"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })
}

function calcAge(iso: string) {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  const diff = Date.now() - d.getTime()
  const ageDt = new Date(diff)
  return Math.abs(ageDt.getUTCFullYear() - 1970)
}

function formatUSPhone(e164: string) {
  if (!e164) return "N/A"
  const digits = e164.replace(/\D/g, "").slice(-10)
  if (digits.length !== 10) return e164
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
}

function formatFullAddress(profile: ProfileInfo): string {
  const addressStr = typeof profile.address === 'object' ? profile.address.address : profile.address;

  const parts = [
    addressStr,
    profile.city,
    profile.state,
    profile.zipCode
  ].filter(Boolean)

  if (parts.length === 0) return "Not provided"

  const cityStateZip = [profile.city, profile.state].filter(Boolean).join(", ")
  const fullCityStateZip = [cityStateZip, profile.zipCode].filter(Boolean).join(" ")

  return [addressStr || "", fullCityStateZip].filter(Boolean).join(", ")
}

export default function ProfilePage() {
  const navigate = useNavigate()
  const dispatch = useDispatch<AppDispatch>()
  const [showEdit, setShowEdit] = useState(false)
  const [formData, setFormData] = useState<Partial<ProfileInfo>>({})
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>("")

  // Profile data from API
  const [profile, setProfile] = useState<ProfileInfo | null>(null)

  // Image upload states
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [photoPreview, setPhotoPreview] = useState<string>("")
  const [tempImage, setTempImage] = useState<string | null>(null)
  const [imageFile, setImageFile] = useState<File | null>(null)

  // Load profile data on mount
  useEffect(() => {
    loadProfileData()
  }, [])

  const loadProfileData = async () => {
    try {
      setLoading(true)
      setError("")

      const data = await getProfileInfo()

      // Fallback to Firebase auth if data is missing
      let fullName = data.fullName || ""
      let email = data.email || ""
      let joiningDate = data.joiningDate || ""
      let profilePicture = data.profilePicture || ""

      await auth.authStateReady?.()
      const currentUser = auth.currentUser

      if (!fullName && currentUser?.displayName) {
        fullName = currentUser.displayName
      }
      if (!email && currentUser?.email) {
        email = currentUser.email
      }
      if (!profilePicture && currentUser?.photoURL) {
        profilePicture = currentUser.photoURL
      }

      // If no joining date from API, use Firebase account creation date
      if (!joiningDate && currentUser?.metadata?.creationTime) {
        const creationDate = new Date(currentUser.metadata.creationTime)
        joiningDate = creationDate.toISOString().split('T')[0]
      }

      const mergedProfile: ProfileInfo = {
        ...data,
        fullName,
        email,
        joiningDate,
        profilePicture,
      }

      setProfile(mergedProfile)

      // Set photo preview
      setPhotoPreview(profilePicture)

      // Initialize form data
      const initialData: Partial<ProfileInfo> = {
        fullName: mergedProfile.fullName || "",
        email: mergedProfile.email || "",
        phone: mergedProfile.phone || "",
        address: typeof mergedProfile.address === 'object' ? mergedProfile.address.address : (mergedProfile.address || ""),
        city: mergedProfile.city || "",
        state: mergedProfile.state || "",
        zipCode: mergedProfile.zipCode || "",
        summary: mergedProfile.summary || "",
        gender: (mergedProfile.gender === "Male" || mergedProfile.gender === "Female") ? mergedProfile.gender : "Male",
        dateOfBirth: mergedProfile.dateOfBirth || "",
        joiningDate: mergedProfile.joiningDate || "",
        role: mergedProfile.role || "DSP",
      }

      setFormData(initialData)

      // Set date picker
      if (mergedProfile.dateOfBirth) {
        const dateObj = new Date(mergedProfile.dateOfBirth)
        if (!isNaN(dateObj.getTime())) {
          setSelectedDate(dateObj)
        }
      }
    } catch (err: any) {
      console.error("❌ Failed to load profile:", err)
      setError(err?.message || "Failed to load profile information")
    } finally {
      setLoading(false)
    }
  }

  const handleEditClick = () => {
    if (!profile) {
      console.warn("⚠️ No profile data available")
      return
    }

    setShowEdit(true)
    setError("")

    // Reset image states to current profile
    setPhotoPreview(profile.profilePicture || "")
    setTempImage(null)
    setImageFile(null)

    // Re-initialize form data
    const editFormData: Partial<ProfileInfo> = {
      fullName: profile.fullName || "",
      email: profile.email || "",
      phone: profile.phone || "",
      address: typeof profile.address === 'object' ? profile.address.address : (profile.address || ""),
      city: profile.city || "",
      state: profile.state || "",
      zipCode: profile.zipCode || "",
      summary: profile.summary || "",
      gender: (profile.gender === "Male" || profile.gender === "Female") ? profile.gender : "Male",
      dateOfBirth: profile.dateOfBirth || "",
      joiningDate: profile.joiningDate || "",
      role: profile.role || "DSP",
    }

    setFormData(editFormData)

    // Re-set date picker
    if (profile.dateOfBirth) {
      const dateObj = new Date(profile.dateOfBirth)
      if (!isNaN(dateObj.getTime())) {
        setSelectedDate(dateObj)
      }
    }
  }

  const handleImageClick = () => {
    fileInputRef.current?.click()
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    console.log("📷 Image selected:", file.name, file.size, "bytes")

    // Validate file type
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file")
      return
    }

    // Validate file size (2MB max, matching AccountTab)
    if (file.size > 2 * 1024 * 1024) {
      setError("Image must be less than 2MB")
      return
    }

    setError("")

    // Create preview
    const reader = new FileReader()
    reader.onloadend = () => {
      const result = reader.result as string
      console.log("🖼️ Image preview created")
      setTempImage(result)
      setPhotoPreview(result)
    }
    reader.readAsDataURL(file)

    setImageFile(file)
  }

  const handleSave = async () => {
    if (!profile) return

    console.log("Starting save process...")
    console.log("Has image file:", !!imageFile)

    // Validate required fields
    if (!formData.phone?.trim()) {
      setError("Phone number is required")
      return
    }

    const street =
      typeof formData.address === "string"
        ? formData.address
        : formData.address?.address

    if (!street?.trim()) {
      setError("Street address is required")
      return
    }
    if (!formData.city?.trim()) {
      setError("City is required")
      return
    }
    if (!formData.state?.trim()) {
      setError("State is required")
      return
    }
    if (!formData.zipCode?.trim()) {
      setError("Zip code is required")
      return
    }
    if (!formData.gender) {
      setError("Gender is required")
      return
    }
    if (!selectedDate) {
      setError("Date of birth is required")
      return
    }

    setSaving(true)
    setError("")

    try {
      // Step 1: If image changed, upload it via Settings API (same as AccountTab)
      if (imageFile) {
        const accountResult = await updateAccountInfo({
          profilePictureFile: imageFile,
        })

        // Update local state with new image URL
        if (accountResult.profilePicture) {
          setPhotoPreview(accountResult.profilePicture)
          setProfile(prev => prev ? { ...prev, profilePicture: accountResult.profilePicture } : null)
        }
      }

      // Step 2: Update profile data
      let normalizedAddress: ProfileInfo["address"] | "" = ""

      if (typeof formData.address === "string") {
        normalizedAddress = formData.address.trim()
      } else if (formData.address) {
        normalizedAddress = {
          ...formData.address,
          address: formData.address.address.trim(),
        }
      }

      const updateData: Partial<ProfileInfo> = {
        phone: formData.phone?.trim(),
        address: normalizedAddress,
        city: formData.city?.trim(),
        state: formData.state?.trim(),
        zipCode: formData.zipCode?.trim(),
        gender: formData.gender,
        dateOfBirth: selectedDate.toISOString().split("T")[0],
        summary: formData.summary?.trim() || "",
        role: formData.role || profile.role || "DSP",
      }

      // Include fullName if changed
      if (formData.fullName !== undefined && formData.fullName !== profile.fullName) {
        updateData.fullName = formData.fullName.trim()
      }

      await updateProfileInfo(updateData)

      // Update Redux state - save ONLY in profile sub-object
      dispatch(updateUserProfile({
        fullName: updateData.fullName,
        phoneNumber: updateData.phone,
        address: updateData.address,
        city: updateData.city,
        state: updateData.state,
        zipCode: updateData.zipCode,
        gender: updateData.gender,
        dateOfBirth: updateData.dateOfBirth,
        professionalSummary: updateData.summary,
        profilePicture: photoPreview,
      }));

      // Reload profile data to ensure sync
      await loadProfileData()

      // Clear temp image states
      setTempImage(null)
      setImageFile(null)

      setShowEdit(false)
      setSuccess(true)

      setTimeout(() => {
        setSuccess(false)
      }, 2000)
    } catch (err: any) {
      console.error("❌ Save failed:", err)
      setError(err?.message || "Failed to save changes")
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteClick = () => {
    setShowDeleteConfirm(true)
  }

  const handleDeleteConfirm = async () => {
    setDeleting(true)
    setError("")

    try {
      await deleteAccount()

      localStorage.clear()
      sessionStorage.clear()

      navigate(Routes.auth.login, { replace: true })
    } catch (err: any) {
      console.error("❌ Delete failed:", err)
      setError(err?.message || "Failed to delete account. Please try again or contact support.")
      setDeleting(false)
      setShowDeleteConfirm(false)
    }
  }

  const handleDeleteCancel = () => {
    setShowDeleteConfirm(false)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto mb-4 border-2 border-[#e3e8ea] rounded-full animate-spin border-t-[#007679] dark:border-white/15 dark:border-t-[#7fe0e2]"></div>
          <p className="text-[#5d6b73] dark:text-[#9aa4a8]">Loading profile...</p>
        </div>
      </div>
    )
  }

  if (error && !profile) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="max-w-md text-center">
          <div className="p-6 mb-4 rounded-[12px] border border-[#f6c9c6] bg-[#fdecec] text-[#a62b20] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#f3a08c]">
            <h3 className="mb-2 text-lg font-semibold">Error Loading Profile</h3>
            <p className="text-sm">{error}</p>
          </div>
          <div className="flex justify-center gap-3">
            <Button onClick={loadProfileData}>Retry</Button>
          </div>
        </div>
      </div>
    )
  }

  if (!profile) return null

  const age = calcAge(profile.dateOfBirth)
  const joinLong = formatISODateToLong(profile.joiningDate || "")
  const dobLong = formatISODateToLong(profile.dateOfBirth)

  const streetValue =
    typeof formData.address === "string"
      ? formData.address
      : formData.address?.address || ""

  return (
    <div className="min-h-[calc(100vh-200px)] pb-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[24px] font-semibold leading-tight sm:text-[26px] text-[#10141a] dark:text-[#f4f6f7]">Profile</h2>
          {/* <Button
            onClick={() => navigate(Routes.applicant.application)}
            className="rounded-full bg-[#00B4B8] hover:bg-[#00a0a4] px-4 py-2 h-10 text-white gap-2"
          >
            <Plus size={16} />
            New Application
          </Button> */}
        </div>

        {/* Error Message */}
        {error && (
          <div className="p-4 mb-4 rounded-[10px] border border-[#f6c9c6] bg-[#fdecec] text-[#a62b20] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#f3a08c]" role="alert">
            {error}
          </div>
        )}

        {/* Profile Card */}
        <div className="relative p-4 sm:p-6 md:p-8 rounded-[20px] border border-[#e8edef] bg-white shadow-[0_1px_2px_rgba(16,40,44,0.06)] dark:border-white/10 dark:bg-[#1b232b]">
          {/* Edit Button */}
          <button
            title="Edit Profile"
            className="absolute cursor-pointer top-5 right-5 bg-[#003839] text-white rounded-full hover:bg-[#00494a] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] dark:bg-[#00a3a7] dark:hover:bg-[#19b5b8]"
            onClick={handleEditClick}
          >
            <img
              src="/edit-outline.svg"
              alt="Edit Icon"
              className="w-10 h-10 mx-auto"
            />
          </button>

          {/* Header Section */}
          <div className="flex flex-col gap-6 mb-6 md:mb-8 md:flex-row md:items-center md:justify-start">
            {/* Profile Image */}
            <div className="relative group">
              {photoPreview ? (
                <img
                  src={photoPreview}
                  alt="Profile"
                  className="object-cover border border-[#e8edef] w-28 h-28 md:w-32 md:h-32 rounded-[16px] dark:border-white/10"
                  onError={() => {
                    console.error("❌ Image failed to load:", photoPreview)
                    setPhotoPreview("")
                  }}
                />
              ) : (
                <div className="flex items-center justify-center bg-[#f3f5f6] border border-[#e8edef] w-28 h-28 md:w-32 md:h-32 rounded-[16px] dark:border-white/10 dark:bg-white/5">
                  <User size={48} className="text-[#8a979d]" />
                </div>
              )}
            </div>

            <div className="flex-1">
              {/* <span className="inline-block px-2.5 py-0.5 text-[12px] font-semibold rounded-full bg-[#e6f6ed] text-[#16924f] dark:bg-[#20a35c]/15 dark:text-[#7fd6a3]">
                Application Submitted
              </span> */}
              <h3 className="mt-2 text-2xl font-semibold md:text-3xl text-[#10141a] dark:text-[#f4f6f7]">
                {profile.fullName || "User"}
              </h3>
              <p className="text-sm md:text-base text-[#5d6b73] dark:text-[#9aa4a8]">
                {profile.role || "DSP"}{age ? ` • ${age} yrs old` : ""}
              </p>
            </div>
          </div>

          {/* Info Rows */}
          <div className="space-y-3 md:space-y-4">
            <InfoRow icon={<User size={18} />} label="Full Name" value={profile.fullName || "Not provided"} />
            <InfoRow icon={<Mail size={18} />} label="Email" value={profile.email || "Not provided"} />
            <InfoRow
              icon={<Phone size={18} />}
              label="Phone number"
              value={profile.phone ? formatUSPhone(profile.phone) : "Not provided"}
            />
            <InfoRow icon={<MapPin size={18} />} label="Full Address" value={formatFullAddress(profile)} />
            <InfoRow icon={<Building2 size={18} />} label="City" value={profile.city || "Not provided"} />
            <InfoRow icon={<Building2 size={18} />} label="State" value={profile.state || "Not provided"} />
            <InfoRow icon={<Building2 size={18} />} label="Zip Code" value={profile.zipCode || "Not provided"} />
            <InfoRow icon={<Calendar size={18} />} label="Date of Birth" value={profile.dateOfBirth ? dobLong : "Not provided"} />
            <InfoRow icon={<Calendar size={18} />} label="Joining Date" value={profile.joiningDate ? joinLong : "Not provided"} />
            <InfoRow icon={<User size={18} />} label="Gender" value={profile.gender || "Not specified"} />

            {/* Professional Summary */}
            <div className="rounded-[12px] border border-[#e8edef] bg-[#f8fafb] p-4 dark:border-white/10 dark:bg-white/5">
              <div className="flex items-center gap-2 mb-3 text-[#5d6b73] dark:text-[#9aa4a8]">
                <span className="inline-flex items-center justify-center rounded-full w-9 h-9 bg-[#e3f6f6] text-[#007679] dark:bg-[#00a3a7]/15 dark:text-[#7fe0e2]">
                  <Briefcase size={18} />
                </span>
                <span className="text-sm font-medium">Professional summary</span>
              </div>
              <p className="text-sm leading-relaxed md:text-base text-[#10141a] dark:text-[#f4f6f7]">
                {profile.summary || "No professional summary added yet. Click edit to add one."}
              </p>
            </div>
          </div>

          {/* Delete Button */}
          <div className="flex justify-end mt-6">
            <Button
              onClick={handleDeleteClick}
              variant="destructive"
              disabled={deleting}
              className="flex h-10 items-center gap-2 rounded-[6px] px-4"
            >
              <Trash2 size={16} />
              {deleting ? "Deleting..." : "Delete Account"}
            </Button>
          </div>
        </div>
      </div>

      {/* Slide-in Edit Drawer */}
      <AnimatePresence>
        {showEdit && (
          <VoiceRecordingProvider pageTitle="Profile">
            <VoiceInputButton className="z-[60]" />
            <>
            <motion.div
              className="fixed inset-0 z-40 bg-[#10141a]/30 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setShowEdit(false)
                setError("")
              }}
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="fixed top-0 bottom-0 right-0 z-50 w-full max-w-md overflow-y-auto bg-white shadow-2xl rounded-l-[16px] text-[#10141a] dark:text-[#f4f6f7] dark:bg-[#1b232b]">
              <div className="p-8 pb-24">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-semibold">Update Profile</h3>
                  <button
                    onClick={() => {
                      setShowEdit(false)
                      setError("")
                    }}
                    aria-label="Close"
                    className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-[#5d6b73] transition-colors hover:bg-[#f3f5f6] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:bg-white/5 dark:hover:text-white">
                    <X size={20} />
                  </button>
                </div>

                {error && (
                  <div className="p-3 mb-4 text-sm rounded-[10px] border border-[#f6c9c6] bg-[#fdecec] text-[#a62b20] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#f3a08c]" role="alert">
                    {error}
                  </div>
                )}

                <div className="space-y-5">
                  {/* Profile Picture Upload */}
                  <div>
                    <label className="block mb-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      Profile Picture
                    </label>
                    <div className="flex items-center gap-4">
                      <div className="relative group">
                        {photoPreview ? (
                          <img
                            src={photoPreview}
                            alt="Profile preview"
                            className="object-cover w-20 h-20 border border-[#e8edef] rounded-[12px] dark:border-white/10"
                          />
                        ) : (
                          <div className="flex items-center justify-center w-20 h-20 bg-[#f3f5f6] border border-[#e8edef] rounded-[12px] dark:border-white/10 dark:bg-white/5">
                            <User size={32} className="text-[#8a979d]" />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={handleImageClick}
                          className="absolute inset-0 flex items-center justify-center transition-opacity opacity-0 bg-black/50 rounded-[12px] group-hover:opacity-100"
                        >
                          <Camera size={24} className="text-white" />
                        </button>
                      </div>
                      <div className="flex-1">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleImageClick}
                          className="w-full"
                        >
                          <Camera size={16} className="mr-2" />
                          {photoPreview ? "Change Picture" : "Upload Picture"}
                        </Button>
                        <p className="mt-1 text-xs text-[#5d6b73] dark:text-[#9aa4a8]">
                          Max size: 2MB • JPG, PNG
                        </p>
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleImageChange}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {/* Full Name */}
                  <div>
                    <label className="block mb-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      Full Name
                    </label>
                    <Input
                      value={formData.fullName || ''}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      placeholder="Enter your full name"
                    />
                  </div>

                  {/* Email - Read Only */}
                  <div>
                    <label className="block mb-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      Email Address
                    </label>
                    <Input
                      type="email"
                      value={formData.email || ''}
                      disabled
                      readOnly
                      className="cursor-not-allowed bg-[#f3f5f6] text-[#5d6b73] dark:bg-white/5 dark:text-[#9aa4a8]"
                      title="Email cannot be changed"
                    />
                    <p className="mt-1 text-xs text-[#5d6b73] dark:text-[#9aa4a8]">Email address cannot be modified</p>
                  </div>

                  {/* Phone Number */}
                  <div>
                    <label className="block mb-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      Phone Number <span className="text-[#d0202b] dark:text-[#f38b8f]">*</span>
                    </label>
                    <PhoneInput
                      international
                      defaultCountry="US"
                      value={formData.phone || ''}
                      onChange={(value) => setFormData({ ...formData, phone: value || '' })}
                      className="phone-input-custom"
                      required
                    />
                  </div>

                  {/* Street Address */}
                  <div>
                    <label className="block mb-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      Street Address <span className="text-[#d0202b] dark:text-[#f38b8f]">*</span>
                    </label>
                    <Input
                      value={streetValue}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          address:
                            typeof formData.address === "string" || !formData.address
                              ? e.target.value
                              : { ...formData.address, address: e.target.value },
                        })
                      }
                      placeholder="123 Main Street"
                      required
                    />
                  </div>

                  {/* City */}
                  <div>
                    <label className="block mb-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      City <span className="text-[#d0202b] dark:text-[#f38b8f]">*</span>
                    </label>
                    <Input
                      value={formData.city || ''}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      placeholder="Syracuse"
                      required
                    />
                  </div>

                  {/* State and Zip */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block mb-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                        State <span className="text-[#d0202b] dark:text-[#f38b8f]">*</span>
                      </label>
                      <Input
                        value={formData.state || ''}
                        onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                        placeholder="Connecticut"
                        required
                      />
                    </div>
                    <div>
                      <label className="block mb-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                        Zip Code <span className="text-[#d0202b] dark:text-[#f38b8f]">*</span>
                      </label>
                      <Input
                        value={formData.zipCode || ''}
                        onChange={(e) => setFormData({ ...formData, zipCode: e.target.value })}
                        placeholder="35624"
                        maxLength={10}
                        required
                      />
                    </div>
                  </div>

                  {/* Date of Birth */}
                  <div>
                    <label className="block mb-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      Date of Birth <span className="text-[#d0202b] dark:text-[#f38b8f]">*</span>
                    </label>
                    <div className="relative">
                      <DatePicker
                        selected={selectedDate}
                        onChange={(date) => {
                          setSelectedDate(date)
                          if (date) {
                            setFormData({ ...formData, dateOfBirth: date.toISOString().split('T')[0] })
                          }
                        }}
                        dateFormat="yyyy-MM-dd"
                        className="h-10 w-full px-3 py-2 pr-10 text-sm text-[#10141a] border border-[#e3e8ea] rounded-[8px] bg-white focus:outline-none focus:border-[#007679] focus:ring-2 focus:ring-[#007679]/20 dark:border-white/10 dark:bg-[#141b21] dark:text-[#f4f6f7]"
                        placeholderText="Select date of birth"
                        showYearDropdown
                        scrollableYearDropdown
                        yearDropdownItemNumber={100}
                        maxDate={new Date()}
                        required
                      />
                      <CalendarIcon
                        className="absolute text-[#8a979d] -translate-y-1/2 pointer-events-none right-3 top-1/2"
                        size={18}
                      />
                    </div>
                  </div>

                  {/* Gender */}
                  <div>
                    <label className="block mb-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      Gender <span className="text-[#d0202b] dark:text-[#f38b8f]">*</span>
                    </label>
                    <div className="flex items-center gap-6">
                      <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <input
                          type="radio"
                          name="gender"
                          checked={formData.gender === "Male"}
                          onChange={() => setFormData({ ...formData, gender: "Male" })}
                          className="w-4 h-4 accent-[#007679]"
                          required
                        />
                        Male
                      </label>
                      <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <input
                          type="radio"
                          name="gender"
                          checked={formData.gender === "Female"}
                          onChange={() => setFormData({ ...formData, gender: "Female" })}
                          className="w-4 h-4 accent-[#007679]"
                          required
                        />
                        Female
                      </label>
                    </div>
                  </div>

                  {/* Professional Summary */}
                  <div>
                    <label className="block mb-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      Professional Summary
                    </label>
                    <VoiceEnabledTextarea
                      className="min-h-[8rem] w-full resize-none rounded-[8px] border border-[#e3e8ea] bg-white p-3 text-sm shadow-none focus-visible:border-[#007679] focus-visible:ring-2 focus-visible:ring-[#007679]/20 dark:border-white/10 dark:bg-[#141b21]"
                      rows={5}
                      value={formData.summary || ''}
                      onChange={(v) =>
                        setFormData((prev) => ({
                          ...prev,
                          summary: v.slice(0, PROFILE_SUMMARY_MAX),
                        }))
                      }
                      onVoiceAccepted={(t) =>
                        setFormData((prev) => {
                          const cur = prev.summary || '';
                          const next = cur.trim() ? `${cur.trim()} ${t.trim()}` : t.trim();
                          return { ...prev, summary: next.slice(0, PROFILE_SUMMARY_MAX) };
                        })
                      }
                      placeholder="Tell us about your professional experience, skills, and career highlights..."
                      fieldName="Professional summary"
                      pageTitle="Profile"
                      disabled={saving}
                    />
                    <p className="mt-1 text-xs text-[#5d6b73] dark:text-[#9aa4a8]">
                      {(formData.summary || '').length}/{PROFILE_SUMMARY_MAX} characters
                    </p>
                  </div>
                </div>
              </div>

              {/* Buttons at Bottom */}
              <div className="sticky bottom-0 flex gap-3 p-6 bg-white border-t border-[#edf1f2] dark:border-white/10 dark:bg-[#1b232b]">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowEdit(false)
                    setError("")
                  }}
                  className="h-10 flex-1 rounded-[6px]"
                >
                  Cancel
                </Button>
                <Button
                  className="h-10 flex-1 rounded-[6px] bg-[#003839] hover:bg-[#00494a] dark:bg-[#00a3a7] dark:text-[#06292a] dark:hover:bg-[#19b5b8]"
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </motion.div>
            </>
          </VoiceRecordingProvider>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <DeleteConfirmationModal
        isOpen={showDeleteConfirm}
        onClose={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
        isDeleting={deleting}
      />

      {/* Success Modal */}
      <AnimatePresence>
        {success && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#10141a]/30"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="px-10 py-8 text-center bg-white shadow-lg rounded-[16px] text-[#10141a] dark:text-[#f4f6f7] dark:bg-[#1b232b]"
            >
              <div className="flex justify-center mb-3">
                <div className="p-3 rounded-full bg-[#e6f6ed] dark:bg-[#20a35c]/15">
                  <span className="text-2xl text-[#16924f] dark:text-[#7fd6a3]">✔</span>
                </div>
              </div>
              <h4 className="text-lg font-semibold">Profile Updated Successfully!</h4>
              <p className="mt-1 text-sm text-[#5d6b73] dark:text-[#9aa4a8]">Your changes have been saved.</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Custom Styles */}
      <style>{`
        .phone-input-custom .PhoneInputInput {
          border: 1px solid #e3e8ea;
          border-radius: 8px;
          height: 2.5rem;
          padding: 0.5rem 0.75rem;
          font-size: 0.875rem;
          outline: none;
          width: 100%;
          background: white;
        }
        .phone-input-custom .PhoneInputInput:focus {
          border-color: #007679;
          box-shadow: 0 0 0 2px rgba(0, 118, 121, 0.2);
        }
        .dark .phone-input-custom .PhoneInputInput {
          border-color: rgba(255, 255, 255, 0.1);
          background: #141b21;
          color: #f4f6f7;
        }
        .phone-input-custom .PhoneInputCountry {
          margin-right: 0.5rem;
        }
        .react-datepicker-wrapper {
          width: 100%;
        }
      `}</style>
    </div>
  )
}

/* --- Subcomponent for Info Rows --- */
function InfoRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[12px] border border-[#e8edef] bg-[#f8fafb] px-4 py-3 dark:border-white/10 dark:bg-white/5">
      <div className="flex items-center gap-3">
        <span className="inline-flex shrink-0 items-center justify-center rounded-full w-9 h-9 bg-[#e3f6f6] text-[#007679] dark:bg-[#00a3a7]/15 dark:text-[#7fe0e2]">
          {icon}
        </span>
        <span className="text-sm font-medium text-[#5d6b73] dark:text-[#9aa4a8]">{label}</span>
      </div>
      <p className="text-sm text-right md:text-base text-[#10141a] dark:text-[#f4f6f7]">{value}</p>
    </div>
  )
}

