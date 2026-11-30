import { cn } from "@/lib/utils";

/** Shared card shell, in the user panel's card style (works on the grey page and inside the agency's white card). */
export const settingsCardShellClass = cn(
  "flex flex-col overflow-hidden rounded-[16px] border border-[#e8edef] bg-white",
  "shadow-[0_1px_2px_rgba(16,40,44,0.06)] dark:border-white/10 dark:bg-[#1b232b]",
  "[content-visibility:auto] [contain-intrinsic-size:auto_320px]",
);

export const settingsCardHeaderClass = "border-b border-[#edf1f2] px-5 py-4 sm:px-6 dark:border-white/10";

export const settingsCardTitleClass =
  "text-lg font-semibold text-[#10141a] dark:text-[#f4f6f7]";

export const settingsCardSubtitleClass = "mt-0.5 text-[13px] leading-snug text-[#5d6b73] dark:text-[#9aa4a8]";

export const settingsCardBodyClass = "px-5 py-4 sm:px-6 sm:py-5";

export const settingsFieldLabelClass =
  "text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]";

export const settingsFieldDescriptionClass = "mt-1 text-[13px] leading-snug text-[#5d6b73] dark:text-[#9aa4a8]";

export const settingsAlertInfoClass =
  "flex items-start gap-2 rounded-[10px] border border-[#cfeaea] bg-[#f2fbfb] p-3 text-sm text-[#10141a] dark:border-[#00a3a7]/25 dark:bg-[#00a3a7]/10 dark:text-[#f4f6f7]";

export const settingsAlertErrorClass =
  "flex items-start gap-2 rounded-[10px] border border-[#f6c9c6] bg-[#fdecec] p-3 text-sm text-[#a62b20] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#f3a08c]";

/** Segmented tabs, as on the user panel's Profile & settings. */
export const settingsTabListClass =
  "flex w-full items-center gap-1 overflow-x-auto rounded-[10px] bg-[#f3f5f6] p-1 sm:w-fit dark:bg-white/5";

export const settingsTabPillActiveClass =
  "h-9 rounded-[8px] bg-white px-4 text-[14px] font-medium text-[#10141a] shadow-[0_1px_2px_rgba(16,40,44,0.08)] dark:bg-[#26313a] dark:text-[#f4f6f7]";

export const settingsTabPillInactiveClass =
  "h-9 rounded-[8px] px-4 text-[14px] font-medium text-[#5d6b73] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:text-[#f4f6f7]";

/** Flat sections (see settingsLayout): split by a line instead of sitting in their own card. */
export const settingsFlatSectionClass =
  "flex flex-col border-b border-[#edf1f2] pb-6 dark:border-white/10";

export const settingsFlatTitleClass = "text-[15px] font-semibold text-[#10141a] dark:text-[#f4f6f7]";

export const settingsActionBtnClass =
  "h-10 min-h-10 rounded-[6px] px-4 text-[14px] font-semibold shadow-none transition-colors focus-visible:ring-offset-0";

/** Primary (dark teal) and secondary (outlined) action buttons. */
export const settingsPrimaryBtnClass =
  "border border-[#003839] bg-[#003839] text-white hover:bg-[#00494a] hover:text-white dark:border-[#00a3a7] dark:bg-[#00a3a7] dark:text-[#06292a] dark:hover:bg-[#19b5b8]";

export const settingsSecondaryBtnClass =
  "border border-[#e3e8ea] bg-white text-[#10141a] hover:bg-[#f3f5f6] hover:text-[#10141a] dark:border-white/10 dark:bg-transparent dark:text-[#f4f6f7] dark:hover:bg-white/5";

/** On/off switch colours, as on the user panel's notification settings. */
export const settingsSwitchClass = "data-[state=checked]:bg-[#20a35c] dark:data-[state=unchecked]:bg-white/20";
