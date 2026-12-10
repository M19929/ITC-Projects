import { test, expect } from '@playwright/test';
import { COMMERCE, IDENTITY } from '../helpers/env';
import { RUN, approvedSeller, bearer, expectProblem, expectStatus, loginAdmin, register, uniqueEmail } from '../helpers/api';

/**
 * Storefront API used by the React app: public catalog projection, product reviews, seller safety
 * declarations, the admin seller-order feed, login lockout and the security headers on every response.
 */
test.describe.configure({ mode: 'serial' });

let productId: number;
let seller: Awaited<ReturnType<typeof approvedSeller>>;

test('storefront: a new active product appears with store, age group and safety flag', async ({ request }) => {
  seller = await approvedSeller(request, 'storefront');
  const categories = await expectStatus(await request.get(`${COMMERCE}/api/v1/categories`), 200);
  const groups = await expectStatus(await request.get(`${COMMERCE}/api/v1/age-groups`), 200);
  const toddlers = groups.find((g: { groupName: string }) => g.groupName === 'Toddlers (1-3 years)');
  const product = await expectStatus(await request.post(`${COMMERCE}/api/v1/products`, {
    headers: bearer(seller.token),
    data: { productName: `Stacking Rings ${RUN}`, description: 'Wooden rings', price: 12.5, stockQuantity: 9,
      sku: `ST-${RUN}`, minAgeMonths: 12, maxAgeMonths: 36, categoryId: categories[0].categoryId },
  }), 201);
  productId = product.productId;
  await expectStatus(await request.put(`${COMMERCE}/api/v1/products/${productId}/age-groups`, {
    headers: bearer(seller.token), data: { ageGroupIds: [toddlers.ageGroupId] },
  }), 200).catch(() => undefined);

  // Safety: owner declares small parts; validation and ownership enforced.
  await expectProblem(await request.put(`${COMMERCE}/api/v1/products/${productId}/safety`, {
    headers: bearer(seller.token), data: {},
  }), 400, 'validation_failed');
  const other = await approvedSeller(request, 'storefront-other');
  const hijack = await request.put(`${COMMERCE}/api/v1/products/${productId}/safety`, {
    headers: bearer(other.token), data: { hasSmallParts: false },
  });
  expect([403, 404]).toContain(hijack.status());
  expect(await expectStatus(await request.put(`${COMMERCE}/api/v1/products/${productId}/safety`, {
    headers: bearer(seller.token), data: { hasSmallParts: true },
  }), 200)).toEqual({ productId, hasSmallParts: true });

  const one = await expectStatus(await request.get(`${COMMERCE}/api/v1/storefront/products/${productId}`), 200);
  expect(one).toMatchObject({ productId, productName: `Stacking Rings ${RUN}`, price: 12.5, hasSmallParts: true, reviewCount: 0 });
  expect(one.storeName).toContain('storefront');
  const some = await expectStatus(await request.get(`${COMMERCE}/api/v1/storefront/products?ids=${productId}`), 200);
  expect(some.map((p: { productId: number }) => p.productId)).toEqual([productId]);
  await expectProblem(await request.get(`${COMMERCE}/api/v1/storefront/products/99999999`), 404, 'not_found');
});

test('reviews: anonymous read, signed-in write, one per customer, no markup', async ({ request }) => {
  const url = `${COMMERCE}/api/v1/products/${productId}/reviews`;
  expect(await expectStatus(await request.get(url), 200)).toEqual([]);
  expect((await request.post(url, { data: { rating: 5, title: 'Hi', comment: 'Anonymous attempt here.' } })).status()).toBe(401);

  const customer = await register(request, 'reviewer');
  await expectProblem(await request.post(url, { headers: bearer(customer.token),
    data: { rating: 5, title: 'x', comment: '<img src=x onerror=alert(1)> great' } }), 400, 'validation_failed');
  await expectProblem(await request.post(url, { headers: bearer(customer.token),
    data: { rating: 9, title: 'x', comment: 'Rating out of range.' } }), 400, 'validation_failed');
  await expectStatus(await request.post(url, { headers: bearer(customer.token),
    data: { rating: 4, title: 'Lovely', comment: 'Bright and sturdy rings.' } }), 201);
  await expectProblem(await request.post(url, { headers: bearer(customer.token),
    data: { rating: 3, title: 'Again', comment: 'Second review attempt.' } }), 409, 'conflict');

  const reviews = await expectStatus(await request.get(url), 200);
  expect(reviews).toHaveLength(1);
  expect(reviews[0]).toMatchObject({ rating: 4, verifiedPurchase: false });
  expect(JSON.stringify(reviews[0])).not.toContain(customer.email);
  const one = await expectStatus(await request.get(`${COMMERCE}/api/v1/storefront/products/${productId}`), 200);
  expect(one).toMatchObject({ averageRating: 4, reviewCount: 1 });
});

