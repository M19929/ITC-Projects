import type { Order, OrderStep, SellerOrder } from "@/types";
import { FREE_SHIPPING_THRESHOLD, SHIPPING_PER_PACKAGE } from "./promos";
import { PRODUCTS } from "./products";

/*
 * Orders placed by other shoppers, so seller and admin dashboards have real
 * activity to show. Shoppers never see these in "My orders". Dates are relative
 * to today, so the "last 7 days" sales chart always has data.
 */

type Line = [n: number, qty: number, size?: string];

const daysAgo = (d: number, hour: number) => {
  const x = new Date();
  x.setDate(x.getDate() - d);
  x.setHours(hour, 15, 0, 0);
  return x.toISOString();
};

function order(num: number, customer: string, d: number, hour: number, groups: { lines: Line[]; step: OrderStep }[]): Order {
  const sellerOrders: SellerOrder[] = groups.map((g, i) => {
    const first = PRODUCTS[g.lines[0][0] - 1];
    const items = g.lines.map(([n, quantity, size = ""]) => {
      const p = PRODUCTS[n - 1];
      const c = p.colors[0];
      return { productId: p.id, name: p.name, colorId: c.id, colorName: c.name, size: size || (p.sizes[0] ?? ""), quantity, unitPrice: p.price, image: c.images[0] };
    });
    const subtotal = items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
    return { id: `so_${num}_${i + 1}`, sellerId: first.seller.id, sellerName: first.seller.name, items, subtotal, shipping: subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_PER_PACKAGE, step: g.step };
  });
  const subtotal = sellerOrders.reduce((s, so) => s + so.subtotal, 0);
  const shipping = sellerOrders.reduce((s, so) => s + so.shipping, 0);
  return {
    id: `o_${num}`,
    number: `LN-${num}`,
    createdAt: daysAgo(d, hour),
    subtotal,
    shipping,
    discount: 0,
    total: subtotal + shipping,
    paymentMethod: num % 2 ? "card" : "cod",
    addressId: "a_market",
    customerName: customer,
    sellerOrders,
  };
}

export const SEED_MARKET_ORDERS: Order[] = [
  order(8601, "Mona Ahmed", 0, 11, [{ lines: [[16, 1], [49, 2]], step: 0 }, { lines: [[1, 2]], step: 0 }]),
  order(8600, "Laila Hany", 0, 9, [{ lines: [[43, 1]], step: 0 }]),
  order(8598, "Omar Said", 1, 18, [{ lines: [[28, 1]], step: 1 }, { lines: [[33, 1]], step: 1 }]),
  order(8596, "Salma Reda", 1, 10, [{ lines: [[29, 1], [30, 1]], step: 1 }]),
  order(8594, "Youssef Magdy", 2, 16, [{ lines: [[17, 1], [9, 1]], step: 2 }, { lines: [[45, 1]], step: 2 }]),
  order(8590, "Hana Mostafa", 3, 13, [{ lines: [[25, 1]], step: 2 }, { lines: [[21, 1, "8Y"]], step: 3 }]),
  order(8587, "Mona Ahmed", 4, 20, [{ lines: [[50, 2], [16, 1]], step: 3 }]),
  order(8583, "Ahmed Tarek", 5, 12, [{ lines: [[43, 1]], step: 3 }, { lines: [[40, 1]], step: 3 }]),
  order(8580, "Nour Khaled", 6, 15, [{ lines: [[28, 1], [49, 1]], step: 3 }, { lines: [[37, 1]], step: 3 }]),
  order(8577, "Rana Samir", 6, 9, [{ lines: [[13, 1, "3Y"]], step: 3 }, { lines: [[6, 1]], step: 3 }]),
];
