import { test, expect, APIRequestContext } from '@playwright/test';
import { COMMERCE, IDENTITY } from '../helpers/env';
import { RUN, Session, approvedSeller, bearer, expectProblem, expectStatus, loginAdmin, register } from '../helpers/api';

/**
 * Regression tests for races and state rules that used to fail:
 * parallel checkouts (deadlocks → 500), parallel wrong passwords (more guesses than the limit), endless token
 * refresh (also after a password change), product edits resetting stock, free-form shipment/payment status
 * changes (and no restock on cancel), duplicate reviews from parallel posts, and order totals that overflow.
 */
test.describe.configure({ mode: 'serial' });

let admin: Session;
let seller: Session & { sellerId: number };
let categoryId: number;

async function createProduct(request: APIRequestContext, tag: string, stockQuantity: number, price = 10) {
  return expectStatus(await request.post(`${COMMERCE}/api/v1/products`, {
    headers: bearer(seller.token),
    data: { productName: `Race ${tag} ${RUN}`, description: 'concurrency test', price, stockQuantity, sku: `RC-${tag}-${RUN}`, minAgeMonths: 0, maxAgeMonths: 36, categoryId },
  }), 201);
}

const stockOf = async (request: APIRequestContext, productId: number) =>
  (await expectStatus(await request.get(`${COMMERCE}/api/v1/products/${productId}`), 200)).stockQuantity as number;

/** A customer with an address and the given cart lines (added in that order). */
async function shopper(request: APIRequestContext, tag: string, lines: Array<[number, number]>) {
  const customer = await register(request, tag);
  const address = await expectStatus(await request.post(`${IDENTITY}/api/v1/addresses`, {
    headers: bearer(customer.token), data: { city: 'Cairo', street: 'Tahrir St', buildingNumber: '1' },
  }), 201);
  for (const [productId, quantity] of lines) {
    await expectStatus(await request.post(`${COMMERCE}/api/v1/cart/items`, { headers: bearer(customer.token), data: { productId, quantity } }), 200);
  }
  return { ...customer, addressId: address.addressId as number };
}

const checkout = (request: APIRequestContext, who: { token: string; addressId: number }) =>
  request.post(`${COMMERCE}/api/v1/orders`, { headers: bearer(who.token), data: { addressId: who.addressId, paymentMethod: 'CashOnDelivery' } });

test.beforeAll(async ({ request }) => {
  admin = await loginAdmin(request);
  seller = await approvedSeller(request, 'race');
  categoryId = (await expectStatus(await request.post(`${COMMERCE}/api/v1/categories`, {
    headers: bearer(admin.token), data: { categoryName: `Race ${RUN}` },
  }), 201)).categoryId;
});

test('parallel checkouts over the same products never fail with 500 and never oversell', async ({ request }) => {
  const a = await createProduct(request, 'a', 100);
  const b = await createProduct(request, 'b', 100);
  // Carts list the products in opposite orders: the old code locked rows in cart order and deadlocked.
  const buyers = await Promise.all(Array.from({ length: 8 }, (_, i) =>
    shopper(request, `race${i}`, i % 2 ? [[a.productId, 1], [b.productId, 1]] : [[b.productId, 1], [a.productId, 1]])));

  const results = await Promise.all(buyers.map((who) => checkout(request, who)));
  const statuses = results.map((r) => r.status());
  expect(statuses.filter((s) => ![201, 409].includes(s)), `statuses: ${statuses}`).toEqual([]);
  for (const r of results.filter((x) => x.status() === 409)) await expectProblem(r, 409, 'conflict');

  const placed = statuses.filter((s) => s === 201).length;
  expect(placed).toBeGreaterThan(0);
  expect(await stockOf(request, a.productId)).toBe(100 - placed);
  expect(await stockOf(request, b.productId)).toBe(100 - placed);
});

