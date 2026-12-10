import { test, expect } from '@playwright/test';
import { execFileSync } from 'child_process';
import { COMMERCE, IDENTITY, SA_PASSWORD } from '../helpers/env';
import {
  PNG_1x1, RUN, Session, approvedSeller, bearer, expectIsoUtc, expectProblem, expectStatus, loginAdmin, register,
} from '../helpers/api';

/**
 * End-to-end marketplace flow across both services:
 * seller onboarding (Identity) → catalog (Commerce, live seller check against Identity) → wishlist (Identity,
 * validated against Commerce) → move to cart (Identity → Commerce internal API with forwarded JWT) → checkout
 * (Commerce, address verified with Identity) → fulfilment and payments.
 */
test.describe.configure({ mode: 'serial' });

const sqlAvailable = () => {
  try {
    return execFileSync('docker', ['ps', '--format', '{{.Names}}']).toString().split('\n').includes('littlenest-sql') && !!SA_PASSWORD;
  } catch { return false; }
};
const sql = (statement: string) => execFileSync('docker', ['exec', 'littlenest-sql', '/opt/mssql-tools18/bin/sqlcmd',
  '-C', '-b', '-S', 'localhost', '-U', 'sa', '-P', SA_PASSWORD, '-d', 'LittleNestDB', '-Q', statement]);

let admin: Session;
let seller: Session & { sellerId: number };
let otherSeller: Session & { sellerId: number };
let customer: Session;
let categoryId: number;
let productId: number;
let imageUrl: string;
let addressId: number;
let orderId: number;

test('onboarding: customer applies as seller, is 403 until approved, then gets a Seller token after refresh', async ({ request }) => {
  admin = await loginAdmin(request);
  const pending = await register(request, 'pendingseller');
  const app = await expectStatus(await request.post(`${IDENTITY}/api/v1/seller/application`, {
    headers: bearer(pending.token), data: { storeName: `Pending ${RUN}` },
  }), 201);
  expect(app).toMatchObject({ approvalStatus: 'Pending', role: 'Customer' });

  const status = await expectStatus(await request.get(`${IDENTITY}/api/v1/seller`, { headers: bearer(pending.token) }), 200);
  expect(status.approvalStatus).toBe('Pending');
  // Not a seller yet: role check rejects before Commerce even asks Identity.
  await expectProblem(await request.post(`${COMMERCE}/api/v1/products`, {
    headers: bearer(pending.token), data: { productName: 'x', price: 1, stockQuantity: 1, sku: `P-${RUN}`, categoryId: 1 },
  }), 403, 'forbidden');

  seller = await approvedSeller(request, 'seller');
  otherSeller = await approvedSeller(request, 'otherseller');
  const me = await expectStatus(await request.get(`${IDENTITY}/api/v1/auth/me`, { headers: bearer(seller.token) }), 200);
  expect(me).toMatchObject({ role: 'Seller', seller: { sellerId: seller.sellerId, approvalStatus: 'Approved' } });

  // Approving twice is a conflict.
  await expectProblem(await request.post(`${IDENTITY}/api/v1/admin/sellers/${seller.sellerId}/approve`, { headers: bearer(admin.token) }), 409, 'conflict');
  await expectProblem(await request.post(`${IDENTITY}/api/v1/admin/sellers/999999/approve`, { headers: bearer(admin.token) }), 404, 'not_found');
});

test('catalog: admin creates a category; reference data is public', async ({ request }) => {
  const created = await request.post(`${COMMERCE}/api/v1/categories`, {
    headers: bearer(admin.token), data: { categoryName: `Bodysuits ${RUN}`, description: 'Baby bodysuits' },
  });
  const category = await expectStatus(created, 201);
  expect(created.headers()['location']).toContain(`/api/v1/categories/${category.categoryId}`);
  categoryId = category.categoryId;

  await expectProblem(await request.post(`${COMMERCE}/api/v1/categories`, {
    headers: bearer(admin.token), data: { categoryName: `Bodysuits ${RUN}` },
  }), 409, 'conflict');

  const methods = await expectStatus(await request.get(`${COMMERCE}/api/v1/payment-methods`), 200);
  expect(methods).toEqual(['CashOnDelivery', 'CreditCard', 'DebitCard', 'Wallet']);
  const materials = await expectStatus(await request.get(`${COMMERCE}/api/v1/materials`), 200);
  expect(materials.length).toBeGreaterThanOrEqual(6);
  const ageGroups = await expectStatus(await request.get(`${COMMERCE}/api/v1/age-groups`), 200);
  expect(ageGroups.map((g: { groupName: string }) => g.groupName)).toEqual(expect.arrayContaining(["Newborns (0-12 months)", "Toddlers (1-3 years)", "Preschool (3-5 years)", "Kids (6-9 years)"]));
});

