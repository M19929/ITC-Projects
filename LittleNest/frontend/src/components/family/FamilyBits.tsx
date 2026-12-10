import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Baby, CheckCircle2, Info, OctagonAlert, UserPlus } from "lucide-react";
import { paths } from "@/app/paths";
import { useAuth } from "@/context/AuthContext";
import { useFamily } from "@/context/FamilyContext";
import type { ChildProfile, FitWarning, Product } from "@/types";
import { ageInMonths, fitWarnings, formatAge } from "@/utils/ai";
import { cn } from "@/utils/cn";

export const childLabel = (c: ChildProfile) => `${c.name} (${formatAge(ageInMonths(c.dob))})`;

/**
 * Which child age guidance is for. Signed-in parents pick from their children;
 * everyone else gets a gentle link to add one (never a hard-coded name).
 */
export function ChildPicker({ className, compact }: { className?: string; compact?: boolean }) {
  const { user } = useAuth();
  const { children, selectedChild, selectChild, isLoading } = useFamily();

  if (!user || (!isLoading && children.length === 0))
    return (
      <Link
        to={paths.profile}
        className={cn("inline-flex items-center gap-1.5 rounded-full border border-dashed border-brand/40 px-3 py-1.5 text-sm font-semibold text-brand transition-colors hover:bg-brand-mist", className)}
      >
        <UserPlus className="size-4" aria-hidden /> {user ? "Add your child" : "Add your child for age tips"}
      </Link>
    );

  return (
    <label className={cn("inline-flex items-center gap-2 rounded-full border border-line bg-paper py-1 pl-3 pr-1 text-sm shadow-soft", className)}>
      <Baby className="size-4 shrink-0 text-brand" aria-hidden />
      {!compact && <span className="font-semibold text-ink-soft">Child</span>}
      <select
        value={selectedChild?.id ?? ""}
        onChange={(e) => selectChild(e.target.value || null)}
        className="h-8 min-w-0 cursor-pointer rounded-full bg-brand-mist px-3 font-semibold text-brand-ink outline-none focus-visible:ring-2 focus-visible:ring-brand"
        aria-label="Child for age guidance"
        data-testid="child-picker"
      >
        <option value="">No child selected</option>
        {children.map((c) => (
          <option key={c.id} value={c.id}>
            {childLabel(c)}
          </option>
        ))}
      </select>
    </label>
  );
}

const LEVEL = {
  danger: { icon: OctagonAlert, cls: "bg-danger-soft text-danger" },
  warn: { icon: AlertTriangle, cls: "bg-sand text-sand-ink" },
  info: { icon: Info, cls: "bg-sky text-sky-ink" },
} as const;

export function FitList({ warnings, className }: { warnings: FitWarning[]; className?: string }) {
  return (
    <ul className={cn("flex flex-col gap-1.5", className)}>
      {warnings.map((w) => {
        const { icon: Icon, cls } = LEVEL[w.level];
        return (
          <li key={w.text} className={cn("flex items-start gap-2 rounded-2xl px-3 py-2 text-xs font-semibold leading-snug", cls)} data-fit={w.level}>
            <Icon className="mt-px size-4 shrink-0" aria-hidden />
            {w.text}
          </li>
        );
      })}
    </ul>
  );
}

/** Age fit of one product for the selected child (product page, quick view, wishlist). */
export function ChildFit({ product, className }: { product: Product; className?: string }) {
  const { selectedChild } = useFamily();
  const warnings = fitWarnings(product, selectedChild);
  return (
    <AnimatePresence initial={false} mode="wait">
      {selectedChild && (
        <motion.div
          key={selectedChild.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22 }}
          className={className}
          data-testid="child-fit"
        >
          {warnings.length ? (
            <FitList warnings={warnings} />
          ) : (
            <p className="flex items-center gap-2 rounded-2xl bg-brand-mist px-3 py-2 text-xs font-semibold text-brand-ink">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden /> Good fit for {childLabel(selectedChild)}
            </p>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
