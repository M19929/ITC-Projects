export type UserRole = "customer" | "seller" | "admin";

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  /** The user's store, once they have applied to sell (role becomes "seller" when it is approved). */
  store?: { id: string; name: string; specialty?: string; status?: SellerApprovalStatus };
}

export type SellerApprovalStatus = "pending" | "approved" | "rejected";

export interface AuthSession {
  user: User;
  accessToken: string;
  expiresAt: string;
}

export interface LoginInput {
  email: string;
  password: string;
  remember?: boolean;
}

export interface RegisterInput {
  name: string;
  email: string;
  phone?: string;
  password: string;
  role: Exclude<UserRole, "admin">;
  storeName?: string;
  specialty?: string;
}