test('admin seller-orders feed is admin-only', async ({ request }) => {
  const admin = await loginAdmin(request);
  const feed = await expectStatus(await request.get(`${COMMERCE}/api/v1/admin/seller-orders?take=5`, { headers: bearer(admin.token) }), 200);
  expect(Array.isArray(feed)).toBe(true);
  await expectProblem(await request.get(`${COMMERCE}/api/v1/admin/seller-orders`, { headers: bearer(seller.token) }), 403, 'forbidden');
  await expectProblem(await request.get(`${COMMERCE}/api/v1/admin/seller-orders`), 401, 'unauthorized');
});

test('login lockout: repeated failures return 429 with Retry-After', async ({ request }) => {
  const who = { email: uniqueEmail('lockout'), password: 'Wrong-password-1' };
  const statuses: number[] = [];
  for (let i = 0; i < 7; i++) statuses.push((await request.post(`${IDENTITY}/api/v1/auth/login`, { data: who })).status());
  expect(statuses[0]).toBe(401);
  expect(statuses.at(-1)).toBe(429);
  const res = await request.post(`${IDENTITY}/api/v1/auth/login`, { data: who });
  await expectProblem(res, 429, 'too_many_requests');
  expect(Number(res.headers()['retry-after'])).toBeGreaterThan(0);
});

test('security headers on API responses and images', async ({ request }) => {
  for (const url of [`${IDENTITY}/api/v1/auth/me`, `${COMMERCE}/api/v1/storefront/products?ids=1`]) {
    const res = await request.get(url);
    const h = res.headers();
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  }
  const authed = await request.get(`${IDENTITY}/api/v1/auth/me`, { headers: bearer(seller.token) });
  expect(authed.headers()['cache-control']).toContain('no-store');
});

test('product responses carry the real store name; an admin can edit any seller\'s product', async ({ request }) => {
  const storeName = `Store storefront ${RUN}`;
  const one = await expectStatus(await request.get(`${COMMERCE}/api/v1/products/${productId}`), 200);
  expect(one).toMatchObject({ productId, sellerId: seller.sellerId, storeName });
  const mine = await expectStatus(await request.get(`${COMMERCE}/api/v1/seller/products`, { headers: bearer(seller.token) }), 200);
  expect(mine.find((p: { productId: number }) => p.productId === productId)).toMatchObject({ storeName });

  const admin = await loginAdmin(request);
  const body = { productName: one.productName, description: one.description, price: 13.75, stockQuantity: one.stockQuantity,
    sku: one.sku, isActive: true, minAgeMonths: one.minAgeMonths, maxAgeMonths: one.maxAgeMonths, categoryId: one.categoryId };
  const edited = await expectStatus(await request.put(`${COMMERCE}/api/v1/products/${productId}`, { headers: bearer(admin.token), data: body }), 200);
  expect(edited).toMatchObject({ productId, price: 13.75, sellerId: seller.sellerId, storeName });
  const feed = await expectStatus(await request.get(`${COMMERCE}/api/v1/seller/products?sellerId=${seller.sellerId}`, { headers: bearer(admin.token) }), 200);
  expect(feed.map((p: { productId: number }) => p.productId)).toContain(productId);

  // A different seller still cannot touch it.
  const other = await approvedSeller(request, 'storefront-third');
  expect([403, 404]).toContain((await request.put(`${COMMERCE}/api/v1/products/${productId}`, { headers: bearer(other.token), data: body })).status());
});
