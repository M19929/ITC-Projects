import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useScrollLock } from "@/hooks/useSmoothScroll";
import { cn } from "@/utils/cn";

/*
 * Why the old drawers showed black bars in Chrome:
 *  1. Overlays used `backdrop-filter: blur()` on a full-viewport element while
 *     animating its opacity. Chrome composites that layer without the page
 *     behind it at the edges and paints black strips during the animation.
 *  2. Fixed panels were rendered inside page wrappers that animate `transform`,
 *     which turns `position: fixed` into "fixed to the wrapper", so panels
 *     clipped and slid outside the viewport.
 *  3. <html> had no background, so anything outside <body> painted black.
 * Fixes: portal to #ln-overlay-root, a plain translucent backdrop, dvh sizing,
 * an html background and `scrollbar-gutter: stable` (see globals.css).
 */

function overlayRoot() {
  let el = document.getElementById("ln-overlay-root");
  if (!el) {
    el = document.createElement("div");
    el.id = "ln-overlay-root";
    document.body.appendChild(el);
  }
  return el;
}

export function Portal({ children }: { children: ReactNode }) {
  return createPortal(children, overlayRoot());
}

/** Keeps keyboard focus inside the panel; restores it to the opener on close. */
function useFocusTrap(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = ref.current;
    const t = window.setTimeout(() => {
      const first = panel?.querySelector<HTMLElement>("[data-autofocus]") ?? panel;
      first?.focus({ preventScroll: true });
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const nodes = panel.querySelectorAll<HTMLElement>(
        'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])',
      );
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      previous?.focus?.({ preventScroll: true });
    };
  }, [open]);
  return ref;
}

function Backdrop({ onClick }: { onClick: () => void }) {
  return (
    <motion.div
      aria-hidden
      className="fixed inset-0 z-backdrop bg-[rgba(34,44,41,0.42)]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      onClick={onClick}
    />
  );
}

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  side?: "left" | "right";
  title: ReactNode;
  label: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  tone?: "light" | "brand";
}

export function Drawer({ open, onClose, side = "right", title, label, children, footer, className, tone = "light" }: DrawerProps) {
  useScrollLock(open);
  const ref = useFocusTrap(open, onClose);
  const from = side === "right" ? "100%" : "-100%";
  return (
    <Portal>
      <AnimatePresence>
        {open && <Backdrop key="backdrop" onClick={onClose} />}
        {open && (
            <motion.div
              key="panel"
              ref={ref}
              role="dialog"
              aria-modal="true"
              aria-label={label}
              tabIndex={-1}
              data-ln-overlay
              data-lenis-prevent
              initial={{ x: from }}
              animate={{ x: 0 }}
              exit={{ x: from }}
              transition={{ type: "spring", stiffness: 260, damping: 32 }}
              className={cn(
                "fixed inset-y-0 z-drawer flex h-[100dvh] w-full max-w-[420px] flex-col shadow-drawer outline-none",
                side === "right" ? "right-0 rounded-l-4xl" : "left-0 rounded-r-4xl",
                tone === "brand" ? "bg-brand text-white" : "bg-paper text-ink",
                className,
              )}
            >
              <div className={cn("flex items-center justify-between gap-4 px-6 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))]", tone === "light" && "border-b border-line")}>
                <div className="min-w-0 text-xl font-display">{title}</div>
                <button
                  type="button"
                  aria-label={`Close ${label.toLowerCase()}`}
                  onClick={onClose}
                  className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-colors", tone === "brand" ? "hover:bg-white/15" : "hover:bg-brand-mist")}
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>
              <div className="ln-scroll min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
              {footer && (
                <div className="border-t border-line bg-paper px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">{footer}</div>
              )}
            </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}

export function Modal({ open, onClose, label, children, className }: { open: boolean; onClose: () => void; label: string; children: ReactNode; className?: string }) {
  useScrollLock(open);
  const ref = useFocusTrap(open, onClose);
  return (
    <Portal>
      <AnimatePresence>
        {open && <Backdrop key="backdrop" onClick={onClose} />}
        {open && (
          <motion.div key="layer" className="pointer-events-none fixed inset-0 z-modal flex items-end justify-center p-0 sm:items-center sm:p-6" exit={{ opacity: 1 }}>
            {/* Centering layer: pointer-events pass through to the backdrop outside the dialog. */}
              <motion.div
                ref={ref}
                role="dialog"
                aria-modal="true"
                aria-label={label}
                tabIndex={-1}
                data-ln-overlay
                data-lenis-prevent
                initial={{ opacity: 0, y: 40, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 30, scale: 0.98 }}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
                className={cn(
                  "ln-scroll pointer-events-auto relative max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-t-4xl bg-paper shadow-drawer outline-none sm:rounded-4xl",
                  className,
                )}
              >
                <button
                  type="button"
                  aria-label="Close"
                  onClick={onClose}
                  className="absolute right-4 top-4 z-10 inline-flex size-10 items-center justify-center rounded-full bg-paper/90 text-ink shadow-soft transition-colors hover:bg-brand-mist"
                >
                  <X className="size-5" aria-hidden />
                </button>
                {children}
              </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}
