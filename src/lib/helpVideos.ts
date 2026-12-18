/**
 * The agency Help videos. Each video is on YouTube; paste its id (the part after
 * `v=` in the link) into `youtubeId` to turn the topic on. A topic with no id
 * shows as "Coming soon".
 */
export type HelpVideoCategory = "People" | "Money" | "Care" | "Admin";

export type HelpVideo = {
  /** Stable key used in the page address (?video=payroll). */
  slug: string;
  title: string;
  category: HelpVideoCategory;
  youtubeId: string;
  /** Length in minutes, shown on the card. Leave out until the video is final. */
  minutes?: number;
  description?: string;
};

export const HELP_VIDEO_CATEGORIES: HelpVideoCategory[] = ["People", "Money", "Care", "Admin"];

const topic = (title: string, category: HelpVideoCategory, slug: string, youtubeId = ""): HelpVideo => ({ slug, title, category, youtubeId });

export const HELP_VIDEOS: HelpVideo[] = [
  topic("Agency care", "Admin", "agency-care", "ftm0XvHP08s"),
  topic("AI Automation", "Admin", "ai-automation", "Gkx3t--IVgs"),
  topic("Announcement", "Admin", "announcement", "y2kWp1J45cE"),
  topic("Applicant", "People", "applicant", "BTkas5N4Vzs"),
  topic("Claims", "Money", "claims", "y2IhCuZXWPs"),
  topic("Client Management", "Care", "client-management", "hTWBRzi91GQ"),
  topic("Community inclusion", "Care", "community-inclusion", "wIGJxsmL_No"),
  topic("Day Program", "Care", "day-program", "xuP4H24JMMg"),
  topic("DSP Expense", "Money", "dsp-expense"),
  topic("DSP Management", "People", "dsp-management"),
  topic("Expense", "Money", "expense", "GgZ6qOU8Rsc"),
  topic("Financial Overview", "Money", "financial-overview", "S5XfXk4byak"),
  topic("Growth", "Admin", "growth"),
  topic("HHAeXchange", "Admin", "hhaexchange"),
  topic("Incidents", "Care", "incidents"),
  topic("Mileage", "Money", "mileage"),
  topic("Notes", "Care", "notes"),
  topic("Payroll", "Money", "payroll"),
  topic("Settings", "Admin", "settings"),
  topic("Shift Management", "Care", "shift-management"),
  topic("Staff Management", "People", "staff-management"),
  topic("Submitted Timesheet", "Money", "submitted-timesheet"),
  topic("Support", "Admin", "support"),
  topic("Task Management", "Care", "task-management"),
  topic("Timesheet", "Money", "timesheet"),
  topic("Training", "People", "training"),
];

/** YouTube ids are letters, digits, "-" and "_"; anything else is not a usable id. */
export const isYouTubeId = (id: string) => /^[A-Za-z0-9_-]{6,20}$/.test(id);

/** The privacy-friendly embed address, with related videos limited to the same channel. */
export const youTubeEmbedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`;
export const youTubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const youTubeThumbnailUrl = (id: string) => `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
