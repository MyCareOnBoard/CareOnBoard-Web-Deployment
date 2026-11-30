import {ArrowUpRight} from "lucide-react";

import {Button} from "@/components/ui/button";
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from "@/components/ui/card";
import {cn} from "@/lib/utils";
import type {QualityMetric} from "../types";

export function StatCard({
  metric,
  selected,
  onSelect,
}: {
  metric: QualityMetric;
  selected?: boolean;
  onSelect: () => void;
}) {
  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onSelect();
      }}
      className={cn(
        "cursor-pointer rounded-2xl border-0 bg-[#f4f5f6] dark:bg-white/5 shadow-none transition-colors hover:bg-white dark:hover:bg-[#1b232b]",
        selected && "bg-[#003839] dark:bg-[#0f7e7d] text-white hover:bg-[#0b4c4d] dark:hover:bg-[#13908f]",
      )}
    >
      <CardHeader className="px-6 pt-6">
        <div className="flex items-start justify-between gap-4">
          <CardTitle className={cn("text-sm font-semibold", selected && "text-white")}>{metric.title}</CardTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={cn(
              "rounded-full bg-white dark:bg-[#1b232b] hover:bg-white dark:hover:bg-[#1b232b]",
              selected && "bg-white/20 hover:bg-white/25",
            )}
            aria-label={`${metric.title} details`}
          >
            <ArrowUpRight className={cn("size-4 text-muted-foreground", selected && "text-white")}/>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex gap-4 px-6 pb-6">
        <div className={cn("text-3xl font-semibold tracking-tight", selected && "text-white")}>{metric.value}</div>
        <CardDescription
          className={cn("text-sm font-medium text-[#5b636b] dark:text-[#9aa4a8]", selected && "text-white")}
        >
          {metric.description}
        </CardDescription>
      </CardContent>
    </Card>
  );
}
