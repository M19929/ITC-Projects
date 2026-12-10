import { test, expect } from '@playwright/test';
import { COMMERCE, IDENTITY, INTERNAL_KEY } from '../helpers/env';
import { bearer, expectIsoUtc, expectProblem, expectStatus, login, loginAdmin, register, uniqueEmail } from '../helpers/api';

test.describe('authentication (Identity issues, both services validate)', () => {
  test('register returns 201, Location, token and camelCase user with ISO-8601 UTC dates', async ({ request }) => {
    const email = uniqueEmail('reg');
    const res = await request.post(`${IDENTITY}/api/v1/auth/register`, {
      data: { fullName: 'Reg User', email, password: 'Str0ng!Passw0rd', phone: '01011112222' },
    });
    expect(res.status()).toBe(201);
    expect(res.headers()['location']).toContain('/api/v1/auth/me');
    const body = await res.json();
    expect(body).toMatchObject({ tokenType: 'Bearer', user: { email, role: 'Customer', fullName: 'Reg User', seller: null } });
    expect(body.expiresIn).toBeGreaterThan(3000);
    expectIsoUtc(body.expiresAt);
    expectIsoUtc(body.user.createdAt);
  });

  test('duplicate email returns 409 conflict', async ({ request }) => {
    const user = await register(request, 'dup');
    const res = await request.post(`${IDENTITY}/api/v1/auth/register`, {
      data: { fullName: 'Again', email: user.email, password: 'Str0ng!Passw0rd' },
    });
    await expectProblem(res, 409, 'conflict');
  });

  test('validation errors return 400 with camelCase field errors', async ({ request }) => {
    const res = await request.post(`${IDENTITY}/api/v1/auth/register`, { data: { email: 'not-an-email', password: 'short' } });
    const body = await expectProblem(res, 400, 'validation_failed');
    expect(Object.keys(body.errors)).toEqual(expect.arrayContaining(['email', 'fullName', 'password']));
  });

  test('wrong password returns 401 invalid_credentials', async ({ request }) => {
    const user = await register(request, 'badpw');
    const res = await request.post(`${IDENTITY}/api/v1/auth/login`, { data: { email: user.email, password: 'Wrong!Passw0rd' } });
    await expectProblem(res, 401, 'invalid_credentials');
  });

  test('login + me works and the same token is accepted by Commerce', async ({ request }) => {
    const user = await register(request, 'login');
    const session = await login(request, user.email, user.password);
    const me = await expectStatus(await request.get(`${IDENTITY}/api/v1/auth/me`, { headers: bearer(session.token) }), 200);
    expect(me.userId).toBe(user.userId);
    const cart = await expectStatus(await request.get(`${COMMERCE}/api/v1/cart`, { headers: bearer(session.token) }), 200);
    expect(cart).toMatchObject({ userId: user.userId, items: [], totalItems: 0 });
  });

  for (const [name, url] of [['identity', `${IDENTITY}/api/v1/auth/me`], ['commerce', `${COMMERCE}/api/v1/cart`]]) {
    test(`${name}: missing, malformed and forged tokens are 401 problems with WWW-Authenticate`, async ({ request }) => {
      const missing = await request.get(url);
      await expectProblem(missing, 401, 'unauthorized');
      expect(missing.headers()['www-authenticate']).toContain('Bearer');

      await expectProblem(await request.get(url, { headers: bearer('not-a-jwt') }), 401, 'unauthorized');

      // header.payload of a real token with a forged signature
      const user = await register(request, `forge-${name}`);
      const [h, p] = user.token.split('.');
      await expectProblem(await request.get(url, { headers: bearer(`${h}.${p}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`) }), 401, 'unauthorized');

      // role escalation inside the payload invalidates the signature
      const payload = JSON.parse(Buffer.from(p, 'base64url').toString());
      payload.role = 'Admin';
      const tampered = `${h}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.${user.token.split('.')[2]}`;
      await expectProblem(await request.get(url, { headers: bearer(tampered) }), 401, 'unauthorized');
    });
  }

  test('customer calling admin / seller endpoints gets 403 problems', async ({ request }) => {
    const user = await register(request, 'cust403');
    await expectProblem(await request.get(`${IDENTITY}/api/v1/admin/sellers`, { headers: bearer(user.token) }), 403, 'forbidden');
    await expectProblem(await request.post(`${COMMERCE}/api/v1/categories`, {
      headers: bearer(user.token), data: { categoryName: 'Nope' },
    }), 403, 'forbidden');
    await expectProblem(await request.post(`${COMMERCE}/api/v1/products`, {
      headers: bearer(user.token), data: { productName: 'x', price: 1, stockQuantity: 1, sku: 'x', categoryId: 1 },
    }), 403, 'forbidden');
  });

  test('admin can list seller applications', async ({ request }) => {
    const admin = await loginAdmin(request);
    expect(admin.token).toBeTruthy();
    const list = await expectStatus(await request.get(`${IDENTITY}/api/v1/admin/sellers?status=Pending`, { headers: bearer(admin.token) }), 200);
    expect(Array.isArray(list)).toBe(true);
  });
});

test.describe('internal service-to-service endpoints', () => {
  test('require X-Internal-Api-Key (missing / wrong → 401 invalid_internal_key)', async ({ request }) => {
    const user = await register(request, 'internal');
    const url = `${IDENTITY}/internal/v1/users/${user.userId}/seller`;
    const missing = await request.get(url);
    await expectProblem(missing, 401, 'invalid_internal_key');
    expect(missing.headers()['x-internal-key-rejected']).toBe('true');
    await expectProblem(await request.get(url, { headers: { 'X-Internal-Api-Key': 'x'.repeat(64) } }), 401, 'invalid_internal_key');

    const ok = await expectStatus(await request.get(url, { headers: { 'X-Internal-Api-Key': INTERNAL_KEY } }), 200);
    expect(ok).toMatchObject({ userId: user.userId, role: 'Customer', isApprovedSeller: false });
  });

  test('a user JWT alone cannot call internal endpoints', async ({ request }) => {
    const user = await register(request, 'internal2');
    await expectProblem(await request.post(`${COMMERCE}/internal/v1/cart/items`, {
      headers: bearer(user.token), data: { productId: 1, quantity: 1 },
    }), 401, 'invalid_internal_key');
  });

  test('address lookup enforces ownership of the forwarded JWT (403 for another user)', async ({ request }) => {
    const owner = await register(request, 'addrowner');
    const other = await register(request, 'addrother');
    const address = await expectStatus(await request.post(`${IDENTITY}/api/v1/addresses`, {
      headers: bearer(owner.token), data: { city: 'Cairo', street: 'Nile St', buildingNumber: '12' },
    }), 201);
    const url = `${IDENTITY}/internal/v1/users/${owner.userId}/addresses/${address.addressId}`;
    await expectStatus(await request.get(url, { headers: { 'X-Internal-Api-Key': INTERNAL_KEY, ...bearer(owner.token) } }), 200);
    await expectProblem(await request.get(url, { headers: { 'X-Internal-Api-Key': INTERNAL_KEY, ...bearer(other.token) } }), 403, 'forbidden');
  });
});