test('the last items go to exactly as many buyers as there is stock', async ({ request }) => {
  const scarce = await createProduct(request, 'scarce', 3);
  const buyers = await Promise.all(Array.from({ length: 6 }, (_, i) => shopper(request, `scarce${i}`, [[scarce.productId, 1]])));

  const statuses = (await Promise.all(buyers.map((who) => checkout(request, who)))).map((r) => r.status());
  expect(statuses.filter((s) => ![201, 400, 409].includes(s)), `statuses: ${statuses}`).toEqual([]);
  const placed = statuses.filter((s) => s === 201).length;
  expect(placed).toBeLessThanOrEqual(3);
  expect(await stockOf(request, scarce.productId)).toBe(3 - placed);
});

test('an order total above the database limit is a clear 400, not a 500', async ({ request }) => {
  const pricey = await createProduct(request, 'pricey', 5, 99_999_999.99);
  const buyer = await shopper(request, 'pricey', [[pricey.productId, 2]]);
  const problem = await expectProblem(await checkout(request, buyer), 400, 'bad_request');
  expect(problem.detail).toContain('maximum');
  expect(await stockOf(request, pricey.productId)).toBe(5);
});

test('parallel wrong passwords cannot get more guesses than the limit', async ({ request }) => {
  const victim = await register(request, 'lockrace');
  const attempts = await Promise.all(Array.from({ length: 25 }, () =>
    request.post(`${IDENTITY}/api/v1/auth/login`, { data: { email: victim.email, password: 'Wrong-password-1' } })));
  const statuses = attempts.map((r) => r.status());
  expect(statuses.filter((s) => ![401, 429].includes(s)), `statuses: ${statuses}`).toEqual([]);
  expect(statuses.filter((s) => s === 401).length).toBeLessThanOrEqual(5); // LITTLENEST_LOGIN_MAX_FAILURES default

  // Locked now: even the right password is refused.
  const res = await request.post(`${IDENTITY}/api/v1/auth/login`, { data: { email: victim.email, password: victim.password } });
  await expectProblem(res, 429, 'too_many_requests');
  expect(Number(res.headers()['retry-after'])).toBeGreaterThan(60);
});

test('refresh: works for a live session, but not after a password change', async ({ request }) => {
  const user = await register(request, 'refresh');
  const renewed = await expectStatus(await request.post(`${IDENTITY}/api/v1/auth/refresh`, { headers: bearer(user.token) }), 200);
  // The renewed token keeps the original sign-in time, so it never ends later than the session cap allows.
  expect(new Date(renewed.expiresAt).getTime()).toBeLessThanOrEqual(Date.now() + 24 * 3600_000 + 60_000);

  await expectStatus(await request.post(`${IDENTITY}/api/v1/profile/change-password`, {
    headers: bearer(user.token), data: { currentPassword: user.password, newPassword: 'N3w!Passw0rd-x' },
  }), 204);
  const refused = await expectProblem(await request.post(`${IDENTITY}/api/v1/auth/refresh`, { headers: bearer(renewed.accessToken) }), 401, 'session_expired');
  expect(refused.detail).toContain('password');

  // Signing in again with the new password starts a fresh, renewable session.
  const again = await expectStatus(await request.post(`${IDENTITY}/api/v1/auth/login`, { data: { email: user.email, password: 'N3w!Passw0rd-x' } }), 200);
  await expectStatus(await request.post(`${IDENTITY}/api/v1/auth/refresh`, { headers: bearer(again.accessToken) }), 200);
});

test('editing product details keeps the stock; stale stock edits are refused', async ({ request }) => {
  const product = await createProduct(request, 'edit', 5);
  const url = `${COMMERCE}/api/v1/products/${product.productId}`;
  const details = { productName: `Renamed ${RUN}`, description: 'new text', price: 11, sku: product.sku, minAgeMonths: 0, maxAgeMonths: 36, categoryId, isActive: true };

  const renamed = await expectStatus(await request.put(url, { headers: bearer(seller.token), data: details }), 200);
  expect(renamed).toMatchObject({ productName: `Renamed ${RUN}`, stockQuantity: 5 });

  // Someone bought 2 meanwhile: a form opened at stock 5 must not write its value over the new stock.
  await expectStatus(await request.post(`${COMMERCE}/api/v1/inventory/${product.productId}/adjust`, { headers: bearer(seller.token), data: { quantityChange: -2 } }), 200);
  await expectProblem(await request.put(url, { headers: bearer(seller.token), data: { ...details, stockQuantity: 10, expectedStockQuantity: 5 } }), 409, 'conflict');
  expect(await stockOf(request, product.productId)).toBe(3);

  const updated = await expectStatus(await request.put(url, { headers: bearer(seller.token), data: { ...details, stockQuantity: 10, expectedStockQuantity: 3 } }), 200);
  expect(updated.stockQuantity).toBe(10);
});

