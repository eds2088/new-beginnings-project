import {
  Code,
  Combine,
  Eraser,
  EyeOff,
  FileMinus,
  FileOutput,
  FileSearch,
  FileText,
  FileType,
  GitCompare,
  Image,
  ImagePlus,
  Images,
  Languages,
  LayoutGrid,
  ListOrdered,
  Lock,
  LockOpen,
  MessagesSquare,
  Minimize2,
  MonitorPlay,
  PenLine,
  Presentation,
  RotateCw,
  ScanLine,
  ScanText,
  Scissors,
  Sheet,
  ShieldCheck,
  Signature,
  Sparkles,
  Stamp,
  Table,
  TableProperties,
  TextCursor,
  TextCursorInput,
  Type,
  WandSparkles,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { ToolCategory } from "@/tools/types";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  Code,
  Combine,
  Eraser,
  EyeOff,
  FileMinus,
  FileOutput,
  FileSearch,
  FileText,
  FileType,
  GitCompare,
  Image,
  ImagePlus,
  Images,
  Languages,
  LayoutGrid,
  ListOrdered,
  Lock,
  LockOpen,
  MessagesSquare,
  Minimize2,
  MonitorPlay,
  PenLine,
  Presentation,
  RotateCw,
  ScanLine,
  ScanText,
  Scissors,
  Sheet,
  ShieldCheck,
  Signature,
  Sparkles,
  Stamp,
  Table,
  TableProperties,
  TextCursor,
  TextCursorInput,
  Type,
  WandSparkles,
  Wrench,
};

/** Cor de fundo do ícone por categoria (tokens da marca). */
export const CATEGORY_TONE: Record<ToolCategory, string> = {
  organizar: "bg-secondary text-secondary-foreground",
  otimizar: "bg-accent/25 text-foreground",
  converter:
    "bg-[oklch(0.95_0.03_250)] text-[oklch(0.42_0.12_255)] dark:bg-[oklch(0.33_0.06_255)] dark:text-[oklch(0.86_0.07_250)]",
  editar:
    "bg-[oklch(0.95_0.03_20)] text-[oklch(0.5_0.17_23)] dark:bg-[oklch(0.33_0.07_20)] dark:text-[oklch(0.86_0.08_20)]",
  seguranca: "bg-muted text-foreground",
  ocr: "bg-[oklch(0.95_0.03_300)] text-[oklch(0.45_0.13_300)] dark:bg-[oklch(0.33_0.06_300)] dark:text-[oklch(0.87_0.07_300)]",
  ia: "bg-gradient-to-br from-accent/40 to-secondary text-foreground",
};

export function ToolIcon({
  name,
  category,
  className,
  size = "md",
}: {
  name: string;
  category?: ToolCategory;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const Icon = ICONS[name] ?? FileText;
  const box =
    size === "sm"
      ? "h-8 w-8 rounded-lg"
      : size === "lg"
        ? "h-14 w-14 rounded-2xl"
        : "h-11 w-11 rounded-xl";
  const icon = size === "sm" ? "h-4 w-4" : size === "lg" ? "h-7 w-7" : "h-5 w-5";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        box,
        category ? CATEGORY_TONE[category] : "bg-secondary text-secondary-foreground",
        className,
      )}
    >
      <Icon className={icon} strokeWidth={2} />
    </span>
  );
}
