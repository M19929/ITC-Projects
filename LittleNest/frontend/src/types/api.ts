export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Error body the backend is expected to return (RFC 7807-style). */
export interface ApiProblem {
  status: number;
  title: string;
  detail?: string;
  code?: string;
  errors?: Record<string, string[]>;
}

export type AsyncStatus = "idle" | "loading" | "success" | "error";
