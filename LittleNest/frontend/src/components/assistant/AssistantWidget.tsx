import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Bot, Maximize2, X } from "lucide-react";
import { paths } from "@/app/paths";
import { useUI } from "@/context/UIContext";
import { Portal } from "../overlay/Overlay";
import { AssistantChat, AssistantMark } from "./AssistantChat";
import { useAssistant } from "./assistantStore";

const HIDDEN_ON: string[] = [paths.assistant, paths.checkout];

/**
 * Floating AI assistant (bottom-right, `z-widget`). A non-modal panel, so shoppers
 * can keep browsing; the conversation is shared with the full /assistant page.
 */
export function AssistantWidget() {
  const { pathname } = useLocation();
  const { cartOpen, menuOpen, quickViewId } = useUI();
  const { pending } = useAssistant();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Shopper tool: hidden on its own page, at checkout and in the seller/admin dashboards.
  if (HIDDEN_ON.includes(pathname) || /^\/(seller|admin)(\/|$)/.test(pathname)) return null;
  const covered = cartOpen || menuOpen || Boolean(quickViewId);

  return (
    <Portal>
      <AnimatePresence>
        {open && !covered && (
          <motion.section
            key="panel"
            role="dialog"
            aria-modal="false"
            aria-label="AI shopping assistant"
            data-ln-overlay
            data-lenis-prevent
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 340, damping: 30 }}
            style={{ transformOrigin: "bottom right" }}
            className="fixed inset-x-2 bottom-2 top-[max(0.5rem,env(safe-area-inset-top))] z-widget flex flex-col overflow-hidden rounded-4xl border border-line bg-paper shadow-drawer sm:inset-x-auto sm:bottom-24 sm:right-5 sm:top-auto sm:h-[min(640px,calc(100dvh-8rem))] sm:w-[400px]"
            data-testid="assistant-panel"
            data-floating
          >
            <header className="flex items-center justify-between gap-2 bg-brand px-4 py-3 text-white">
              <AssistantMark className="font-display text-lg [&>span:first-child]:bg-butter" />
              <div className="flex items-center gap-1">
                <Link to={paths.assistant} aria-label="Open full assistant page" title="Open full page" className="inline-flex size-9 items-center justify-center rounded-full transition-colors hover:bg-white/15">
                  <Maximize2 className="size-4" aria-hidden />
                </Link>
                <button type="button" aria-label="Close AI assistant" onClick={() => setOpen(false)} className="inline-flex size-9 items-center justify-center rounded-full transition-colors hover:bg-white/15">
                  <X className="size-5" aria-hidden />
                </button>
              </div>
            </header>
            <div className="min-h-0 flex-1">
              <AssistantChat variant="panel" autoFocus />
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!covered && (
          <motion.button
            key="fab"
            type="button"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            whileHover={{ scale: 1.06, rotate: -4 }}
            whileTap={{ scale: 0.92 }}
            transition={{ type: "spring", stiffness: 420, damping: 22 }}
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? "Close AI assistant" : "Open AI shopping assistant"}
            className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-widget items-center gap-2 rounded-full bg-brand py-3 pl-3.5 pr-4 font-semibold text-white shadow-lift sm:right-5 ${open ? "hidden sm:inline-flex" : "inline-flex"}`}
            data-testid="assistant-fab"
            data-floating
          >
            <span className="relative flex size-7 items-center justify-center rounded-full bg-butter text-butter-ink">
              {open ? <X className="size-4" aria-hidden /> : <Bot className="size-4" aria-hidden />}
              {pending && <span className="absolute -right-0.5 -top-0.5 size-2.5 animate-ping rounded-full bg-coral" aria-hidden />}
            </span>
            <span className="hidden text-sm min-[420px]:inline">{open ? "Close" : "Ask AI"}</span>
          </motion.button>
        )}
      </AnimatePresence>
    </Portal>
  );
}
