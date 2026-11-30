import { BarChart3 } from "lucide-react";
import { AgencyPageHeader } from "@/components/agency/AgencyShell";

export default function OversightCenterPage() {
  return (
    <div className="min-h-[calc(100vh-200px)] space-y-6 pb-6">
      <AgencyPageHeader icon={BarChart3} title="Oversight Center" description="Network-wide oversight tools." />
      <div className="rounded-[16px] border border-[#e4e7ea] px-6 py-16 text-center dark:border-white/10">
        <p className="text-[16px] font-medium text-[#10141a] dark:text-[#f4f6f7]">Not available yet</p>
        <p className="mt-1 text-sm text-[#5b636b] dark:text-[#9aa4a8]">This feature will be available soon</p>
      </div>
    </div>
  );
}
