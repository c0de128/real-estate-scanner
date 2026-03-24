import { cn } from "@/lib/utils";

interface ScoreBadgeProps {
  score: number | null;
  className?: string;
}

export function ScoreBadge({ score, className }: ScoreBadgeProps) {
  if (score === null) {
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
          "bg-muted text-muted-foreground",
          className
        )}
      >
        N/A
      </span>
    );
  }

  const color =
    score >= 70
      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20"
      : score >= 50
        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 ring-amber-500/20"
        : "bg-red-500/15 text-red-600 dark:text-red-400 ring-red-500/20";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset",
        color,
        className
      )}
    >
      {score}
    </span>
  );
}
