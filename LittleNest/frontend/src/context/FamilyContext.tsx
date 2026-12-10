import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { childrenApi, errorMessage } from "@/services/api";
import type { ChildProfile, NewChildInput } from "@/types";
import { storage } from "@/utils/storage";
import { useAuth } from "./AuthContext";

interface FamilyContextValue {
  /** Children of the signed-in parent (empty for guests). */
  children: ChildProfile[];
  selectedChild: ChildProfile | null;
  selectChild: (id: string | null) => void;
  addChild: (input: NewChildInput) => Promise<ChildProfile>;
  updateChild: (id: string, input: NewChildInput) => Promise<ChildProfile>;
  removeChild: (id: string) => Promise<void>;
  isLoading: boolean;
  error: string | null;
  reload: () => void;
}

const FamilyContext = createContext<FamilyContextValue | null>(null);

/**
 * Child profiles and the "shopping for" child. The selected child drives age
 * guidance on product pages, AI recommendations and comparison verdicts.
 * Nothing is hard-coded: guests have no children until they sign in and add one.
 */
export function FamilyProvider({ children: node }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [list, setList] = useState<ChildProfile[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setList([]);
    setError(null);
    if (!uid) {
      setSelectedId(null);
      return;
    }
    let live = true;
    setLoading(true);
    childrenApi
      .list()
      .then((kids) => {
        if (!live) return;
        setList(kids);
        const saved = storage.get<string | null>(`family:selected:${uid}`, null);
        setSelectedId(saved === "none" ? null : kids.some((k) => k.id === saved) ? saved : kids[0]?.id ?? null);
      })
      .catch((e) => live && setError(errorMessage(e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [uid, tick]);

  const selectChild = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      if (uid) storage.set(`family:selected:${uid}`, id ?? "none");
    },
    [uid],
  );

  const value = useMemo<FamilyContextValue>(
    () => ({
      children: list,
      selectedChild: list.find((c) => c.id === selectedId) ?? null,
      selectChild,
      addChild: async (input) => {
        const c = await childrenApi.create(input);
        setList((l) => [...l, c]);
        if (!selectedId) selectChild(c.id);
        return c;
      },
      updateChild: async (id, input) => {
        const c = await childrenApi.update(id, input);
        setList((l) => l.map((x) => (x.id === id ? c : x)));
        return c;
      },
      removeChild: async (id) => {
        await childrenApi.remove(id);
        setList((l) => {
          const next = l.filter((x) => x.id !== id);
          if (selectedId === id) selectChild(next[0]?.id ?? null);
          return next;
        });
      },
      isLoading,
      error,
      reload: () => setTick((t) => t + 1),
    }),
    [list, selectedId, selectChild, isLoading, error],
  );

  return <FamilyContext.Provider value={value}>{node}</FamilyContext.Provider>;
}

export function useFamily() {
  const ctx = useContext(FamilyContext);
  if (!ctx) throw new Error("useFamily must be used inside <FamilyProvider>");
  return ctx;
}
