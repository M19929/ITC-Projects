import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronDown, Cpu, Shirt, ShieldCheck, Sparkles } from "lucide-react";
import { Badge, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { useFamily } from "@/context/FamilyContext";
import { useAsync } from "@/hooks/useAsync";
import { assistantApi } from "@/services/api";
import type { Product, SuitabilityStatus } from "@/types";
import { cn } from "@/utils/cn";

const STATUS: Record<SuitabilityStatus, { label: string; tone: "brand" | "butter" | "danger" }> = {
  Suitable: { label: "Good fit", tone: "brand" },
  PartiallySuitable: { label: "Partly suitable", tone: "butter" },
  NotSuitable: { label: "Not suitable", tone: "danger" },
};

function Body({ product }: { product: Product }) {
  const { selectedChild } = useFamily();
  const { data, error, reload } = useAsync(() => assistantApi.productCheck(product, selectedChild), [product.id, selectedChild?.id]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-28" />;
  const status = data.fit ? STATUS[data.fit.status] : null;
  return (
    <div className="flex flex-col gap-3 text-sm" data-testid="ai-check-result" data-source={data.source}>
      {data.fit && status ? (
        <div className="flex flex-col gap-1.5" data-testid="ai-fit" data-status={data.fit.status}>
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            <Sparkles className="size-4 text-brand" aria-hidden /> For {data.fit.childName}
            <Badge tone={status.tone}>{status.label}</Badge>
          </p>
          <ul className="ml-6 list-disc text-ink-soft">
            {data.fit.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="flex items-center gap-2 text-ink-soft">
          <Sparkles className="size-4 text-brand" aria-hidden /> Add or choose a child above to check the age fit.
        </p>
      )}
      <p className="flex items-start gap-2" data-testid="ai-fabric">
        <Shirt className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden /> <span>{data.fabric}</span>
      </p>
      <p className="flex items-start gap-2" data-testid="ai-safety">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden /> <span>{data.safety}</span>
      </p>
      <p className="flex items-center gap-1.5 text-xs text-ink-soft">
        <Cpu className="size-3.5" aria-hidden />
        {data.source === "ai-service" ? "LittleNest AI service" : "Built-in checks"} · {data.notice}
      </p>
    </div>
  );
}

/** "LittleNest AI check" on the product page: age fit for the selected child, fabric and safety in plain words. */
export function AiCheck({ product, className }: { product: Product; className?: string }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  return (
    <section className={cn("rounded-3xl border border-line bg-paper", className)} aria-label="LittleNest AI check">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 rounded-3xl px-4 py-3 text-left text-sm font-semibold hover:bg-cream/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-testid="ai-check-toggle"
      >
        <span className="flex items-center gap-2">
          <Sparkles className="size-4 text-brand" aria-hidden /> LittleNest AI check: fit, fabric & safety
        </span>
        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="px-4 pb-4"
          >
            <Body product={product} />
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
