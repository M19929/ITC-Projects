import type { Order, SellerOrder } from "@/types";
import { FREE_SHIPPING_THRESHOLD, SHIPPING_PER_PACKAGE } from "./promos";
import { PRODUCTS } from "./products";

const item = (n: number, colorIndex: number, size: string, quantity: number) => {
  const p = PRODUCTS[n - 1];
  const c = p.colors[colorIndex];
  return { productId: p.id, name: p.name, colorId: c.id, colorName: c.name, size, quantity, unitPrice: p.price, image: c.images[0] };
};

/** A seller package whose subtotal and shipping come from the current catalog prices (EGP). */
const pkg = (so: Omit<SellerOrder, "subtotal" | "shipping">): SellerOrder => {
  const subtotal = so.items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
  return { ...so, subtotal, shipping: subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_PER_PACKAGE };
};

const order = (o: Omit<Order, "subtotal" | "shipping" | "total" | "discount">): Order => {
  const subtotal = o.sellerOrders.reduce((s, so) => s + so.subtotal, 0);
  const shipping = o.sellerOrders.reduce((s, so) => s + so.shipping, 0);
  return { ...o, subtotal, shipping, discount: 0, total: subtotal + shipping };
};

export const SEED_ORDERS: Order[] = [
  order({
    id: "o_8492",
    number: "LN-8492",
    createdAt: "2026-11-24T10:20:00.000Z",
    paymentMethod: "card",
    addressId: "a_home",
    sellerOrders: [
      pkg({ id: "so_8492_1", sellerId: "s_tinythreads", sellerName: "TinyThreads Boutique", items: [item(1, 0, "3–6m", 1), item(10, 0, "0–6m", 1)], step: 2, trackingCode: "EG-TT-55120" }),
      pkg({ id: "so_8492_2", sellerId: "s_nestnook", sellerName: "Nest & Nook", items: [item(6, 0, "", 1)], step: 1 }),
    ],
  }),
  order({
    id: "o_8310",
    number: "LN-8310",
    createdAt: "2026-11-02T15:05:00.000Z",
    paymentMethod: "cod",
    addressId: "a_family",
    sellerOrders: [
      pkg({ id: "so_8310_1", sellerId: "s_purecare", sellerName: "PureCare Baby", items: [item(3, 0, "", 1), item(4, 0, "", 1)], step: 3, trackingCode: "EG-PC-11873" }),
    ],
  }),
];
