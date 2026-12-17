import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { ExternalLink, Play, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  HELP_VIDEOS,
  HELP_VIDEO_CATEGORIES,
  isYouTubeId,
  youTubeEmbedUrl,
  youTubeThumbnailUrl,
  youTubeWatchUrl,
  type HelpVideo,
  type HelpVideoCategory,
} from "@/lib/helpVideos";
import { fieldClass, secondaryButton } from "./SupportTeamDrawer";

type Filter = "All" | HelpVideoCategory;

const hasVideo = (video: HelpVideo) => isYouTubeId(video.youtubeId);

/**
 * Help videos: one video plays at a time in a player of a set size, with a search
 * box, category filters and a grid of the other topics under it. The open video
 * is in the page address (?video=payroll), so a topic can be linked to.
 */
export function HelpVideosPanel({ videos = HELP_VIDEOS }: { videos?: HelpVideo[] }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("All");

  const selected = useMemo(
    () => videos.find((video) => video.slug === searchParams.get("video")) ?? videos.find(hasVideo) ?? videos[0],
    [videos, searchParams],
  );

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return videos.filter((video) => (filter === "All" || video.category === filter) && (!needle || video.title.toLowerCase().includes(needle)));
  }, [videos, search, filter]);

  const choose = (video: HelpVideo) => {
    setSearchParams((params) => {
      const next = new URLSearchParams(params);
      next.set("video", video.slug);
      return next;
    }, { replace: true });
  };

  if (!selected) return <p className="text-[14px] text-[#5d6b73] dark:text-[#9aa4a8]">Help videos will show up here.</p>;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <label className="sr-only" htmlFor="help-video-search">Search help videos</label>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5d6b73] dark:text-[#9aa4a8]" />
          <input
            id="help-video-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`Search ${videos.length} topics`}
            className={cn(fieldClass, "h-10 pl-9")}
          />
        </div>
        <div role="group" aria-label="Category" className="flex flex-wrap gap-1.5">
          {(["All", ...HELP_VIDEO_CATEGORIES] as Filter[]).map((value) => {
            const active = filter === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(value)}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center rounded-full border px-3 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679]",
                  active
                    ? "border-[#003839] bg-[#003839] text-white dark:border-[#00a3a7] dark:bg-[#00a3a7] dark:text-[#06292a]"
                    : "border-[#e3e8ea] text-[#10141a] hover:bg-[#f3f5f6] dark:border-white/15 dark:text-[#f4f6f7] dark:hover:bg-white/5",
                )}
              >
                {value}
              </button>
            );
          })}
        </div>
      </div>

      <section aria-label="Video player" className="rounded-[16px] border border-[#e4e7ea] bg-white p-4 dark:border-white/10 dark:bg-[#1b232b]">
        <div className="mx-auto w-full max-w-[800px]">
          <div className="relative aspect-video w-full overflow-hidden rounded-[12px] bg-[#10141a]">
            {hasVideo(selected) ? (
              <iframe
                key={selected.slug}
                src={youTubeEmbedUrl(selected.youtubeId)}
                title={selected.title}
                className="absolute inset-0 h-full w-full border-0"
                allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            ) : (
              <div className="absolute inset-0 grid place-items-center p-6 text-center text-[14px] text-[#cbd3d6]">
                This video is coming soon.
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[16px] font-medium text-[#10141a] dark:text-[#f4f6f7]">{selected.title}</h2>
              <p className="text-[12px] text-[#5d6b73] dark:text-[#9aa4a8]">
                {[selected.minutes ? `${selected.minutes} min` : null, selected.category].filter(Boolean).join(" · ")}
              </p>
              {selected.description && <p className="mt-1 text-[13px] text-[#5d6b73] dark:text-[#9aa4a8]">{selected.description}</p>}
            </div>
            {hasVideo(selected) && (
              <a href={youTubeWatchUrl(selected.youtubeId)} target="_blank" rel="noopener noreferrer" className={secondaryButton}>
                Open on YouTube
                <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
      </section>

      <section aria-label="All videos">
        <p className="mb-2 text-[12px] text-[#5d6b73] dark:text-[#9aa4a8]" aria-live="polite">
          {visible.length} {visible.length === 1 ? "video" : "videos"}
        </p>
        {visible.length === 0 ? (
          <p className="rounded-[12px] bg-[#f4f6f7] p-4 text-[13px] text-[#5d6b73] dark:bg-white/5 dark:text-[#9aa4a8]">No videos match that search.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {visible.map((video) => {
              const current = video.slug === selected.slug;
              return (
                <li key={video.slug}>
                  <button
                    type="button"
                    aria-current={current ? "true" : undefined}
                    onClick={() => choose(video)}
                    className="group block w-full cursor-pointer rounded-[12px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679]"
                  >
                    <span className={cn(
                      "relative grid aspect-video w-full place-items-center overflow-hidden rounded-[10px] bg-[#2a3138] text-white ring-offset-2 ring-offset-white dark:ring-offset-[#14181c]",
                      current ? "ring-2 ring-[#007679]" : "group-hover:ring-2 group-hover:ring-[#007679]/40",
                    )}>
                      {hasVideo(video)
                        ? <img src={youTubeThumbnailUrl(video.youtubeId)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                        : <span className="text-[11px] text-white/70">Coming soon</span>}
                      <Play aria-hidden="true" className={cn("relative h-5 w-5 drop-shadow", !hasVideo(video) && "hidden")} />
                    </span>
                    <span className="mt-1.5 block text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">{video.title}</span>
                    <span className="block text-[11px] text-[#5d6b73] dark:text-[#9aa4a8]">
                      {[video.minutes ? `${video.minutes} min` : null, video.category].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
