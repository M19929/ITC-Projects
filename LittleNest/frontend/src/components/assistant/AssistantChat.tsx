import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Bot, Check, Plus, RotateCcw, SendHorizontal, ShoppingBag, Sparkles, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { paths } from "@/app/paths";
import { ChildPicker, FitList } from "@/components/family/FamilyBits";
import { useQuickAdd } from "@/components/product/ProductCard";
import { variantName } from "@/components/product/ProductMeta";
import { CompareButton, WishlistButton } from "@/components/product/ShortlistButtons";
import { ProductImage } from "@/components/ui/ProductImage";
import { useFamily } from "@/context/FamilyContext";
import type { Recommendation } from "@/types";
import { fitWarnings } from "@/utils/ai";
import { cn } from "@/utils/cn";
import { money } from "@/utils/format";
import { assistantStore, useAssistant, type ChatMessage } from "./assistantStore";

const STARTERS = [
  "I have a 3-year-old. Can you recommend some educational toys?",
  "Gift for a 5 year old under EGP 600",
  "ملابس قطن لطفل 6 شهور أقل من 25 دولار",
];

/** Reveals bot text progressively (streaming feel); instant with reduced motion. */
function Typewriter({ text, active, onDone }: { text: string; active: boolean; onDone: () => void }) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(active && !reduce ? 0 : text.length);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!active || reduce) {
      setN(text.length);
      if (active) done.current();
      return;
    }
    const step = Math.max(1, Math.ceil(text.length / 40));
    const t = window.setInterval(() => {
      setN((v) => {
        const next = Math.min(text.length, v + step);
        if (next >= text.length) {
          window.clearInterval(t);
          window.setTimeout(() => done.current(), 0);
        }
        return next;
      });
    }, 18);
    return () => window.clearInterval(t);
  }, [active, reduce, text]);
  return (
    <>
      {text.slice(0, n)}
      {n < text.length && <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse rounded-full bg-brand/60" aria-hidden />}
    </>
  );
}

function RecommendationCard({ rec, index }: { rec: Recommendation; index: number }) {
  const { product: p, reasons } = rec;
  const { selectedChild } = useFamily();
  const color = p.colors[0];
  const quick = useQuickAdd(p, color.id);
  const warnings = fitWarnings(p, selectedChild);
  return (
    <motion.li
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.06 * index, type: "spring", stiffness: 300, damping: 28 }}
      className="relative flex gap-3 rounded-3xl border border-line bg-paper p-2.5 shadow-soft"
      data-testid="assistant-rec"
    >
      <Link to={paths.product(p.slug)} className="relative block size-20 shrink-0 overflow-hidden rounded-2xl bg-cream sm:size-24" tabIndex={-1} aria-hidden>
        <ProductImage src={color.images[0]} alt="" className="size-full" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <Link to={paths.product(p.slug)} className="font-display text-[15px] leading-snug text-ink hover:text-brand hover:underline">
            {p.name}
          </Link>
          <b className="shrink-0 text-sm">{money(p.price)}</b>
        </div>
        <ul className="flex flex-wrap gap-1" aria-label="Why it fits">
          {reasons.slice(0, 3).map((r) => (
            <li key={r} className="rounded-full bg-brand-mist px-2 py-0.5 text-[11px] font-semibold text-brand-ink" dir="auto">
              {r}
            </li>
          ))}
        </ul>
        {warnings.length > 0 && <FitList warnings={warnings} />}
        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={quick.run}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-brand px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-hover"
            aria-label={quick.needsSize ? `Choose size for ${p.name}` : `Add ${variantName(p, color.name)} to cart`}
          >
            {quick.added ? <Check className="size-3.5" aria-hidden /> : quick.needsSize ? <ShoppingBag className="size-3.5" aria-hidden /> : <Plus className="size-3.5" aria-hidden />}
            {quick.added ? "Added" : quick.needsSize ? "Choose size" : "Add"}
          </button>
          <WishlistButton product={p} variant="mini" />
          <CompareButton product={p} />
        </div>
      </div>
    </motion.li>
  );
}

