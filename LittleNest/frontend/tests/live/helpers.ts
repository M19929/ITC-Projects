import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test as base, expect, type APIRequestContext, type Page } from "@playwright/test";

/** Values from the repository-root .env (real environment variables win). */
function rootEnv(): Record<string, string> {
  const file = process.env.LITTLENEST_ENV_FILE ?? fileURLToPath(new URL("../../../.env", import.meta.url));
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (m) out[m[1]] = m[2].replace(/\s+#.*$/, "").trim();
  }
  return { ...out, ...(process.env as Record<string, string>) };
}
const env = rootEnv();
export const IDENTITY = env.LITTLENEST_IDENTITY_BASE_URL ?? "http://localhost:5101";
export const COMMERCE = env.LITTLENEST_COMMERCE_BASE_URL ?? "http://localhost:5102";
export const AI = env.LITTLENEST_AI_BASE_URL ?? "http://localhost:5103";
export const ADMIN = { email: env.LITTLENEST_ADMIN_EMAIL, password: env.LITTLENEST_ADMIN_PASSWORD };
export const DEMO_PASSWORD = env.LITTLENEST_DEMO_PASSWORD;
export const PARENT = { email: "parent@littlenest.local", password: DEMO_PASSWORD };
export const SMARTPLAY = { email: "smartplay-toys@sellers.littlenest.local", password: DEMO_PASSWORD };

/** Unique per test run, project and test, so runs never collide. */
export const uid = (tag: string) => `${tag}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/**
 * Fails the test on console errors, page errors, failed requests and HTTP >= 400 — except the
 * statuses a test expects (call allow(/regex/) first, e.g. a deliberate wrong password → 401).
 */
export const test = base.extend<{ issues: { allow: (re: RegExp) => void } }>({
  issues: async ({ page }, use) => {
    const found: string[] = [];
    const allowed: RegExp[] = [];
    const ok = (text: string) => allowed.some((re) => re.test(text));
    page.on("console", (m) => {
      if (m.type() !== "error" && m.type() !== "warning") return;
      const text = `console.${m.type()}: ${m.text()} ${m.location().url ?? ""}`;
      // Chrome also logs every allowed 4xx as "Failed to load resource" — covered by the response check.
      if (/Failed to load resource: the server responded with a status of 4\d\d/.test(m.text())) return;
      if (!ok(text)) found.push(text);
    });
    page.on("pageerror", (e) => found.push(`pageerror: ${e.message}`));
    page.on("requestfailed", (r) => {
      const err = r.failure()?.errorText ?? "";
      if (!/ERR_ABORTED|NS_BINDING_ABORTED/.test(err)) found.push(`requestfailed: ${r.method()} ${r.url()} ${err}`);
    });
    page.on("response", (r) => {
      const text = `http ${r.status()}: ${r.request().method()} ${r.url()}`;
      if (r.status() >= 400 && !ok(text)) found.push(text);
    });
    await use({ allow: (re) => allowed.push(re) });
    expect(found, "console errors / unexpected HTTP errors").toEqual([]);
  },
});
export { expect };

export async function signIn(page: Page, who: { email: string; password: string }, expectUrl?: RegExp) {
  await page.goto("/account");
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(who.password);
  await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("link", { name: /^Account: / })).toBeVisible();
  if (expectUrl) await expect(page).toHaveURL(expectUrl);
}

export async function signOut(page: Page) {
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
}

/** Registers a customer through the UI and stays signed in. */
export async function registerCustomer(page: Page, tag: string) {
  const email = `${uid(tag)}@e2e.littlenest.local`;
  await page.goto("/account");
  await page.getByRole("tab", { name: "Create account" }).click();
  await page.getByLabel("Full name").fill(`Live ${tag}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Phone").fill("01012345678");
  await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
  await page.locator("form").getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("link", { name: `Account: Live ${tag}` })).toBeVisible();
  return { email, password: DEMO_PASSWORD, name: `Live ${tag}` };
}

/** API login (for setup and server-side assertions). */
export async function apiToken(request: APIRequestContext, who: { email: string; password: string }) {
  const res = await request.post(`${IDENTITY}/api/v1/auth/login`, { data: who });
  expect(res.status(), `login ${who.email}`).toBe(200);
  return (await res.json()).accessToken as string;
}

/** Opens a product by name from the shop search. */
export async function openProduct(page: Page, name: string) {
  await page.goto(`/shop?q=${encodeURIComponent(name)}`);
  await page.getByTestId("product-card").filter({ has: page.getByRole("heading", { name, exact: true }) }).first().getByTestId("product-link").click();
  await expect(page.getByTestId("product-title")).toHaveText(name);
}

/** "EGP 1,299" / "EGP 1,299.50" → 1299 / 1299.5 */
export const egp = (text: string) => {
  const m = text.match(/EGP\s?([\d,]+(?:\.\d+)?)/);
  if (!m) throw new Error(`no EGP amount in "${text}"`);
  return Number(m[1].replace(/,/g, ""));
};

/** No sideways scrolling at the current viewport. */
export async function expectNoHorizontalOverflow(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over, "page scrolls sideways").toBeLessThanOrEqual(1);
}

/** Every image on the page that has started loading finished with real pixels. */
export async function expectImagesLoaded(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    [...document.images].filter((i) => i.loading !== "lazy" || i.complete).filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src)),
  ).toEqual([]);
}
