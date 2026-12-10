/**
 * Response shapes of the LittleNest backends (camelCase JSON), as documented in docs/API.md.
 * Identity: http://localhost:5101/api/v1   Commerce: http://localhost:5102/api/v1
 */

export type ApiRole = "Customer" | "Seller" | "Admin";
export type ApiApproval = "Pending" | "Approved" | "Rejected";

export interface ApiUser {
  userId: number;
  fullName: string;
  email: string;
  phone: string | null;
  role: ApiRole;
  createdAt: string | null;
  seller: { sellerId: number; storeName: string; approvalStatus: ApiApproval } | null;
}

export interface ApiAuthResponse {
  accessToken: string;
  tokenType: "Bearer";
  expiresAt: string;
  expiresIn: number;
  user: ApiUser;
}

export interface ApiAddress {
  addressId: number;
  city: string;
  street: string;
  buildingNumber: string;
  apartmentNumber: string | null;
  postalCode: string | null;
  isUsedByOrder: boolean;
}

export interface ApiChild {
  childId: number;
  childName: string;
  dateOfBirth: string;
  ageMonths: number;
  gender: "Male" | "Female" | null;
  interests: string | null;
}

export interface ApiSeller {
  sellerId: number;
  storeName: string;
  storeDescription: string | null;
  approvalStatus: ApiApproval;
  role: ApiRole;
  createdAt: string | null;
}

export interface ApiSellerApplication extends ApiSeller {
  userId: number;
  fullName: string;
  email: string;
}

export interface ApiWishlist {
  wishlistId: number;
  totalItems: number;
  items: { productId: number }[];
}

/** GET /api/v1/storefront/products (read model added for the storefront). */
export interface ApiStorefrontProduct {
  productId: number;
  productName: string;
  description: string | null;
  price: number;
  stockQuantity: number;
  sku: string | null;
  isAvailable: boolean;
  minAgeMonths: number | null;
  maxAgeMonths: number | null;
  categoryId: number;
  categoryName: string | null;
  sellerId: number;
  storeName: string;
  primaryImageUrl: string | null;
  imageUrls: string[];
  materials: { materialName: string; percentage: number }[];
  ageGroups: { ageGroupId: number; groupName: string; minAgeMonths: number; maxAgeMonths: number }[];
  hasSmallParts: boolean;
  averageRating: number;
  reviewCount: number;
  createdAt: string | null;
}

/** GET /api/v1/products, /seller/products (the original contract). */
export interface ApiProduct {
  productId: number;
  productName: string;
  description: string | null;
  price: number;
  stockQuantity: number;
  sku: string | null;
  isActive: boolean;
  isAvailable: boolean;
  minAgeMonths: number | null;
  maxAgeMonths: number | null;
  categoryId: number;
  categoryName: string | null;
  sellerId: number;
  /** Seller's store name (null only for a product whose seller row is missing). */
  storeName: string | null;
  primaryImageUrl: string | null;
  imageUrls: string[];
}

export interface ApiCategory {
  categoryId: number;
  categoryName: string;
  description: string | null;
  parentCategoryId: number | null;
}

export interface ApiMaterial {
  materialId: number;
  materialName: string;
}

export interface ApiAgeGroup {
  ageGroupId: number;
  groupName: string;
  minAgeMonths: number;
  maxAgeMonths: number;
}

export interface ApiReview {
  reviewId: number;
  productId: number;
  author: string;
  rating: number;
  title: string | null;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string | null;
}

export interface ApiShipment {
  shipmentId: number;
  sellerOrderId: number;
  trackingNumber: string | null;
  shippingStatus: string;
}

export interface ApiOrderItem {
  productId: number;
  productName: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface ApiOrderDetails {
  orderId: number;
  addressId: number;
  orderDate: string | null;
  totalAmount: number;
  orderStatus: string;
  sellerOrders: {
    sellerOrderId: number;
    sellerId: number;
    storeName: string;
    subtotal: number;
    status: string;
    items: ApiOrderItem[];
    shipments: ApiShipment[];
  }[];
  payments: { paymentMethod: string; paymentStatus: string }[];
}

export interface ApiOrderSummary {
  orderId: number;
  orderDate: string | null;
  totalAmount: number;
  orderStatus: string;
}

export interface ApiSellerOrder {
  sellerOrderId: number;
  orderId: number;
  orderDate: string | null;
  subtotal: number;
  status: string;
  items: ApiOrderItem[];
  shipments: ApiShipment[];
}

export interface ApiAdminSellerOrder extends ApiSellerOrder {
  sellerId: number;
  storeName: string;
  customer: string;
}

export interface ApiInventory {
  productId: number;
  stockQuantity: number;
  isLowStock: boolean;
}

// ───────────── AI service (VITE_AI_API) ─────────────

export interface ApiAiProductCard {
  productId: number;
  name: string;
  price: number;
  priceText: string;
  currency: "EGP";
  storeName: string;
  categoryId: string;
  minAgeMonths: number;
  maxAgeMonths: number;
  hasSmallParts: boolean;
  rating: number;
  reviewCount: number;
}
export interface ApiAiChat {
  conversationId: number | null;
  reply: string;
  items: (ApiAiProductCard & { score: number; reasons: string[] })[];
  understood: { ageMonths: number | null; budget: number | null; categories: string[]; childName: string | null };
  suggestions: string[];
  currency: "EGP";
}
export interface ApiAiCompare {
  comparisonId: number | null;
  insights: { icon: "price" | "rating" | "fabric" | "safety" | "child" | "age"; text: string }[];
  products: (ApiAiProductCard & { materials: { name: string; percent: number }[] })[];
}
export interface ApiAiSuitability {
  suitabilityId: number | null;
  productId: number;
  childId: number;
  childName: string;
  ageMonths: number;
  status: "Suitable" | "PartiallySuitable" | "NotSuitable";
  explanation: string;
  reasons: string[];
}
export interface ApiAiSafety {
  productId: number;
  hasSmallParts: boolean;
  summary: string;
  notice: string;
  assessments: { assessedAt: string; status: string; result: string | null; source: string | null; warnings: { text: string; severity: string }[] }[];
}
export interface ApiAiFabric {
  productId: number;
  materials: { name: string; percent: number }[];
  cottonPercent: number;
  naturalPercent: number;
  summary: string;
}
