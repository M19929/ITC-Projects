import type { ApiProblem, User } from "@/types";
import { events } from "../events";
import { API_BASE_URL, REQUEST_TIMEOUT_MS } from "./config";

/** Typed error thrown for any failed request. UI code only ever catches this. */
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(problem: ApiProblem) {
    super(problem.detail || problem.title);
    this.name = "ApiError";
    this.status = problem.status;
    this.code = problem.code;
    this.fieldErrors = problem.errors;
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

/** An error whose message was written for shoppers (e.g. "That image is larger than 12 MB."). */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

const GENERIC = "Something went wrong. Please try again.";

/**
 * The only way the UI turns an error into text. It never shows stack traces,
 * raw exception messages or server internals: unknown errors and 5xx responses
 * become a friendly generic message.
 */
export const errorMessage = (e: unknown): string => {
  if (isApiError(e)) return e.status >= 500 ? "Something went wrong on our side. Please try again in a moment." : e.message || GENERIC;
  if (e instanceof UserError) return e.message;
  return GENERIC;
};

/** Bearer token holder (memory only). AuthContext writes it; the HTTP client reads it. */
let accessToken: string | null = null;
let sessionUser: User | null = null;
export const tokenStore = {
  get: () => accessToken,
  set: (t: string | null) => {
    accessToken = t;
    if (!t) sessionUser = null;
  },
  /** The signed-in user (adapters use it for display fields the API doesn't return, e.g. recipient name). */
  user: () => sessionUser,
  setUser: (u: User | null) => {
    sessionUser = u;
  },
};

type Query = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Absolute service base URL (defaults to API_BASE_URL). */
  base?: string;
  query?: Query;
  /** JSON-serialisable body, or FormData for uploads (Content-Type is then set by the browser). */
  body?: unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

const toQuery = (q?: Query) => {
  if (!q) return "";
  const params = new URLSearchParams();
  Object.entries(q).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "" && v !== "all") params.set(k, String(v));
  });
  const s = params.toString();
  return s ? `?${s}` : "";
};

/** fetch wrapper: JSON in/out, auth header, timeout, typed errors. */
export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  opts.signal?.addEventListener("abort", () => controller.abort(), { once: true });

  const headers: Record<string, string> = { Accept: "application/json", ...opts.headers };
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  if (opts.body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  const method = opts.method ?? "GET";
  try {
    const res = await fetch(`${opts.base ?? API_BASE_URL}${path}${toQuery(opts.query)}`, {
      method,
      headers,
      body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
      signal: controller.signal,
      credentials: "include",
    });
    const data = parseJson(await res.text());
    if (!res.ok) {
      if (res.status === 401 && token) events.emit("auth:expired", {});
      events.emit("api:error", { status: res.status, code: problemOf(data)?.code, method, path });
      throw new ApiError(toProblem(res.status, data));
    }
    if (res.status !== 204 && data === INVALID) throw new ApiError({ status: 502, title: "Unexpected response from the server.", code: "bad_json" });
    return (data === INVALID ? undefined : data) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof DOMException && e.name === "AbortError") {
      throw new ApiError({ status: 0, title: opts.signal?.aborted ? "Request cancelled" : "The server took too long to respond.", code: "aborted" });
    }
    throw new ApiError({ status: 0, title: "Can't reach the server. Check your connection.", code: "network" });
  } finally {
    clearTimeout(timer);
  }
}

const INVALID = Symbol("invalid-json");
/** Empty body → undefined; non-JSON (e.g. an HTML error page) → INVALID. Never throws. */
function parseJson(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return INVALID;
  }
}

const problemOf = (data: unknown) => (data && typeof data === "object" && "title" in data ? (data as ApiProblem) : null);

/** Keeps only short, plain fields from an error body; 5xx details are dropped (they may hold internals). */
function toProblem(status: number, data: unknown): ApiProblem {
  const p = problemOf(data);
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);
  const errors =
    p?.errors && typeof p.errors === "object"
      ? Object.fromEntries(Object.entries(p.errors).slice(0, 20).map(([k, v]) => [k.slice(0, 40), (Array.isArray(v) ? v : [v]).map((m) => String(m).slice(0, 160))]))
      : undefined;
  // ASP.NET validation problems carry a generic title; the first field message is more useful to people.
  const firstFieldError = errors ? Object.values(errors)[0]?.[0] : undefined;
  return {
    status,
    title: (status < 500 && (p?.code === "validation_failed" && firstFieldError ? firstFieldError : text(p?.detail, 300) || text(p?.title, 200))) || (status === 404 ? "Not found." : status === 401 ? "Please sign in again." : status === 403 ? "You don't have access to this." : "Request failed."),
    detail: status < 500 ? text(p?.detail, 300) : undefined,
    code: text(p?.code, 60),
    errors: status < 500 ? errors : undefined,
  };
}

export const http = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => request<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
