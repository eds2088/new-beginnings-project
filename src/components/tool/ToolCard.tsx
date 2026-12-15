import { Link } from "@tanstack/react-router";
import type { ToolDef } from "@/tools/types";
import { ToolIcon } from "./ToolIcon";
import { cn } from "@/lib/utils";

export function ToolCard({ tool, className }: { tool: ToolDef; className?: string }) {
  return (
    <Link
      to="/$toolId"
      params={{ toolId: tool.id }}
      className={cn(
        "group flex h-full flex-col gap-2.5 rounded-2xl border bg-card p-3.5 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[var(--shadow-card)] sm:gap-3 sm:p-5",
        className,
      )}
      data-testid={`tool-card-${tool.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <ToolIcon name={tool.icon} category={tool.category} />
        {tool.mode === "ai" ? (
          <span className="rounded-full bg-accent/30 px-2 py-0.5 text-[11px] font-semibold">
            IA
          </span>
        ) : tool.badge ? (
          <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">
            {tool.badge === "novo" ? "Novo" : "Beta"}
          </span>
        ) : null}
      </div>
      <div>
        <h3 className="font-semibold leading-snug text-foreground group-hover:text-primary">
          {tool.name}
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{tool.description}</p>
      </div>
    </Link>
  );
}
