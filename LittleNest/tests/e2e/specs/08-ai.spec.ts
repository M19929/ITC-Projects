import { test, expect } from '@playwright/test';
import { AI, COMMERCE, FRONTEND_ORIGIN, IDENTITY } from '../helpers/env';
import { bearer, expectProblem, expectStatus, register } from '../helpers/api';

/**
 * AI service (:5103) with real Identity tokens: the same JWT works on all three services, the user id
 * comes only from the token, child profiles and conversations are private, values written to the AI
 * tables use the enum vocabularies Identity maps (step 6 of verify.sh materializes those rows), and
 * every price is in EGP.
 */
test.describe.configure({ mode: 'serial' });

let parent: Awaited<ReturnType<typeof register>>;
let childId: number;
let conversationId: number;

test('AI service is healthy and answers guests with EGP products from the live catalog', async ({ request }) => {
  expect((await expectStatus(await request.get(`${AI}/health/ready`), 200)).checks.database.status).toBe('Healthy');
  const chat = await expectStatus(await request.post(`${AI}/api/v1/ai/chat`, {
    data: { message: 'Educational toys for a 2 year old under EGP 500' },
  }), 200);
  expect(chat).toMatchObject({ conversationId: null, currency: 'EGP', understood: { ageMonths: 24, budget: 500 } });
  expect(chat.items.length).toBeGreaterThan(0);
  const storefront = await expectStatus(await request.get(
    `${COMMERCE}/api/v1/storefront/products?ids=${chat.items.map((i: { productId: number }) => i.productId).join(',')}`), 200);
  for (const item of chat.items) {
    const p = storefront.find((s: { productId: number }) => s.productId === item.productId);
    expect(p, `product ${item.productId} must be on the storefront`).toBeTruthy();
    expect(item.price).toBe(p.price);
    expect(item.price).toBeLessThanOrEqual(500);
    expect(item.priceText).toMatch(/^EGP [\d,]+(\.\d\d)?$/);
    expect(item.hasSmallParts && item.minAgeMonths < 36).toBeFalsy();
  }
});

test('an Identity token works on the AI service; chats about a child are saved to the account', async ({ request }) => {
  parent = await register(request, 'ai-parent');
  const child = await expectStatus(await request.post(`${IDENTITY}/api/v1/children`, {
    headers: bearer(parent.token),
    data: { childName: 'Salma', dateOfBirth: '2025-06-01', gender: 'Female', interests: 'bath time, music' },
  }), 201);
  childId = child.childId ?? child.childID ?? child.id;
  expect(typeof childId).toBe('number');

  const first = await expectStatus(await request.post(`${AI}/api/v1/ai/chat`, {
    headers: bearer(parent.token), data: { message: 'عايزة حاجة للحمام', childId },
  }), 200);
  conversationId = first.conversationId;
  expect(typeof conversationId).toBe('number');
  expect(first.understood.childName).toBe('Salma');
  await expectStatus(await request.post(`${AI}/api/v1/ai/chat`, {
    headers: bearer(parent.token), data: { message: 'Something under EGP 300', conversationId, childId },
  }), 200);

  const list = await expectStatus(await request.get(`${AI}/api/v1/ai/conversations`, { headers: bearer(parent.token) }), 200);
  expect(list.map((c: { conversationId: number }) => c.conversationId)).toContain(conversationId);
  const msgs = await expectStatus(await request.get(`${AI}/api/v1/ai/conversations/${conversationId}/messages`,
    { headers: bearer(parent.token) }), 200);
  expect(msgs.map((m: { sender: string }) => m.sender)).toEqual(['User', 'AI', 'User', 'AI']);
});

test('recommendations, comparison and suitability are saved with shared enum values', async ({ request }) => {
  const rec = await expectStatus(await request.post(`${AI}/api/v1/ai/recommendations`, {
    headers: bearer(parent.token), data: { childId, topN: 4 },
  }), 200);
  expect(rec.child.name).toBe('Salma');
  expect(rec.items.length).toBeGreaterThan(0);

  const [a, b] = rec.items.map((i: { productId: number }) => i.productId);
  const cmp = await expectStatus(await request.post(`${AI}/api/v1/ai/compare`, {
    headers: bearer(parent.token), data: { productIds: [a, b ?? a + 1], childId },
  }), 200);
  expect(typeof cmp.comparisonId).toBe('number');
  expect(cmp.insights.length).toBeGreaterThan(0);

  const fit = await expectStatus(await request.post(`${AI}/api/v1/ai/suitability`, {
    headers: bearer(parent.token), data: { productId: a, childId, save: true },
  }), 200);
  expect(['Suitable', 'PartiallySuitable', 'NotSuitable']).toContain(fit.status);
  expect(typeof fit.suitabilityId).toBe('number');

  const safety = await expectStatus(await request.get(`${AI}/api/v1/ai/products/${a}/safety`), 200);
  const store = await expectStatus(await request.get(`${COMMERCE}/api/v1/storefront/products/${a}`), 200);
  expect(safety.hasSmallParts).toBe(store.hasSmallParts);
  expect((await expectStatus(await request.get(`${AI}/api/v1/ai/products/${a}/fabric`), 200)).summary).toBeTruthy();
});

test('privacy: other families cannot read or use this child or conversation', async ({ request }) => {
  const stranger = await register(request, 'ai-stranger');
  await expectProblem(await request.get(`${AI}/api/v1/ai/conversations/${conversationId}/messages`,
    { headers: bearer(stranger.token) }), 404, 'not_found');
  await expectProblem(await request.post(`${AI}/api/v1/ai/chat`, {
    headers: bearer(stranger.token), data: { message: 'hello', childId },
  }), 404, 'not_found');
  await expectProblem(await request.post(`${AI}/api/v1/ai/suitability`, {
    headers: bearer(stranger.token), data: { productId: 1, childId },
  }), 404, 'not_found');
  // A body user id is rejected outright: the caller is only ever the token's subject.
  await expectProblem(await request.post(`${AI}/api/v1/ai/chat`, {
    headers: bearer(stranger.token), data: { message: 'hello', userId: parent.userId },
  }), 400, 'validation_failed');
  await expectProblem(await request.post(`${AI}/api/v1/ai/chat`, { data: { message: 'hi', childId } }), 401, 'unauthorized');
  await expectProblem(await request.get(`${AI}/api/v1/ai/conversations`, { headers: bearer('not.a.token') }), 401, 'unauthorized');
});

test('CORS: the storefront origin may call the AI service with credentials; others may not', async ({ request }) => {
  const ok = await request.fetch(`${AI}/api/v1/ai/chat`, {
    method: 'OPTIONS',
    headers: { Origin: FRONTEND_ORIGIN, 'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type,x-correlation-id' },
  });
  expect(ok.status()).toBe(200);
  expect(ok.headers()['access-control-allow-origin']).toBe(FRONTEND_ORIGIN);
  expect(ok.headers()['access-control-allow-credentials']).toBe('true');
  const evil = await request.fetch(`${AI}/api/v1/ai/chat`, {
    method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' },
  });
  expect(evil.headers()['access-control-allow-origin']).toBeUndefined();
  const res = await request.get(`${AI}/health/live`);
  expect(res.headers()['x-content-type-options']).toBe('nosniff');
  expect(res.headers()['x-correlation-id']).toBeTruthy();
});
