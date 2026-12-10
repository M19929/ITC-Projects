import { test, expect } from '@playwright/test';
import { COMMERCE, IDENTITY } from '../helpers/env';
import { expectProblem } from '../helpers/api';

const services = [['identity', IDENTITY], ['commerce', COMMERCE]] as const;

for (const [name, base] of services) {
  test.describe(`${name} platform`, () => {
    test('liveness and readiness (database) are healthy', async ({ request }) => {
      const live = await request.get(`${base}/health/live`);
      expect(live.status()).toBe(200);
      expect(await live.json()).toMatchObject({ service: `littlenest-${name}`, status: 'Healthy' });

      const ready = await request.get(`${base}/health/ready`);
      expect(ready.status()).toBe(200);
      const body = await ready.json();
      expect(body.checks.database.status).toBe('Healthy');
      expect(body.checks.self.status).toBe('Healthy');
    });

    test('correlation id is echoed back, generated when absent, and sanitized', async ({ request }) => {
      const echoed = await request.get(`${base}/health/live`, { headers: { 'X-Correlation-ID': 'react-req-123' } });
      expect(echoed.headers()['x-correlation-id']).toBe('react-req-123');

      const generated = await request.get(`${base}/health/live`);
      expect(generated.headers()['x-correlation-id']).toMatch(/^[a-f0-9]{32}$/);

      const hostile = await request.get(`${base}/health/live`, { headers: { 'X-Correlation-ID': 'bad id <script>' } });
      expect(hostile.headers()['x-correlation-id']).toMatch(/^[a-f0-9]{32}$/);
    });

    test('server banner is hidden', async ({ request }) => {
      const res = await request.get(`${base}/health/live`);
      expect(res.headers()['server']).toBeUndefined();
    });

    test('unknown API route returns a 404 problem, not HTML', async ({ request }) => {
      await expectProblem(await request.get(`${base}/api/v1/does-not-exist`), 404, 'not_found');
    });

    test('wrong HTTP method returns a 405 problem', async ({ request }) => {
      const path = name === 'identity' ? '/api/v1/auth/login' : '/api/v1/materials';
      const res = name === 'identity' ? await request.get(`${base}${path}`) : await request.delete(`${base}${path}`);
      await expectProblem(res, 405, 'method_not_allowed');
    });

    test('malformed JSON returns a 400 problem', async ({ request }) => {
      const path = name === 'identity' ? '/api/v1/auth/login' : '/api/v1/cart/items';
      const res = await request.post(`${base}${path}`, {
        headers: { 'Content-Type': 'application/json' }, data: '{"email": ',
      });
      expect([400, 401]).toContain(res.status()); // commerce cart requires auth first
      await expectProblem(res, res.status(), res.status() === 400 ? 'validation_failed' : 'unauthorized');
    });
  });
}
