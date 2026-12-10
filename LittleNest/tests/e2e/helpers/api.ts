import { APIRequestContext, APIResponse, expect } from '@playwright/test';
import { ADMIN, IDENTITY } from './env';

export const RUN = Date.now().toString(36);
export const uniqueEmail = (tag: string) => `${tag}.${RUN}.${Math.floor(Math.random() * 1e6)}@example.com`;
export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export interface Session { token: string; userId: number; email: string; password: string; }

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
export const expectIsoUtc = (value: unknown) => expect(value).toMatch(ISO_UTC);

/** Every error from either service must be RFC 7807 problem+json with code/traceId/correlationId. */
export async function expectProblem(res: APIResponse, status: number, code: string) {
  const body = await res.json().catch(() => ({}));
  expect(res.status(), `expected ${status} ${code}, got ${res.status()}: ${JSON.stringify(body)}`).toBe(status);
  expect(res.headers()['content-type']).toContain('application/problem+json');
  expect(body).toMatchObject({ status, code });
  expect(typeof body.title).toBe('string');
  expect(body.traceId).toBeTruthy();
  expect(body.correlationId).toBeTruthy();
  expect(res.headers()['x-correlation-id']).toBe(body.correlationId);
  return body;
}

export async function expectStatus(res: APIResponse, status: number) {
  if (res.status() !== status) {
    throw new Error(`expected ${status}, got ${res.status()} for ${res.url()}: ${await res.text()}`);
  }
  return res.status() === 204 ? null : res.json();
}

export async function register(request: APIRequestContext, tag: string, fullName = `E2E ${tag}`): Promise<Session> {
  const email = uniqueEmail(tag);
  const password = 'Str0ng!Passw0rd';
  const res = await request.post(`${IDENTITY}/api/v1/auth/register`, { data: { fullName, email, password, phone: '01000000000' } });
  const body = await expectStatus(res, 201);
  return { token: body.accessToken, userId: body.user.userId, email, password };
}

export async function login(request: APIRequestContext, email: string, password: string): Promise<Session> {
  const res = await request.post(`${IDENTITY}/api/v1/auth/login`, { data: { email, password } });
  const body = await expectStatus(res, 200);
  return { token: body.accessToken, userId: body.user.userId, email, password };
}

export const loginAdmin = (request: APIRequestContext) => login(request, ADMIN.email, ADMIN.password);

/** Registers a user, applies as seller, gets approved by the admin and returns a refreshed Seller token. */
export async function approvedSeller(request: APIRequestContext, tag: string) {
  const user = await register(request, tag);
  const app = await expectStatus(await request.post(`${IDENTITY}/api/v1/seller/application`, {
    headers: bearer(user.token), data: { storeName: `Store ${tag} ${RUN}`, storeDescription: 'Organic baby clothes' },
  }), 201);
  const admin = await loginAdmin(request);
  await expectStatus(await request.post(`${IDENTITY}/api/v1/admin/sellers/${app.sellerId}/approve`, { headers: bearer(admin.token) }), 200);
  const refreshed = await expectStatus(await request.post(`${IDENTITY}/api/v1/auth/refresh`, { headers: bearer(user.token) }), 200);
  return { ...user, token: refreshed.accessToken as string, sellerId: app.sellerId as number };
}

/** Smallest valid PNG (1x1, transparent). */
export const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