test('catalog: approved seller creates a product; validation, SKU conflict and unknown category are rejected', async ({ request }) => {
  const data = {
    productName: 'Organic Cotton Bodysuit', description: 'Soft and breathable', price: 249.99,
    stockQuantity: 5, sku: `SKU-${RUN}`, minAgeMonths: 0, maxAgeMonths: 12, categoryId,
  };
  const res = await request.post(`${COMMERCE}/api/v1/products`, { headers: bearer(seller.token), data });
  const product = await expectStatus(res, 201);
  expect(res.headers()['location']).toContain(`/api/v1/products/${product.productId}`);
  expect(product).toMatchObject({ productName: data.productName, price: 249.99, stockQuantity: 5, sku: data.sku, isActive: true, isAvailable: true, sellerId: seller.sellerId, categoryId });
  productId = product.productId;

  await expectProblem(await request.post(`${COMMERCE}/api/v1/products`, { headers: bearer(seller.token), data }), 409, 'conflict');
  // Field rules first; the cross-field age rule (IValidatableObject) runs once all fields are valid.
  const badPrice = await expectProblem(await request.post(`${COMMERCE}/api/v1/products`, {
    headers: bearer(seller.token), data: { ...data, sku: `B-${RUN}`, price: 0 },
  }), 400, 'validation_failed');
  expect(Object.keys(badPrice.errors)).toEqual(['price']);
  const badAges = await expectProblem(await request.post(`${COMMERCE}/api/v1/products`, {
    headers: bearer(seller.token), data: { ...data, sku: `B-${RUN}`, minAgeMonths: 24, maxAgeMonths: 6 },
  }), 400, 'validation_failed');
  expect(Object.keys(badAges.errors)).toEqual(['minAgeMonths']);
  const badCategory = await expectProblem(await request.post(`${COMMERCE}/api/v1/products`, {
    headers: bearer(seller.token), data: { ...data, sku: `C-${RUN}`, categoryId: 999999 },
  }), 400, 'validation_failed');
  expect(badCategory.errors.categoryId).toBeTruthy();
  // Admin must say which seller the product belongs to.
  await expectProblem(await request.post(`${COMMERCE}/api/v1/products`, {
    headers: bearer(admin.token), data: { ...data, sku: `D-${RUN}` },
  }), 400, 'validation_failed');
});

test('catalog: another seller cannot modify the product (403); materials and age groups', async ({ request }) => {
  await expectProblem(await request.put(`${COMMERCE}/api/v1/products/${productId}`, {
    headers: bearer(otherSeller.token),
    data: { productName: 'Hijack', price: 1, stockQuantity: 1, sku: `H-${RUN}`, categoryId, isActive: true },
  }), 403, 'forbidden');

  const materials = await expectStatus(await request.get(`${COMMERCE}/api/v1/materials`), 200);
  const cotton = materials.find((m: { materialName: string }) => m.materialName === 'Organic Cotton');
  await expectProblem(await request.put(`${COMMERCE}/api/v1/products/${productId}/materials`, {
    headers: bearer(seller.token), data: { materials: [{ materialId: cotton.materialId, percentage: 80 }, { materialId: materials[0].materialId, percentage: 30 }] },
  }), 400, 'validation_failed');
  const saved = await expectStatus(await request.put(`${COMMERCE}/api/v1/products/${productId}/materials`, {
    headers: bearer(seller.token), data: { materials: [{ materialId: cotton.materialId, percentage: 95 }] },
  }), 200);
  expect(saved).toEqual([{ materialId: cotton.materialId, materialName: 'Organic Cotton', percentage: 95 }]);

  const groups = await expectStatus(await request.get(`${COMMERCE}/api/v1/age-groups`), 200);
  const ids = groups.slice(0, 2).map((g: { ageGroupId: number }) => g.ageGroupId);
  const savedGroups = await expectStatus(await request.put(`${COMMERCE}/api/v1/products/${productId}/age-groups`, {
    headers: bearer(seller.token), data: { ageGroupIds: ids },
  }), 200);
  expect(savedGroups.map((g: { ageGroupId: number }) => g.ageGroupId).sort()).toEqual([...ids].sort());
});