function Bubble({ m, onSuggest }: { m: ChatMessage; onSuggest: (s: string) => void }) {
  const [revealed, setRevealed] = useState(!m.fresh);
  const user = m.from === "user";
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      className={cn("flex flex-col gap-2", user ? "items-end" : "items-start")}
      data-testid={user ? "chat-user" : "chat-bot"}
      data-source={m.source}
    >
      <div
        dir="auto"
        className={cn(
          "max-w-[88%] whitespace-pre-line rounded-3xl px-4 py-2.5 text-sm leading-relaxed",
          user ? "rounded-br-lg bg-brand text-white" : m.error ? "rounded-bl-lg bg-danger-soft text-danger" : "rounded-bl-lg bg-brand-mist text-ink",
        )}
      >
        {user ? m.text : <Typewriter text={m.text} active={Boolean(m.fresh)} onDone={() => (setRevealed(true), assistantStore.settle(m.id))} />}
      </div>
      {!user && revealed && (
        <>
          {m.items && m.items.length > 0 && (
            <ul className="flex w-full flex-col gap-2">
              {m.items.map((rec, i) => (
                <RecommendationCard key={rec.product.id} rec={rec} index={i} />
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {m.error && m.question && (
              <button type="button" onClick={() => onSuggest(m.question!)} className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-xs font-semibold text-brand hover:bg-brand-mist">
                <RotateCcw className="size-3.5" aria-hidden /> Try again
              </button>
            )}
            {!m.error &&
              (["up", "down"] as const).map((v) => {
                const Icon = v === "up" ? ThumbsUp : ThumbsDown;
                return (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={m.feedback === v}
                    aria-label={v === "up" ? "Helpful answer" : "Not helpful"}
                    onClick={() => assistantStore.feedback(m.id, v)}
                    className={cn("inline-flex size-7 items-center justify-center rounded-full transition-colors", m.feedback === v ? "bg-brand text-white" : "text-ink-soft hover:bg-brand-mist hover:text-brand")}
                  >
                    <Icon className="size-3.5" aria-hidden />
                  </button>
                );
              })}
            {m.source && (
              <span className="text-[11px] font-semibold text-ink-soft" data-testid="assistant-source">
                {m.source === "ai-service" ? "LittleNest AI" : "Quick picks (AI service offline)"}
              </span>
            )}
            {m.suggestions?.map((s) => (
              <button key={s} type="button" dir="auto" onClick={() => onSuggest(s)} className="rounded-full border border-line bg-paper px-3 py-1 text-xs font-semibold text-brand transition-colors hover:border-brand/40 hover:bg-brand-mist">
                {s}
              </button>
            ))}
          </div>
        </>
      )}
    </motion.li>
  );
}

function Typing() {
  return (
    <li className="flex items-center gap-1.5 self-start rounded-3xl rounded-bl-lg bg-brand-mist px-4 py-3" aria-label="Assistant is typing" data-testid="assistant-typing">
      {[0, 1, 2].map((i) => (
        <motion.span key={i} className="size-2 rounded-full bg-brand" animate={{ y: [0, -4, 0], opacity: [0.5, 1, 0.5] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
      ))}
    </li>
  );
}

/** The conversation UI, used by the /assistant page and the floating widget. */
export function AssistantChat({ variant = "page", autoFocus }: { variant?: "page" | "panel"; autoFocus?: boolean }) {
  const { messages, pending } = useAssistant();
  const { selectedChild } = useFamily();
  const [input, setInput] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  // Keep the newest message in view (also while bot text is revealing).
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  const send = (text: string) => {
    if (!text.trim() || pending) return;
    void assistantStore.send(text, selectedChild);
    setInput("");
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(input);
  };

  // Enter sends, Shift+Enter adds a line, and IME composition (e.g. Arabic/Japanese input) is respected.
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (e.nativeEvent.isComposing || e.keyCode === 229 || e.repeat) return;
    send(input);
  };

  const starters = selectedChild ? [`Ideas for ${selectedChild.name}`, ...STARTERS.slice(1)] : STARTERS;

  return (
    <div className={cn("flex min-h-0 flex-col", variant === "page" ? "h-[min(720px,calc(100dvh-12rem))] min-h-[520px]" : "h-full")}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <ChildPicker compact />
        {messages.length > 0 && (
          <button type="button" onClick={() => assistantStore.clear()} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors hover:bg-brand-mist hover:text-brand">
            <Trash2 className="size-3.5" aria-hidden /> New chat
          </button>
        )}
      </div>

      <div ref={listRef} className="ln-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5" data-lenis-prevent aria-live="polite">
        <ul className="flex flex-col gap-4" data-testid="chat-log">
          <li className="flex flex-col items-start gap-2">
            <div className="max-w-[88%] rounded-3xl rounded-bl-lg bg-brand-mist px-4 py-2.5 text-sm leading-relaxed">
              Hi! I'm the LittleNest AI assistant. Tell me your child's age, your budget and what they love, and I'll suggest safe picks from our verified sellers.
              <span className="mt-1 block" dir="rtl">
                تقدر تكتب بالعربي كمان.
              </span>
            </div>
            {messages.length === 0 && (
              <div className="flex flex-wrap gap-1.5">
                {starters.map((s) => (
                  <button key={s} type="button" dir="auto" onClick={() => send(s)} className="rounded-full border border-line bg-paper px-3 py-1.5 text-left text-xs font-semibold text-brand transition-colors hover:border-brand/40 hover:bg-brand-mist" data-testid="assistant-starter">
                    {s}
                  </button>
                ))}
              </div>
            )}
          </li>
          {messages.map((m) => (
            <Bubble key={m.id} m={m} onSuggest={send} />
          ))}
          <AnimatePresence>{pending && <Typing />}</AnimatePresence>
        </ul>
      </div>

      <form onSubmit={submit} className="border-t border-line px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-4">
        <div className="flex items-end gap-2 rounded-3xl border border-line bg-paper p-1.5 pl-4 shadow-soft transition-colors focus-within:border-brand">
          <label htmlFor={`assistant-input-${variant}`} className="sr-only">
            Ask the AI assistant
          </label>
          <textarea
            id={`assistant-input-${variant}`}
            ref={inputRef}
            rows={1}
            dir="auto"
            value={input}
            maxLength={500}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Ask about toys, clothes, gifts…"
            className="max-h-28 min-h-10 flex-1 resize-none bg-transparent py-2 text-sm text-ink outline-none placeholder:text-ink-soft/70"
            data-testid="assistant-input"
          />
          <button
            type="submit"
            disabled={!input.trim() || pending}
            aria-label="Send message"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-[background-color,transform] hover:bg-brand-hover active:scale-90 disabled:opacity-45"
          >
            <SendHorizontal className="size-[18px]" aria-hidden />
          </button>
        </div>
        <p className="mt-2 flex items-center gap-1.5 px-1 text-[11px] text-ink-soft">
          <Sparkles className="size-3.5 shrink-0 text-brand" aria-hidden />
          AI suggestions use seller and manufacturer data. Always check the age and safety label.
        </p>
      </form>
    </div>
  );
}

export function AssistantMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="flex size-8 items-center justify-center rounded-full bg-butter text-butter-ink">
        <Bot className="size-[18px]" aria-hidden />
      </span>
      <span>
        AI assistant
        <span className="ml-2 rounded-full bg-brand-mist px-2 py-0.5 align-middle font-sans text-[10px] font-bold uppercase tracking-wider text-brand-ink">AI</span>
      </span>
    </span>
  );
}
