import type { SuperAdminStaffDetail } from "@/lib/api/staff-directory";

export function StaffProfileTab({ staff }: { staff: SuperAdminStaffDetail }) {
  const fields = [
    ["Email", staff.profile.email],
    ["Phone", staff.profile.phone],
    ["Role", staff.profile.role],
    ["Status", staff.profile.status],
    ["Agency", staff.profile.agency.name],
    ["Address", staff.profile.address],
    ["Date of birth", staff.profile.dateOfBirth ? new Date(staff.profile.dateOfBirth).toLocaleDateString() : null],
    ["Hire date", staff.profile.hireDate ? new Date(staff.profile.hireDate).toLocaleDateString() : null],
    ["Available for work", staff.profile.workAvailability == null ? null : staff.profile.workAvailability ? "Yes" : "No"],
    ["Created", staff.profile.createdAt ? new Date(staff.profile.createdAt).toLocaleDateString() : null],
  ].filter((field): field is [string, string] => Boolean(field[1]));

  return (
    <section className="rounded-[16px] border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] p-5 sm:p-6" aria-label="Staff profile">
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <p className="text-xs text-[#6b737a] dark:text-[#9aa4a8]">{label}</p>
            <p className="mt-1 break-words text-sm font-medium capitalize text-[#10141a] dark:text-[#f4f6f7]">{value}</p>
          </div>
        ))}
      </div>
      {staff.profile.bio ? <div className="mt-6 border-t border-[#eceef0] pt-5 dark:border-white/10"><p className="text-xs text-[#6b737a] dark:text-[#9aa4a8]">Bio</p><p className="mt-1 whitespace-pre-wrap text-sm text-[#10141a] dark:text-[#f4f6f7]">{staff.profile.bio}</p></div> : null}
    </section>
  );
}
