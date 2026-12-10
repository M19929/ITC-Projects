import type { HTMLAttributes, ReactNode } from "react";
import { motion } from "motion/react";
import { Star } from "lucide-react";
import { cn } from "@/utils/cn";
import { spring } from "@/utils/motion";

/** Rounded surface. `padded={false}` for edge-to-edge content (tables, chat). */
export function Card({ className, children, padded = true, ...rest }: HTMLAttributes<HTMLDivElement> & { padded?: boolean }) {
  return (
    <div className={cn("rounded-4xl border border-line bg-paper shadow-soft", padded && "p-5 sm:p-6", className)} {...rest}>
      {children}
    </div>
  );
}

type Tone = "brand" | "blush" | "sky" | "sand" | "butter" | "danger" | "neutral";
const tones: Record<Tone, string> = {
  brand: "bg-brand-mist text-brand-ink",
  blush: "bg-blush text-blush-ink",
  sky: "bg-sky text-sky-ink",
  sand: "bg-sand text-sand-ink",
  butter: "bg-butter text-butter-ink",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-cream text-ink-soft border border-line",
};

export function Badge({ tone = "brand", icon, children, className }: { tone?: Tone; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", tones[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

export function Rating({ value, count, size = "sm" }: { value: number; count?: number; size?: "sm" | "md" }) {
  return (
    <span className={cn("inline-flex items-center gap-1 font-semibold text-butter-ink", size === "md" ? "text-base" : "text-sm")}>
      <Star className={size === "md" ? "size-[18px]" : "size-3.5"} fill="#FDE68A" strokeWidth={2} aria-hidden />
      <span>{value.toFixed(1)}</span>
      {count !== undefined && <span className="font-normal text-ink-soft">({count})</span>}
      <span className="sr-only">out of 5 stars</span>
    </span>
  );
}

/**
 * Segmented "pill" choice with a sliding active background (shared layoutId per group).
 * Pass `slide={false}` inside drawers/modals: a shared-layout animation inside an
 * exiting AnimatePresence subtree prevents the overlay from unmounting.
 */
export function Pill({
  active,
  onClick,
  children,
  group,
  className,
  slide = true,
  role,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  group: string;
  className?: string;
  slide?: boolean;
  /** "tab" for view switchers (inside a role="tablist"); default is a toggle button. */
  role?: "tab";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      role={role}
      aria-selected={role === "tab" ? active : undefined}
      aria-pressed={role === "tab" ? undefined : active}
      className={cn(
        "relative isolate rounded-full border px-4 py-2 text-sm font-semibold transition-colors duration-200",
        active ? "border-brand text-white" : "border-line bg-paper text-ink hover:border-brand/40",
        active && !slide && "bg-brand",
        className,
      )}
    >
      {active && slide && <motion.span layoutId={`pill-${group}`} className="absolute inset-0 -z-10 rounded-full bg-brand" transition={spring} />}
      {children}
    </button>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-2xl bg-line/70", className)} aria-hidden />;
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 flex size-16 items-center justify-center rounded-full bg-brand-mist text-brand-ink">{icon}</div>
      <h3 className="text-2xl">{title}</h3>
      <p className="mb-6 mt-1.5 max-w-sm text-sm text-ink-soft">{body}</p>
      {action}
    </Card>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-4xl border border-danger/20 bg-danger-soft px-6 py-10 text-center">
      <p className="font-semibold text-danger">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="rounded-full bg-paper px-5 py-2 text-sm font-semibold text-danger shadow-soft">
          Try again
        </button>
      )}
    </div>
  );
}

export function SectionHeading({ eyebrow, title, action, className, level = 2 }: { eyebrow?: string; title: ReactNode; action?: ReactNode; className?: string; level?: 1 | 2 }) {
  const H = level === 1 ? "h1" : "h2";
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-3", className)}>
      <div>
        {eyebrow && <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.2em] text-brand">{eyebrow}</p>}
        <H className={level === 1 ? "text-4xl text-ink sm:text-5xl" : "text-3xl text-ink sm:text-4xl"}>{title}</H>
      </div>
      {action}
    </div>
  );
}
