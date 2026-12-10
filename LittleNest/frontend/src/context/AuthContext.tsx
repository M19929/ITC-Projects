import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { USE_MOCKS, authApi, tokenStore } from "@/services/api";
import { events } from "@/services/events";
import type { AuthSession, LoginInput, RegisterInput, User, UserRole } from "@/types";
import { sessionStore, storage } from "@/utils/storage";

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  login: (input: LoginInput) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  demoLogin: (role?: UserRole) => Promise<User>;
  /** Replace the stored user after a profile edit (token unchanged). */
  updateUser: (user: User) => void;
  /** Ask the server for a fresh token with the current role (e.g. after a store is approved). */
  refreshSession: () => Promise<User | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const KEY = "session";
/**
 * Where the session lives. Real API: sessionStorage only (the JWT is a bearer credential; it should not
 * outlive the browsing session, and the strict CSP keeps third-party scripts away from it).
 * Mock: localStorage, so "Remember me" survives restarts in the demo.
 */
const store = USE_MOCKS ? storage : sessionStore;

function restore(): AuthSession | null {
  const s = store.get<AuthSession | null>(KEY, null);
  if (!s || new Date(s.expiresAt).getTime() < Date.now()) {
    store.clear(KEY);
    return null;
  }
  tokenStore.set(s.accessToken);
  tokenStore.setUser(s.user);
  return s;
}

/** Owns the signed-in user and access token. Seller/admin modules read `user.role`. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(restore);

  const accept = useCallback((s: AuthSession, remember = true) => {
    tokenStore.set(s.accessToken);
    tokenStore.setUser(s.user);
    setSession(s);
    if (remember || !USE_MOCKS) store.set(KEY, s);
    else store.clear(KEY);
    events.emit("auth:login", { userId: s.user.id, role: s.user.role });
    return s.user;
  }, []);

  // The API rejected our token (expired or revoked): drop the session so guarded pages ask to sign in again.
  useEffect(
    () =>
      events.on("auth:expired", () => {
        tokenStore.set(null);
        store.clear(KEY);
        setSession(null);
      }),
    [],
  );

  // Sign out automatically when the token expires (no refresh tokens: the user signs in again).
  useEffect(() => {
    if (!session) return;
    const ms = new Date(session.expiresAt).getTime() - Date.now();
    const t = window.setTimeout(() => events.emit("auth:expired", {}), Math.max(0, Math.min(ms, 2_147_000_000)));
    return () => window.clearTimeout(t);
  }, [session]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: Boolean(session),
      login: async (input) => accept(await authApi.login(input), input.remember ?? true),
      register: async (input) => accept(await authApi.register(input)),
      demoLogin: async (role = "customer") => accept(await authApi.demo(role)),
      updateUser: (user) => {
        tokenStore.setUser(user);
        setSession((s) => {
          if (!s) return s;
          const next = { ...s, user };
          if (store.get<AuthSession | null>(KEY, null)) store.set(KEY, next);
          return next;
        });
      },
      refreshSession: async () => {
        if (!session) return null;
        const next = await authApi.refresh();
        return accept(next, Boolean(store.get<AuthSession | null>(KEY, null)));
      },
      logout: async () => {
        await authApi.logout().catch(() => undefined);
        tokenStore.set(null);
        store.clear(KEY);
        setSession(null);
        events.emit("auth:logout", {});
      },
    }),
    [session, accept],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
