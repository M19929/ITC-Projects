import { test, expect } from '@playwright/test';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { COMMERCE, IDENTITY, REPO_ROOT, RUN_ID } from '../helpers/env';
import { Session, approvedSeller, bearer, expectProblem, expectStatus, loginAdmin, register } from '../helpers/api';

/**
 * Stops the Identity service and verifies Commerce fails fast and predictably (503 problem+json after the
 * configured retries), keeps serving endpoints that do not need Identity, and logs every attempt.
 * Identity is restarted afterwards via scripts/dev-up.sh.
 */
test.describe.configure({ mode: 'serial' });

const pidFile = path.join(REPO_ROOT, '.run', 'identity.pid');
let seller: Session & { sellerId: number };
let customer: Session;
let addressId: number;
let categoryId: number;

// Only restart Identity afterwards if these tests actually ran (and may have stopped it): when they are skipped,
// e.g. services not started by dev-up.sh, afterAll must not run dev-up.sh (it would build and start services).
let ran = false;

test.beforeAll(async ({ request }) => {
  test.skip(!fs.existsSync(pidFile), 'services were not started with scripts/dev-up.sh');
  ran = true;
  const admin = await loginAdmin(request);
  seller = await approvedSeller(request, 'resilience');
  categoryId = (await expectStatus(await request.post(`${COMMERCE}/api/v1/categories`, {
    headers: bearer(admin.token), data: { categoryName: `Resilience ${RUN_ID}` },
  }), 201)).categoryId;
  const product = await expectStatus(await request.post(`${COMMERCE}/api/v1/products`, {
    headers: bearer(seller.token), data: { productName: 'Resilient Socks', price: 20, stockQuantity: 10, sku: `RS-${RUN_ID}`, categoryId },
  }), 201);
  customer = await register(request, 'resilience-customer');
  addressId = (await expectStatus(await request.post(`${IDENTITY}/api/v1/addresses`, {
    headers: bearer(customer.token), data: { city: 'Cairo', street: 'Tahrir', buildingNumber: '5' },
  }), 201)).addressId;
  await expectStatus(await request.post(`${COMMERCE}/api/v1/cart/items`, {
    headers: bearer(customer.token), data: { productId: product.productId, quantity: 1 },
  }), 200);

  // Stop Identity gracefully and wait until its port is closed.
  const pid = Number(fs.readFileSync(pidFile, 'utf8'));
  process.kill(pid, 'SIGTERM');
  await expect.poll(async () => {
    try { await fetch(`${IDENTITY}/health/live`); return 'up'; } catch { return 'down'; }
  }, { timeout: 30_000 }).toBe('down');
});

test.afterAll(() => {
  if (!ran) {
    return;
  }

  // Restart Identity (dev-up only starts what is not running) and wait for readiness.
  execFileSync(path.join(REPO_ROOT, 'scripts', 'dev-up.sh'), { stdio: 'inherit', timeout: 180_000 });
});

test('checkout returns 503 upstream_unavailable when Identity is down, and no order is created', async ({ request }) => {
  const started = Date.now();
  const res = await request.post(`${COMMERCE}/api/v1/orders`, {
    headers: { ...bearer(customer.token), 'X-Correlation-ID': `resilience-${RUN_ID}` },
    data: { addressId, paymentMethod: 'CashOnDelivery' },
  });
  const body = await expectProblem(res, 503, 'upstream_unavailable');
  expect(body.detail).toMatch(/identity service is unavailable/i);
  expect(body.correlationId).toBe(`resilience-${RUN_ID}`);
  expect(Date.now() - started).toBeLessThan(10_000); // connection refused + 2 short backoffs, not a hang

  const orders = await expectStatus(await request.get(`${COMMERCE}/api/v1/orders`, { headers: bearer(customer.token) }), 200);
  expect(orders).toEqual([]);
  const cart = await expectStatus(await request.get(`${COMMERCE}/api/v1/cart`, { headers: bearer(customer.token) }), 200);
  expect(cart.totalItems).toBe(1); // cart untouched
});

test('seller writes (live seller check) also fail with 503, not 500 or 403', async ({ request }) => {
  await expectProblem(await request.post(`${COMMERCE}/api/v1/products`, {
    headers: bearer(seller.token), data: { productName: 'Nope', price: 1, stockQuantity: 1, sku: `RS2-${RUN_ID}`, categoryId },
  }), 503, 'upstream_unavailable');
});

test('Commerce keeps serving everything that does not need Identity, and stays ready', async ({ request }) => {
  await expectStatus(await request.get(`${COMMERCE}/api/v1/products?keyword=Resilient`), 200);
  await expectStatus(await request.get(`${COMMERCE}/api/v1/cart`, { headers: bearer(customer.token) }), 200); // JWT validated locally
  const ready = await request.get(`${COMMERCE}/health/ready`);
  expect(ready.status()).toBe(200);
});

test('every retry attempt is logged as structured JSON with the correlation id', async () => {
  const lines = fs.readFileSync(path.join(REPO_ROOT, '.logs', 'commerce.log'), 'utf8').split('\n')
    .filter(l => l.startsWith('{')).map(l => JSON.parse(l));
  const attempts = lines.filter(l => l.State?.TargetService === 'identity'
    && l.Scopes?.some((s: Record<string, unknown>) => s.CorrelationId === `resilience-${RUN_ID}`));
  expect(attempts.map(a => `${a.State.Attempt}/${a.State.MaxAttempts}`)).toEqual(['1/3', '2/3', '3/3']);
  expect(attempts.every(a => a.LogLevel === 'Warning' && /connection_failed/.test(a.State.Outcome))).toBe(true);
  const handled = lines.find(l => l.Category === 'LittleNest.Shared.Errors.GlobalExceptionHandler'
    && l.Scopes?.some((s: Record<string, unknown>) => s.CorrelationId === `resilience-${RUN_ID}`));
  expect(handled?.LogLevel).toBe('Error');
});
