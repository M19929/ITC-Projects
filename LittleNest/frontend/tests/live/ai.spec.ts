import { AI, PARENT, apiToken, egp, expect, openProduct, signIn, test } from "./helpers";

/*
 * AI features in the real storefront: assistant chat, the product "AI check", compare insights and the
 * offline fallback, all served by the AI service (:5103) over the live catalog with EGP prices.
 */

test.describe("AI assistant (live)", () => {
  test("guest asks in English: safe, in-budget EGP picks from the AI service, straight to the cart", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop");
    await page.getByTestId("assistant-fab").click();
    const panel = page.getByRole("dialog", { name: "AI shopping assistant" });
    const answered = page.waitForResponse((r) => r.url().startsWith(`${AI}/api/v1/ai/chat`) && r.request().method() === "POST");
    await panel.getByTestId("assistant-input").fill("Educational toys for a 2 year old under EGP 500");
    await panel.getByTestId("assistant-input").press("Enter");
    const res = await answered;
    expect(res.status()).toBe(200);
    expect((await res.json()).conversationId).toBeNull(); // guests are never saved
    const bot = panel.getByTestId("chat-bot").last();
    await expect(bot).toHaveAttribute("data-source", "ai-service");
    await expect(panel.getByTestId("assistant-source").last()).toHaveText(/LittleNest AI/);
    const recs = panel.getByTestId("assistant-rec");
    await expect(recs.first()).toBeVisible();
    for (const text of await recs.allInnerTexts()) {
      expect(text).not.toContain("$");
      expect(egp(text)).toBeLessThanOrEqual(500);
    }
    await recs.first().getByRole("button", { name: /^Add / }).click();
    await expect(page.getByTestId("cart-count")).toHaveText("1");
  });

  test("parent asks in Arabic about their child: answer is saved to their account", async ({ page, issues, request }) => {
    void issues;
    await signIn(page, PARENT);
    await page.goto("/assistant");
    await expect(page.getByTestId("child-picker")).toHaveValue(/.+/);
    const answered = page.waitForResponse((r) => r.url().startsWith(`${AI}/api/v1/ai/chat`) && r.request().method() === "POST");
    await page.getByTestId("assistant-input").fill("عايز ألعاب تعليمية أقل من 500 جنيه");
    await page.getByRole("button", { name: "Send message" }).click();
    const body = await (await answered).json();
    expect(typeof body.conversationId).toBe("number");
    await expect(page.getByTestId("chat-bot").last()).toHaveAttribute("data-source", "ai-service");
    await expect(page.getByTestId("chat-bot").last()).toContainText(/لقيت|ملقيتش/);

    const token = await apiToken(request, PARENT);
    const mine = await request.get(`${AI}/api/v1/ai/conversations`, { headers: { Authorization: `Bearer ${token}` } });
    expect(mine.status()).toBe(200);
    expect((await mine.json()).map((c: { conversationId: number }) => c.conversationId)).toContain(body.conversationId);
  });

  test("offline AI service: the assistant still answers with local quick picks", async ({ page, issues }) => {
    issues.allow(/503/);
    await page.route(`${AI}/**`, (route) => route.fulfill({ status: 503, contentType: "application/problem+json", body: "{}" }));
    await page.goto("/assistant");
    await page.getByTestId("assistant-input").fill("Toys for a 3 year old under EGP 400");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByTestId("chat-bot").last()).toHaveAttribute("data-source", "local");
    await expect(page.getByTestId("assistant-source").last()).toContainText("offline");
    await expect(page.getByTestId("assistant-rec").first()).toBeVisible();
  });
});

test.describe("AI check & compare (live)", () => {
  test("guest: fabric and safety from the AI service on the product page", async ({ page, issues }) => {
    void issues;
    await openProduct(page, "Wooden Shape Sorter");
    await expect(page.locator("main")).toContainText("EGP 399");
    await page.getByTestId("ai-check-toggle").click();
    const result = page.getByTestId("ai-check-result");
    await expect(result).toHaveAttribute("data-source", "ai-service");
    await expect(result.getByTestId("ai-fabric")).not.toBeEmpty();
    await expect(result.getByTestId("ai-safety")).toContainText(/small parts|declares/i);
    await expect(result.getByTestId("ai-fit")).toHaveCount(0); // no child profile for guests
  });

  test("parent: fit for the selected child uses the shared suitability vocabulary", async ({ page, issues }) => {
    void issues;
    await signIn(page, PARENT);
    await openProduct(page, "Rainbow Stacking Cups");
    const fit = page.waitForResponse((r) => r.url() === `${AI}/api/v1/ai/suitability` && r.request().method() === "POST");
    await page.getByTestId("ai-check-toggle").click();
    expect((await fit).status()).toBe(200);
    const result = page.getByTestId("ai-check-result");
    await expect(result).toHaveAttribute("data-source", "ai-service");
    await expect(result.getByTestId("ai-fit")).toHaveAttribute("data-status", /^(Suitable|PartiallySuitable|NotSuitable)$/);
    await expect(result.getByTestId("ai-fit")).toContainText("Lina");

    // A small-parts toy is never a fit for a toddler.
    await openProduct(page, "Junior Chemistry Lab");
    await page.getByTestId("ai-check-toggle").click();
    await expect(page.getByTestId("ai-fit")).toHaveAttribute("data-status", "NotSuitable");
  });

  test("compare two products: AI summary from the service, prices in EGP", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop?q=Wooden");
    const cards = page.getByTestId("product-card");
    await expect(cards.nth(1)).toBeVisible();
    await cards.nth(0).getByTestId("compare-toggle").click();
    await cards.nth(1).getByTestId("compare-toggle").click();
    const insights = page.waitForResponse((r) => r.url() === `${AI}/api/v1/ai/compare`);
    await page.getByTestId("compare-tray").getByTestId("compare-go").click();
    expect((await insights).status()).toBe(200);
    await expect(page.getByTestId("compare-table").locator("thead th")).toHaveCount(3);
    await expect(page.getByTestId("compare-table")).toContainText("EGP");
    await expect(page.getByTestId("compare-summary").locator("[data-insight]").first()).toBeVisible();
    await expect(page.getByTestId("compare-summary")).not.toContainText("$");
  });
});
