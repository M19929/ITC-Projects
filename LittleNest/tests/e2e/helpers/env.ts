import * as fs from 'fs';
import * as path from 'path';

/** Reads the repository-root .env exactly like the services do (real env vars win). */
function loadDotEnv(): Record<string, string> {
  const file = process.env.LITTLENEST_ENV_FILE ?? path.resolve(__dirname, '../../../.env');
  const values: Record<string, string> = {};
  if (fs.existsSync(file)) {
    for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const line = raw.trim().replace(/^export\s+/, '');
      if (!line || line.startsWith('#') || !line.includes('=')) continue;
      const i = line.indexOf('=');
      let value = line.slice(i + 1).trim();
      if (/^".*"$|^'.*'$/.test(value)) value = value.slice(1, -1);
      else value = value.replace(/\s+#.*$/, '');
      values[line.slice(0, i).trim()] = value;
    }
  }
  return { ...values, ...(process.env as Record<string, string>) };
}

const env = loadDotEnv();
const trim = (u: string) => u.replace(/\/+$/, '');

export const IDENTITY = trim(env.LITTLENEST_IDENTITY_BASE_URL ?? 'http://localhost:5101');
export const COMMERCE = trim(env.LITTLENEST_COMMERCE_BASE_URL ?? 'http://localhost:5102');
export const INTERNAL_KEY = env.LITTLENEST_INTERNAL_API_KEY ?? '';
export const ADMIN = { email: env.LITTLENEST_ADMIN_EMAIL ?? '', password: env.LITTLENEST_ADMIN_PASSWORD ?? '' };
export const FRONTEND_ORIGIN = (env.LITTLENEST_CORS_ALLOWED_ORIGINS ?? 'http://localhost:5173').split(',')[0].trim();
export const SA_PASSWORD = env.SA_PASSWORD ?? '';
export const RUN_ID = Date.now().toString(36);
export const REPO_ROOT = path.resolve(__dirname, '../../..');
export const AI = trim(env.LITTLENEST_AI_BASE_URL ?? 'http://localhost:5103');
