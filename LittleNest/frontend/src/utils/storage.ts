/** localStorage wrapper that never throws (private mode, blocked storage). Keys are namespaced. */
const NS = "littlenest:";

export const storage = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = window.localStorage.getItem(NS + key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      window.localStorage.setItem(NS + key, JSON.stringify(value));
    } catch {
      /* storage unavailable: state stays in memory */
    }
  },
  clear(key: string) {
    try {
      window.localStorage.removeItem(NS + key);
    } catch {
      /* ignore */
    }
  },
};

/**
 * Same API on sessionStorage (cleared when the tab closes). Used for the real API's access token:
 * a JWT is a bearer credential, so it is kept no longer than the browsing session.
 */
export const sessionStore = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = window.sessionStorage.getItem(NS + key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      window.sessionStorage.setItem(NS + key, JSON.stringify(value));
    } catch {
      /* storage unavailable: state stays in memory */
    }
  },
  clear(key: string) {
    try {
      window.sessionStorage.removeItem(NS + key);
    } catch {
      /* ignore */
    }
  },
};
