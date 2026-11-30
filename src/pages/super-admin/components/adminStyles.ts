import { agencyOutlineButton } from "@/components/agency/AgencyListKit";
import { cn } from "@/lib/utils";

/** Outline button for a destructive action (deactivate, delete, remove a plan). */
export const adminDangerOutlineButton = cn(
  agencyOutlineButton,
  "border-[#f0b8b3] text-[#b42318] hover:bg-[#fdf2f1] focus-visible:outline-[#e5484d] dark:border-[#ff6b5e]/40 dark:text-[#f8a1a1] dark:hover:bg-[#ff6b5e]/10",
);
