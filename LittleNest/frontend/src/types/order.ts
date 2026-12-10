export type OrderStep = 0 | 1 | 2 | 3;
/** Shipment progress, matching the backend shippingStatus Pending → Shipped → InTransit → Delivered. */
export const ORDER_STEPS = ["Order placed", "Shipped", "In transit", "Delivered"] as const;

export type PaymentMethod = "cod" | "card";

export interface OrderItem {
  productId: string;
  name: string;
  colorId: string;
  colorName: string;
  size: string;
  quantity: number;
  unitPrice: number;
  image: string;
}

/** Each seller fulfils its part of an order separately. */
export interface SellerOrder {
  id: string;
  sellerId: string;
  sellerName: string;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  step: OrderStep;
  trackingCode?: string;
  /** True when the seller cancelled this part of the order. */
  cancelled?: boolean;
}

export interface Order {
  id: string;
  number: string;
  createdAt: string;
  subtotal: number;
  shipping: number;
  discount: number;
  total: number;
  promoCode?: string;
  paymentMethod: PaymentMethod;
  addressId: string;
  /** Shown to sellers and admins; the shopper's own orders don't need it. */
  customerName?: string;
  sellerOrders: SellerOrder[];
}

export interface CreateOrderInput {
  addressId: string;
  paymentMethod: PaymentMethod;
  promoCode?: string;
  items: { productId: string; colorId: string; size: string; quantity: number }[];
  /** Card is tokenised by the payment provider in production; only the last 4 digits travel here. */
  cardLast4?: string;
}

/** Delivery address. Stored fields match the Identity API; label/recipient/line1/phone are for display. */
export interface Address {
  id: string;
  street: string;
  buildingNumber: string;
  apartmentNumber?: string;
  city: string;
  postalCode?: string;
  /** Display: "Home", "Address 2"… */
  label: string;
  /** Display: the account holder's name. */
  recipient: string;
  /** Display: "14 26th of July St, Apt 5". */
  line1: string;
  /** Display: the account holder's phone. */
  phone: string;
  isDefault?: boolean;
  /** Used by a placed order (can't be deleted). */
  isUsedByOrder?: boolean;
}

export interface NewAddressInput {
  street: string;
  buildingNumber: string;
  apartmentNumber?: string;
  city: string;
  postalCode?: string;
}
