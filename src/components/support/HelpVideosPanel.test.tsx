import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/api/support", () => ({}));

import type { HelpVideo } from "@/lib/helpVideos";
import { isYouTubeId, youTubeEmbedUrl } from "@/lib/helpVideos";
import { HelpVideosPanel } from "./HelpVideosPanel";

const videos: HelpVideo[] = [
  { slug: "payroll", title: "Payroll", category: "Money", youtubeId: "dQw4w9WgXcQ", minutes: 2 },
  { slug: "timesheet", title: "Timesheet", category: "Money", youtubeId: "" },
  { slug: "incidents", title: "Incidents", category: "Care", youtubeId: "abcDEF12345" },
];

const renderPanel = (entry = "/agency/support?view=videos") =>
  render(<MemoryRouter initialEntries={[entry]}><HelpVideosPanel videos={videos} /></MemoryRouter>);

describe("HelpVideosPanel", () => {
  it("plays the first topic that has a video, in the privacy-friendly embed", () => {
    renderPanel();
    const frame = screen.getByTitle("Payroll");
    expect(frame).toHaveAttribute("src", youTubeEmbedUrl("dQw4w9WgXcQ"));
    expect(screen.getByRole("link", { name: /open on youtube/i })).toHaveAttribute("href", "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });

  it("opens the topic named in the address", () => {
    renderPanel("/agency/support?view=videos&video=incidents");
    expect(screen.getByTitle("Incidents")).toBeInTheDocument();
  });

  it("switches video when a topic is picked", () => {
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: /Incidents/ }));
    expect(screen.getByTitle("Incidents")).toBeInTheDocument();
  });

  it("shows coming soon, with no player or YouTube link, for a topic without an id", () => {
    renderPanel("/agency/support?view=videos&video=timesheet");
    expect(screen.getByText("This video is coming soon.")).toBeInTheDocument();
    expect(screen.queryByTitle("Timesheet")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /open on youtube/i })).not.toBeInTheDocument();
  });

  it("filters by search and by category", () => {
    renderPanel();
    fireEvent.change(screen.getByLabelText("Search help videos"), { target: { value: "inc" } });
    const list = screen.getByRole("region", { name: "All videos" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Search help videos"), { target: { value: "zzz" } });
    expect(screen.getByText("No videos match that search.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search help videos"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Care" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
  });

  it("accepts only well-formed YouTube ids", () => {
    expect(isYouTubeId("dQw4w9WgXcQ")).toBe(true);
    expect(isYouTubeId("")).toBe(false);
    expect(isYouTubeId("https://youtu.be/dQw4w9WgXcQ")).toBe(false);
    expect(isYouTubeId("abc\"onload=")).toBe(false);
  });
});
