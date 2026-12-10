import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useUI } from "@/context/UIContext";
import { cn } from "@/utils/cn";
import { Portal } from "../overlay/Overlay";

const icons = { success: CheckCircle2, info: Info, error: AlertCircle };

export function Toaster() {
  const { toasts, dismissToast } = useUI();
  return (
    <Portal>
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[max(5.5rem,env(safe-area-inset-bottom))] z-toast flex flex-col items-center gap-2 px-4"
      >
        <AnimatePresence initial={false}>
          {toasts.map((t) => {
            const Icon = icons[t.tone];
            return (
              <motion.div
                key={t.id}
                layout
                role="status"
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className={cn(
                  "pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-full py-2.5 pl-4 pr-2 text-sm font-semibold text-white shadow-lift",
                  t.tone === "error" ? "bg-danger" : t.tone === "info" ? "bg-navy" : "bg-brand",
                )}
                data-testid="toast"
              >
                <Icon className="size-[18px] shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{t.message}</span>
                <button type="button" aria-label="Dismiss notification" onClick={() => dismissToast(t.id)} className="inline-flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-white/15">
                  <X className="size-4" aria-hidden />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </Portal>
  );
}
