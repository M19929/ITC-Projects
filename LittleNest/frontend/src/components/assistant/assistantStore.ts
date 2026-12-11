import { useSyncExternalStore } from "react";
import { assistantApi, errorMessage } from "@/services/api";
import { events } from "@/services/events";
import type { ChildProfile, Recommendation } from "@/types";

export interface ChatMessage {
  /** Who answered (live mode): the AI service, or the built-in rules when it is offline. */
  source?: "ai-service" | "local";
  id: string;
  from: "user" | "bot";
  text: string;
  items?: Recommendation[];
  suggestions?: string[];
  error?: boolean;
  feedback?: "up" | "down";
  /** True until the typewriter reveal has finished once. */
  fresh?: boolean;
  /** The question that produced this reply, for "try again". */
  question?: string;
}

interface State {
  messages: ChatMessage[];
  pending: boolean;
}

const KEY = "littlenest:assistant";
const MAX = 30;

function load(): ChatMessage[] {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as ChatMessage[]).map((m) => ({ ...m, fresh: false })) : [];
  } catch {
    return [];
  }
}

let state: State = { messages: typeof window === "undefined" ? [] : load(), pending: false };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(state.messages.slice(-MAX)));
  } catch {
    /* private mode: keep in memory */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

let seq = 0;
const nextId = () => `m${Date.now()}_${seq++}`;
/** Bumped on clear(): a reply that comes back after the history was cleared (e.g. sign-out) is dropped. */
let generation = 0;

/** One conversation shared by the floating widget and the /assistant page. */
export const assistantStore = {
  async send(text: string, child: ChildProfile | null) {
    const message = text.trim();
    if (!message || state.pending) return;
    const asked = generation;
    set({ messages: [...state.messages, { id: nextId(), from: "user" as const, text: message }].slice(-MAX), pending: true });
    events.emit("assistant:ask", { length: message.length, withChild: Boolean(child) });
    try {
      const res = await assistantApi.chat({ message, child });
      if (asked !== generation) return;
      set({
        pending: false,
        messages: [...state.messages, { id: nextId(), from: "bot" as const, text: res.reply, items: res.items, suggestions: res.suggestions, source: res.source, fresh: true, question: message }].slice(-MAX),
      });
    } catch (e) {
      if (asked !== generation) return;
      set({
        pending: false,
        messages: [...state.messages, { id: nextId(), from: "bot" as const, text: `Sorry, I couldn't answer that: ${errorMessage(e)}`, error: true, question: message, fresh: true }],
      });
    }
  },
  settle(id: string) {
    if (state.messages.some((m) => m.id === id && m.fresh)) set({ messages: state.messages.map((m) => (m.id === id ? { ...m, fresh: false } : m)) });
  },
  feedback(id: string, value: "up" | "down") {
    set({ messages: state.messages.map((m) => (m.id === id ? { ...m, feedback: m.feedback === value ? undefined : value } : m)) });
  },
  clear() {
    generation++;
    set({ messages: [], pending: false });
  },
  /** Current state, for non-React callers and tests. */
  snapshot: (): Readonly<State> => state,
};

// The history can name children and show their recommendations: never hand it to the next person who
// signs in on this device (or tab).
events.on("auth:logout", () => assistantStore.clear());
events.on("auth:expired", () => assistantStore.clear());

export function useAssistant() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