test('images: upload validates content, is served back as an absolute URL, and becomes primary', async ({ request }) => {
  await expectProblem(await request.post(`${COMMERCE}/api/v1/products/${productId}/images`, {
    headers: bearer(seller.token),
    multipart: { file: { name: 'evil.png', mimeType: 'image/png', buffer: Buffer.from('<?php echo 1; ?>') }, isPrimary: 'true' },
  }), 400, 'validation_failed');
  await expectProblem(await request.post(`${COMMERCE}/api/v1/products/${productId}/images`, {
    headers: bearer(seller.token),
    multipart: { file: { name: 'doc.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }, isPrimary: 'true' },
  }), 400, 'validation_failed');

  // Over the 5 MB app limit but under the transport limit → field error; over the transport limit → 413.
  const big = await expectProblem(await request.post(`${COMMERCE}/api/v1/products/${productId}/images`, {
    headers: bearer(seller.token),
    multipart: { file: { name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(5_300_000) }, isPrimary: 'false' },
  }), 400, 'validation_failed');
  expect(big.errors.file[0]).toMatch(/at most 5 MB/);
  const huge = await expectProblem(await request.post(`${COMMERCE}/api/v1/products/${productId}/images`, {
    headers: bearer(seller.token),
    multipart: { file: { name: 'huge.png', mimeType: 'image/png', buffer: Buffer.alloc(6_000_000) }, isPrimary: 'false' },
  }), 413, 'payload_too_large');
  expect(huge.detail).toMatch(/too large/i);
  expect(huge.errors).toBeUndefined();

  const res = await request.post(`${COMMERCE}/api/v1/products/${productId}/images`, {
    headers: bearer(seller.token),
    multipart: { file: { name: 'bodysuit.png', mimeType: 'image/png', buffer: PNG_1x1 }, isPrimary: 'true' },
  });
  const image = await expectStatus(res, 201);
  expect(image.isPrimary).toBe(true);
  expect(image.imageUrl).toMatch(new RegExp(`^${COMMERCE}/images/products/[a-f0-9]{32}\\.png$`));
  imageUrl = image.imageUrl;

  const file = await request.get(imageUrl);
  expect(file.status()).toBe(200);
  expect(file.headers()['content-type']).toBe('image/png');
  expect(Buffer.compare(await file.body(), PNG_1x1)).toBe(0);

  const product = await expectStatus(await request.get(`${COMMERCE}/api/v1/products/${productId}`), 200);
  expect(product.primaryImageUrl).toBe(imageUrl);
});

test('search: public product search filters by keyword, category, age and price', async ({ request }) => {
  const hits = await expectStatus(await request.get(`${COMMERCE}/api/v1/products?keyword=Organic&categoryId=${categoryId}&ageMonths=6&maxPrice=300&inStockOnly=true`), 200);
  expect(hits.map((p: { productId: number }) => p.productId)).toContain(productId);
  const none = await expectStatus(await request.get(`${COMMERCE}/api/v1/products?categoryId=${categoryId}&minPrice=500`), 200);
  expect(none).toEqual([]);
  await expectProblem(await request.get(`${COMMERCE}/api/v1/products?ageMonths=-1`), 400, 'validation_failed');
  await expectProblem(await request.get(`${COMMERCE}/api/v1/products/999999`), 404, 'not_found');
});

test('account: customer manages profile, address and child profile in Identity', async ({ request }) => {
  customer = await register(request, 'customer');
  const address = await request.post(`${IDENTITY}/api/v1/addresses`, {
    headers: bearer(customer.token), data: { city: 'Alexandria', street: 'Corniche Rd', buildingNumber: '7A', apartmentNumber: '3', postalCode: '21500' },
  });
  addressId = (await expectStatus(address, 201)).addressId;
  expect(address.headers()['location']).toContain(`/api/v1/addresses/${addressId}`);

  const child = await expectStatus(await request.post(`${IDENTITY}/api/v1/children`, {
    headers: bearer(customer.token), data: { childName: 'Mona', dateOfBirth: '2026-03-01', gender: 'Female', interests: 'music' },
  }), 201);
  expect(child).toMatchObject({ childName: 'Mona', dateOfBirth: '2026-03-01', gender: 'Female' });
  expect(child.ageMonths).toBeGreaterThanOrEqual(9);
  await expectProblem(await request.post(`${IDENTITY}/api/v1/children`, {
    headers: bearer(customer.token), data: { childName: 'X', dateOfBirth: '2026-03-01', gender: 'Robot' },
  }), 400, 'validation_failed');

  const profile = await expectStatus(await request.put(`${IDENTITY}/api/v1/profile`, {
    headers: bearer(customer.token), data: { fullName: 'Customer Renamed', email: customer.email, phone: '01099998888' },
  }), 200);
  expect(profile.fullName).toBe('Customer Renamed');
});

test('wishlist (Identity) validates products against Commerce and moves items to the Commerce cart', async ({ request }) => {
  await expectProblem(await request.post(`${IDENTITY}/api/v1/wishlist/items`, {
    headers: bearer(customer.token), data: { productId: 999999 },
  }), 404, 'not_found');

  const added = await expectStatus(await request.post(`${IDENTITY}/api/v1/wishlist/items`, {
    headers: bearer(customer.token), data: { productId },
  }), 201);
  expect(added.items.map((i: { productId: number }) => i.productId)).toContain(productId);
  expectIsoUtc(added.items[0].addedAt);

  await expectProblem(await request.post(`${IDENTITY}/api/v1/wishlist/items/${productId}/move-to-cart`, {
    headers: bearer(customer.token), data: { quantity: 50 },
  }), 400, 'bad_request'); // Commerce stock check surfaced through Identity

  const cart = await expectStatus(await request.post(`${IDENTITY}/api/v1/wishlist/items/${productId}/move-to-cart`, {
    headers: bearer(customer.token), data: { quantity: 2 },
  }), 200);
  expect(cart.items).toEqual([expect.objectContaining({ productId, quantity: 2, unitPrice: 249.99, subtotal: 499.98, imageUrl })]);

  const wishlist = await expectStatus(await request.get(`${IDENTITY}/api/v1/wishlist`, { headers: bearer(customer.token) }), 200);
  expect(wishlist.items).toEqual([]);

  const direct = await expectStatus(await request.get(`${COMMERCE}/api/v1/cart`, { headers: bearer(customer.token) }), 200);
  expect(direct).toMatchObject({ userId: customer.userId, totalItems: 2, totalAmount: 499.98 });
});

test('cart: stock limits and quantity updates', async ({ request }) => {
  await expectProblem(await request.post(`${COMMERCE}/api/v1/cart/items`, {
    headers: bearer(customer.token), data: { productId, quantity: 4 },
  }), 400, 'bad_request'); // 2 in cart + 4 > 5 in stock
  const updated = await expectStatus(await request.put(`${COMMERCE}/api/v1/cart/items/${productId}`, {
    headers: bearer(customer.token), data: { quantity: 3 },
  }), 200);
  expect(updated.totalItems).toBe(3);
  await expectProblem(await request.put(`${COMMERCE}/api/v1/cart/items/999999`, {
    headers: bearer(customer.token), data: { quantity: 1 },
  }), 404, 'not_found');
  await expectProblem(await request.post(`${COMMERCE}/api/v1/cart/items`, {
    headers: bearer(customer.token), data: { productId, quantity: 0 },
  }), 400, 'validation_failed');
});

test('checkout: validates payment method and address ownership with Identity, then places the order', async ({ request }) => {
  await expectProblem(await request.post(`${COMMERCE}/api/v1/orders`, {
    headers: bearer(customer.token), data: { addressId, paymentMethod: 'Bitcoin' },
  }), 400, 'validation_failed');

  // Someone else's address: Identity looks it up for the caller only, so it does not exist for them →
  // 400 field error (never reveals that the address exists for another user), no order created.
  const stranger = await register(request, 'stranger');
  const strangerAddress = await expectStatus(await request.post(`${IDENTITY}/api/v1/addresses`, {
    headers: bearer(stranger.token), data: { city: 'Giza', street: 'Pyramids Rd', buildingNumber: '1' },
  }), 201);
  const foreign = await expectProblem(await request.post(`${COMMERCE}/api/v1/orders`, {
    headers: bearer(customer.token), data: { addressId: strangerAddress.addressId, paymentMethod: 'CashOnDelivery' },
  }), 400, 'validation_failed');
  expect(foreign.errors.addressId).toBeTruthy();
  await expectProblem(await request.post(`${COMMERCE}/api/v1/orders`, {
    headers: bearer(stranger.token), data: { addressId: strangerAddress.addressId, paymentMethod: 'CashOnDelivery' },
  }), 400, 'bad_request'); // stranger's cart is empty

  const res = await request.post(`${COMMERCE}/api/v1/orders`, {
    headers: bearer(customer.token), data: { addressId, paymentMethod: 'cashondelivery' },
  });
  const order = await expectStatus(res, 201);
  orderId = order.orderId;
  expect(res.headers()['location']).toContain(`/api/v1/orders/${orderId}`);
  expect(order).toMatchObject({ addressId, totalAmount: 749.97, orderStatus: 'Pending' });
  expectIsoUtc(order.orderDate);
  expect(order.sellerOrders).toHaveLength(1);
  expect(order.sellerOrders[0]).toMatchObject({ sellerId: seller.sellerId, status: 'Pending' });
  expect(order.sellerOrders[0].shipments).toHaveLength(1);
  expect(order.payments).toEqual([expect.objectContaining({ paymentMethod: 'CashOnDelivery', paymentStatus: 'Pending', amount: 749.97 })]);

  const cart = await expectStatus(await request.get(`${COMMERCE}/api/v1/cart`, { headers: bearer(customer.token) }), 200);
  expect(cart.items).toEqual([]);
  const product = await expectStatus(await request.get(`${COMMERCE}/api/v1/products/${productId}`), 200);
  expect(product.stockQuantity).toBe(2);

  // Address used by an order cannot be deleted (Identity checks the shared Orders table).
  await expectProblem(await request.delete(`${IDENTITY}/api/v1/addresses/${addressId}`, { headers: bearer(customer.token) }), 409, 'conflict');
});

test('orders: owner and admin can read; other users get 404', async ({ request }) => {
  const list = await expectStatus(await request.get(`${COMMERCE}/api/v1/orders`, { headers: bearer(customer.token) }), 200);
  expect(list.map((o: { orderId: number }) => o.orderId)).toContain(orderId);
  await expectStatus(await request.get(`${COMMERCE}/api/v1/orders/${orderId}`, { headers: bearer(admin.token) }), 200);
  await expectProblem(await request.get(`${COMMERCE}/api/v1/orders/${orderId}`, { headers: bearer(otherSeller.token) }), 404, 'not_found');
});

test('fulfilment: seller sees the order and ships it; admin marks the payment paid', async ({ request }) => {
  const sellerOrders = await expectStatus(await request.get(`${COMMERCE}/api/v1/seller/orders`, { headers: bearer(seller.token) }), 200);
  const mine = sellerOrders.find((o: { orderId: number }) => o.orderId === orderId);
  expect(mine).toBeTruthy();
  expect(mine.items).toEqual([expect.objectContaining({ productId, quantity: 3, imageUrl })]); // same item shape as order details

  const shipments = await expectStatus(await request.get(`${COMMERCE}/api/v1/seller-orders/${mine.sellerOrderId}/shipments`, { headers: bearer(seller.token) }), 200);
  const shipmentId = shipments[0].shipmentId;
  await expectProblem(await request.patch(`${COMMERCE}/api/v1/shipments/${shipmentId}/status`, {
    headers: bearer(otherSeller.token), data: { shippingStatus: 'Shipped' },
  }), 403, 'forbidden');
  await expectProblem(await request.patch(`${COMMERCE}/api/v1/shipments/${shipmentId}/status`, {
    headers: bearer(seller.token), data: { shippingStatus: 'Teleported' },
  }), 400, 'validation_failed');
  const shipped = await expectStatus(await request.patch(`${COMMERCE}/api/v1/shipments/${shipmentId}/status`, {
    headers: bearer(seller.token), data: { shippingStatus: 'Shipped' },
  }), 200);
  expect(shipped.shippingStatus).toBe('Shipped');
  expectIsoUtc(shipped.shippedAt);

  const order = await expectStatus(await request.get(`${COMMERCE}/api/v1/orders/${orderId}`, { headers: bearer(customer.token) }), 200);
  expect(order.orderStatus).toBe('Shipped');

  const paymentId = order.payments[0].paymentId;
  await expectProblem(await request.patch(`${COMMERCE}/api/v1/payments/${paymentId}/status`, {
    headers: bearer(customer.token), data: { paymentStatus: 'Paid' },
  }), 403, 'forbidden');
  const paid = await expectStatus(await request.patch(`${COMMERCE}/api/v1/payments/${paymentId}/status`, {
    headers: bearer(admin.token), data: { paymentStatus: 'Paid', transactionReference: `TX-${RUN}` },
  }), 200);
  expect(paid).toMatchObject({ paymentStatus: 'Paid', transactionReference: `TX-${RUN}` });
  expectIsoUtc(paid.paymentDate);

  const delivered = await expectStatus(await request.patch(`${COMMERCE}/api/v1/shipments/${shipmentId}/status`, {
    headers: bearer(seller.token), data: { shippingStatus: 'Delivered' },
  }), 200);
  expectIsoUtc(delivered.deliveredAt);
});

test('inventory: sellers see and adjust only their own stock', async ({ request }) => {
  const mine = await expectStatus(await request.get(`${COMMERCE}/api/v1/inventory`, { headers: bearer(seller.token) }), 200);
  expect(mine.every((i: { sellerId: number }) => i.sellerId === seller.sellerId)).toBe(true);
  expect(mine.find((i: { productId: number }) => i.productId === productId)).toMatchObject({ stockQuantity: 2, isLowStock: true });

  const theirs = await expectStatus(await request.get(`${COMMERCE}/api/v1/inventory`, { headers: bearer(otherSeller.token) }), 200);
  expect(theirs.find((i: { productId: number }) => i.productId === productId)).toBeUndefined();

  const restocked = await expectStatus(await request.post(`${COMMERCE}/api/v1/inventory/${productId}/adjust`, {
    headers: bearer(seller.token), data: { quantityChange: 10 },
  }), 200);
  expect(restocked.stockQuantity).toBe(12);
  await expectProblem(await request.post(`${COMMERCE}/api/v1/inventory/${productId}/adjust`, {
    headers: bearer(seller.token), data: { quantityChange: -100 },
  }), 400, 'validation_failed');
  await expectProblem(await request.put(`${COMMERCE}/api/v1/inventory/${productId}`, {
    headers: bearer(otherSeller.token), data: { stockQuantity: 0 },
  }), 403, 'forbidden');
  const set = await expectStatus(await request.put(`${COMMERCE}/api/v1/inventory/${productId}`, {
    headers: bearer(seller.token), data: { stockQuantity: 20 },
  }), 200);
  expect(set.stockQuantity).toBe(20);
});

test('seller workspace lists own products including inactive; deactivation hides from search', async ({ request }) => {
  const products = await expectStatus(await request.get(`${COMMERCE}/api/v1/seller/products`, { headers: bearer(seller.token) }), 200);
  expect(products.map((p: { productId: number }) => p.productId)).toContain(productId);

  const temp = await expectStatus(await request.post(`${COMMERCE}/api/v1/products`, {
    headers: bearer(seller.token), data: { productName: 'Temp Hat', price: 10, stockQuantity: 1, sku: `T-${RUN}`, categoryId },
  }), 201);
  const del = await request.delete(`${COMMERCE}/api/v1/products/${temp.productId}`, { headers: bearer(seller.token) });
  expect(del.status()).toBe(204);
  const after = await expectStatus(await request.get(`${COMMERCE}/api/v1/products/${temp.productId}`), 200);
  expect(after).toMatchObject({ isActive: false, isAvailable: false });
  const search = await expectStatus(await request.get(`${COMMERCE}/api/v1/products?keyword=Temp%20Hat`), 200);
  expect(search.map((p: { productId: number }) => p.productId)).not.toContain(temp.productId);

  await expectProblem(await request.post(`${IDENTITY}/api/v1/wishlist/items`, {
    headers: bearer(customer.token), data: { productId: temp.productId },
  }), 400, 'bad_request'); // inactive product cannot be wishlisted
});

test('seller status changed out-of-band is enforced immediately by Commerce (live check, old JWT still says Seller)', async ({ request }) => {
  // The API only rejects *pending* applications; an approved seller can only lose approval through the database
  // (support / future admin feature). Simulate that directly in SQL Server and prove Commerce does not trust the
  // still-valid Seller token.
  test.skip(!sqlAvailable(), 'docker / littlenest-sql container not available');
  const revoked = await approvedSeller(request, 'revoked');
  await expectStatus(await request.post(`${COMMERCE}/api/v1/products`, {
    headers: bearer(revoked.token), data: { productName: 'Before', price: 5, stockQuantity: 1, sku: `R1-${RUN}`, categoryId },
  }), 201);

  sql(`UPDATE Sellers SET ApprovalStatus = 'Rejected' WHERE SellerID = ${Number(revoked.sellerId)}`);

  const denied = await expectProblem(await request.post(`${COMMERCE}/api/v1/products`, {
    headers: bearer(revoked.token), data: { productName: 'After', price: 5, stockQuantity: 1, sku: `R2-${RUN}`, categoryId },
  }), 403, 'forbidden');
  expect(denied.detail).toMatch(/approved/i);
});
