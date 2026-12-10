import { useId, type ReactNode } from "react";
import { cn } from "@/utils/cn";

/** Labelled form field with an error line. Pass a render function to get the generated input id. */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children: (id: string, describedBy?: string) => ReactNode;
}) {
  const id = useId();
  const msg = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="ln-label">
        {label}
      </label>
      {children(id, msg)}
      {error ? (
        <p id={msg} className="mt-1 pl-1 text-xs font-semibold text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={msg} className="mt-1 pl-1 text-xs text-ink-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Stat tile for dashboards. */
export function StatTile({ label, value, tone = "brand", icon }: { label: string; value: ReactNode; tone?: "brand" | "blush" | "sky" | "butter" | "sand"; icon?: ReactNode }) {
  const tones = {
    brand: "bg-brand-mist text-brand-ink",
    blush: "bg-blush text-blush-ink",
    sky: "bg-sky text-sky-ink",
    butter: "bg-butter text-butter-ink",
    sand: "bg-sand text-sand-ink",
  };
  return (
    <div className={cn("flex flex-col gap-1 rounded-4xl p-5 shadow-clay", tones[tone])} data-dash-card>
      <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] opacity-85">
        {icon}
        {label}
      </span>
      <span className="font-display text-3xl tabular-nums sm:text-4xl">{value}</span>
    </div>
  );
}
