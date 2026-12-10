import { test, expect } from '@playwright/test';
import * as http from 'http';
import { COMMERCE, FRONTEND_ORIGIN, IDENTITY } from '../helpers/env';

/**
 * Proves a React app on the dev origin can call both backends from a real browser:
 * CORS preflight, Authorization header, JSON bodies, exposed headers and problem+json errors.
 */
let server: http.Server;
const port = Number(new URL(FRONTEND_ORIGIN).port || 80);

test.beforeAll(async () => {
  server = http.createServer((_, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<!doctype html><html><head><title>LittleNest frontend stub</title></head><body><h1>LittleNest</h1></body></html>');
  });
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(port, 'localhost', resolve));
});

test.afterAll(async () => { await new Promise(resolve => server.close(resolve)); });

for (const [name, base, path] of [['identity', IDENTITY, '/api/v1/auth/me'], ['commerce', COMMERCE, '/api/v1/cart']] as const) {
  test(`${name}: preflight allows the frontend origin with Authorization + JSON, and rejects other origins`, async ({ request }) => {
    const ok = await request.fetch(`${base}${path}`, {
      method: 'OPTIONS',
      headers: {
        Origin: FRONTEND_ORIGIN,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type,x-correlation-id',
      },
    });
    expect(ok.status()).toBe(204);
    const h = ok.headers();
    expect(h['access-control-allow-origin']).toBe(FRONTEND_ORIGIN);
    expect(h['access-control-allow-credentials']).toBe('true');
    expect(h['access-control-allow-methods']).toContain('POST');
    expect(h['access-control-allow-headers']?.toLowerCase()).toContain('authorization');
    expect(h['access-control-max-age']).toBe('600');

    const evil = await request.fetch(`${base}${path}`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' },
    });
    expect(evil.headers()['access-control-allow-origin']).toBeUndefined();
  });
}

test('browser on the frontend origin: register → token → Commerce call, reads exposed headers and errors', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  await page.goto(`${FRONTEND_ORIGIN}/`);
  await expect(page.locator('h1')).toHaveText('LittleNest');

  const result = await page.evaluate(async ({ identity, commerce }) => {
    const email = `browser.${Date.now()}@example.com`;
    const reg = await fetch(`${identity}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Correlation-ID': 'browser-flow-1' },
      body: JSON.stringify({ fullName: 'Browser User', email, password: 'Str0ng!Passw0rd' }),
    });
    const auth = await reg.json();
    const cart = await fetch(`${commerce}/api/v1/cart`, { headers: { Authorization: `Bearer ${auth.accessToken}` } });
    const products = await fetch(`${commerce}/api/v1/products`);
    const unauthorized = await fetch(`${commerce}/api/v1/orders`);
    return {
      registerStatus: reg.status,
      correlationEcho: reg.headers.get('X-Correlation-ID'),
      location: reg.headers.get('Location'),
      role: auth.user.role,
      cartStatus: cart.status,
      cart: await cart.json(),
      productsStatus: products.status,
      productsIsArray: Array.isArray(await products.json()),
      unauthorizedStatus: unauthorized.status,
      unauthorizedType: unauthorized.headers.get('Content-Type'),
      unauthorizedBody: await unauthorized.json(),
    };
  }, { identity: IDENTITY, commerce: COMMERCE });

  expect(result).toMatchObject({
    registerStatus: 201,
    correlationEcho: 'browser-flow-1',
    role: 'Customer',
    cartStatus: 200,
    cart: { items: [], totalItems: 0 },
    productsStatus: 200,
    productsIsArray: true,
    unauthorizedStatus: 401,
    unauthorizedBody: { status: 401, code: 'unauthorized' },
  });
  expect(result.location).toContain('/api/v1/auth/me');
  expect(result.unauthorizedType).toContain('application/problem+json');
  // The browser blocks nothing: no CORS errors in the console except the expected 401 resource log.
  expect(consoleErrors.filter(e => /CORS|Access-Control/i.test(e))).toEqual([]);
});

test('browser on a non-allowed origin is blocked by CORS', async ({ page }) => {
  await page.goto('about:blank');
  const blocked = await page.evaluate(async (identity) => {
    try { await fetch(`${identity}/api/v1/auth/me`, { headers: { Authorization: 'Bearer x' } }); return 'allowed'; }
    catch { return 'blocked'; }
  }, IDENTITY);
  expect(blocked).toBe('blocked');
});