test('shipments only move forward; cancelling a pending shipment restocks once', async ({ request }) => {
  const product = await createProduct(request, 'ship', 10);
  const buyer = await shopper(request, 'ship', [[product.productId, 4]]);
  const order = await expectStatus(await checkout(request, buyer), 201);
  expect(await stockOf(request, product.productId)).toBe(6);
  const shipmentId = order.sellerOrders[0].shipments[0].shipmentId;
  const patch = (shippingStatus: string) => request.patch(`${COMMERCE}/api/v1/shipments/${shipmentId}/status`, { headers: bearer(seller.token), data: { shippingStatus } });

  const cancelled = await expectStatus(await patch('Cancelled'), 200);
  expect(cancelled.shippingStatus).toBe('Cancelled');
  expect(await stockOf(request, product.productId)).toBe(10);
  await expectStatus(await patch('Cancelled'), 200); // repeating is a no-op, no second restock
  expect(await stockOf(request, product.productId)).toBe(10);
  await expectProblem(await patch('Shipped'), 409, 'conflict');
  const details = await expectStatus(await request.get(`${COMMERCE}/api/v1/orders/${order.orderId}`, { headers: bearer(buyer.token) }), 200);
  expect(details.orderStatus).toBe('Cancelled');

  const second = await shopper(request, 'ship2', [[product.productId, 1]]);
  const order2 = await expectStatus(await checkout(request, second), 201);
  const id2 = order2.sellerOrders[0].shipments[0].shipmentId;
  const patch2 = (shippingStatus: string) => request.patch(`${COMMERCE}/api/v1/shipments/${id2}/status`, { headers: bearer(seller.token), data: { shippingStatus } });
  await expectStatus(await patch2('Shipped'), 200);
  await expectProblem(await patch2('Pending'), 409, 'conflict');
  await expectProblem(await patch2('Cancelled'), 409, 'conflict'); // already on its way: no silent restock
  await expectStatus(await patch2('Delivered'), 200);
  await expectProblem(await patch2('InTransit'), 409, 'conflict');
  expect(await stockOf(request, product.productId)).toBe(9);

  // Payments: Paid → Refunded is allowed; going back is not.
  const paymentId = order2.payments[0].paymentId;
  const pay = (paymentStatus: string) => request.patch(`${COMMERCE}/api/v1/payments/${paymentId}/status`, { headers: bearer(admin.token), data: { paymentStatus } });
  await expectStatus(await pay('Paid'), 200);
  await expectProblem(await pay('Pending'), 409, 'conflict');
  await expectStatus(await pay('Refunded'), 200);
  await expectProblem(await pay('Paid'), 409, 'conflict');
  await expectProblem(await pay('Settled'), 400, 'validation_failed');
});

test('parallel duplicate reviews store exactly one', async ({ request }) => {
  const product = await createProduct(request, 'review', 5);
  const reviewer = await register(request, 'dupreview');
  const url = `${COMMERCE}/api/v1/products/${product.productId}/reviews`;
  const posts = await Promise.all(Array.from({ length: 6 }, (_, i) =>
    request.post(url, { headers: bearer(reviewer.token), data: { rating: 5, title: `Try ${i}`, comment: 'Lovely, sturdy and safe.' } })));
  const statuses = posts.map((r) => r.status()).sort();
  expect(statuses).toEqual([201, 409, 409, 409, 409, 409]);
  expect(await expectStatus(await request.get(url), 200)).toHaveLength(1);
});
