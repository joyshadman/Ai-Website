import { Zap } from "lucide-react";
import { cn } from "@/lib/utils";

export function CreditsChip({ credits, className }: { credits: number | null; className?: string }) {
  return (
    // Real text for screen readers, not aria-label on a span (WCAG 4.1.2, spec 0038).
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-border bg-raised px-3 py-1.5 text-caption font-semibold text-text", className)}>
      <Zap aria-hidden="true" className="size-3 fill-current text-warning" />
      {credits === null ? (
        <>
          <span aria-hidden="true">—</span>
          <span className="sr-only">Credits loading</span>
        </>
      ) : (
        <>
          {credits}
          <span className="sr-only"> credits</span>
        </>
      )}
    </span>
  );
}

