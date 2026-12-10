import { addFirstNoSizeProduct, expect, expectInViewport, expectNoBlackEdges, expectNoHorizontalOverflow, openMenu, test } from "./fixtures";

test.describe("Overlays: no black side bars, no clipping, no overflow", () => {
  test("cart drawer", async ({ page, issues }) => {
    void issues;
    await addFirstNoSizeProduct(page, "wooden-shape-sorter");
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.getByTestId("open-cart").click();
    const drawer = page.getByRole("dialog", { name: "Shopping cart" });
    await expect(drawer).toBeVisible();
    await page.waitForTimeout(700); // let the slide-in finish
    await expectInViewport(page);
    await expectNoHorizontalOverflow(page);
    await expectNoBlackEdges(page);
    // Page behind is scroll-locked.
    await expect(page.locator("html")).toHaveClass(/ln-scroll-locked/);
    // Backdrop click closes.
    const vp = page.viewportSize()!;
    if (vp.width > 500) await page.mouse.click(20, vp.height / 2);
    else await drawer.getByRole("button", { name: "Close shopping cart" }).click();
    await expect(drawer).toBeHidden();
    await expect(page.locator("html")).not.toHaveClass(/ln-scroll-locked/);
    await expectNoBlackEdges(page);
  });

  test("menu drawer", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop");
    await openMenu(page);
    await page.waitForTimeout(700);
    await expectInViewport(page);
    await expectNoHorizontalOverflow(page);
    await expectNoBlackEdges(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Main menu" })).toBeHidden();
  });

  test("quick view modal", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop?q=sorter");
    await page.getByRole("button", { name: "Quick view Wooden Shape Sorter" }).click();
    await expect(page.getByRole("dialog", { name: /Quick view/ })).toBeVisible();
    await page.waitForTimeout(700);
    await expectInViewport(page);
    await expectNoHorizontalOverflow(page);
    await expectNoBlackEdges(page);
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("toast notification stays inside the viewport", async ({ page, issues }) => {
    void issues;
    await page.goto("/shop?q=sorter");
    await page.getByRole("button", { name: "Add Wooden Shape Sorter to cart" }).click();
    const toast = page.getByTestId("toast");
    await expect(toast).toBeVisible();
    await page.waitForTimeout(700); // let the spring entrance settle
    const box = (await toast.boundingBox())!;
    const vp = page.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
    await expectNoHorizontalOverflow(page);
    await expectNoBlackEdges(page);
  });

  test("only one overlay at a time", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    await openMenu(page);
    await page.getByRole("dialog", { name: "Main menu" }).getByRole("link", { name: "My cart" }).click();
    await page.getByTestId("open-cart").click();
    await expect(page.getByRole("dialog")).toHaveCount(1);
  });

  test("keyboard: focus moves into the drawer and is restored", async ({ page, issues }) => {
    void issues;
    await page.goto("/");
    const opener = page.getByTestId("open-cart");
    await opener.focus();
    await page.keyboard.press("Enter");
    const drawer = page.getByRole("dialog", { name: "Shopping cart" });
    await expect(drawer).toBeVisible();
    await expect.poll(() => drawer.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(opener).toBeFocused();
  });
});

test.describe("Account", () => {
  test("validation, sign in, sign out", async ({ page, issues }) => {
    void issues;
    await page.goto("/account");
    await page.getByRole("button", { name: "Sign in", exact: true }).last().click();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await expect(page.getByText("At least 8 characters.")).toBeVisible();
    await page.getByLabel("Email").fill("mona.ahmed@example.com");
    await page.getByLabel("Password", { exact: true }).fill("secret12");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
    await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: "Account: Mona Ahmed" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("link", { name: "Account: Mona Ahmed" })).toBeVisible();
    await page.goto("/account");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  });

  test("register as a seller: store awaits approval", async ({ page, issues }) => {
    void issues;
    await page.goto("/account");
    await page.getByRole("tab", { name: "Create account" }).click();
    await page.getByLabel("Full name").fill("Salma Store");
    await page.getByLabel("Email").fill("salma@shop.eg");
    await page.getByLabel("Password", { exact: true }).fill("secret12");
    await page.getByRole("radio", { name: "Seller" }).click();
    await page.locator("form").getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Please enter your store name.")).toBeVisible();
    await page.getByLabel("Store name").fill("Salma's Knits");
    await page.locator("form").getByRole("button", { name: "Create account" }).click();
    // New sellers land on the seller page, waiting for an admin to approve the store…
    await expect(page).toHaveURL(/\/seller$/);
    await expect(page.getByRole("heading", { level: 1, name: "Your store is awaiting approval" })).toBeVisible();
    await expect(page.getByTestId("seller-onboarding")).toContainText("Salma's Knits");
    // …and until then the account shops as a customer.
    await page.getByRole("link", { name: "LittleNest home" }).click();
    await expect(page.getByText("Seller preview")).toHaveCount(0);
  });

  test("demo login", async ({ page, issues }) => {
    void issues;
    await page.goto("/account");
    await page.getByRole("button", { name: "Demo parent login" }).click();
    await expect(page.getByRole("link", { name: "Account: Demo Parent" })).toBeVisible();
  });
});

test.describe("Accessibility & visual consistency", () => {
  for (const path of ["/", "/shop", "/product/striped-cotton-baby-bodysuit", "/orders", "/account"]) {
    test(`text contrast meets WCAG AA on ${path}`, async ({ page, issues }) => {
      void issues;
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1500);
      const failures = await page.evaluate(async () => {
        const parse = (c: string) => {
          const m = c.match(/rgba?\(([^)]+)\)/);
          if (!m) return null;
          const [r, g, b, a = "1"] = m[1].split(/[\s,/]+/).filter(Boolean);
          return { r: +r, g: +g, b: +b, a: +a };
        };
        const lum = ({ r, g, b }: { r: number; g: number; b: number }) => {
          const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        // Background actually painted under the text: walk the hit-test stack at the text's center.
        const bgOf = (el: Element): { r: number; g: number; b: number } | "skip" => {
          const r = el.getBoundingClientRect();
          const stack = document.elementsFromPoint(r.left + Math.min(r.width / 2, 12), r.top + r.height / 2);
          for (const node of stack) {
            // Text scrolled under a floating widget (AI button, compare tray) is measured elsewhere.
            if (node.closest("[data-floating]")) return "skip";
            const s = getComputedStyle(node);
            if (s.backgroundImage !== "none" || node.tagName === "VIDEO" || node.tagName === "IMG" || node.tagName === "svg") return "skip";
            const c = parse(s.backgroundColor);
            if (c && c.a >= 0.9) return c;
            if (c && c.a > 0.05) return "skip";
          }
          return ancestorBg(el);
        };
        const ancestorBg = (el: Element | null): { r: number; g: number; b: number } | "skip" => {
          while (el) {
            const s = getComputedStyle(el);
            if (s.backgroundImage !== "none" || el.tagName === "VIDEO" || el.tagName === "IMG") return "skip";
            const c = parse(s.backgroundColor);
            if (c && c.a >= 0.9) return c;
            if (c && c.a > 0.05) return "skip";
            el = el.parentElement;
          }
          return { r: 255, g: 255, b: 255 };
        };
        const out: string[] = [];
        const seen = new Set<Element>();
        const H = document.documentElement.scrollHeight;
        for (let y = 0; y < H; y += window.innerHeight * 0.8) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 120));
        const walker = document.createTreeWalker(document.querySelector("#root")!, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const el = walker.currentNode.parentElement!;
          if (!walker.currentNode.textContent?.trim() || seen.has(el)) continue;
          const s = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          // Only measure text that is fully on screen right now (hit-testing needs it).
          if (rect.top < 80 || rect.bottom > window.innerHeight) continue;
          seen.add(el);
          if (rect.width === 0 || s.visibility === "hidden" || +s.opacity < 0.95 || el.closest("[aria-hidden='true'],.sr-only,s,[data-hero-copy]")) continue;
          const fg = parse(s.color);
          const bg = bgOf(el);
          if (!fg || bg === "skip" || fg.a < 0.95) continue;
          const [L1, L2] = [lum(fg), lum(bg)].sort((a, b) => b - a);
          const ratio = (L1 + 0.05) / (L2 + 0.05);
          const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700);
          if (ratio < (large ? 3 : 4.5)) out.push(`${ratio.toFixed(2)} "${el.textContent!.trim().slice(0, 40)}"`);
        }
        }
        return [...new Set(out)];
      });
      expect(failures).toEqual([]);
    });
  }

  test("all interactive elements have accessible names", async ({ page, issues }) => {
    void issues;
    for (const path of ["/", "/shop", "/product/striped-cotton-baby-bodysuit"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const unnamed = await page.evaluate(() =>
        [...document.querySelectorAll("button, a[href], input, select, textarea, [role='radio'], [role='switch']")]
          .filter((el) => {
            const r = (el as HTMLElement).getBoundingClientRect();
            if (!r.width || el.closest("[aria-hidden='true']")) return false;
            const name = el.getAttribute("aria-label") || el.textContent?.trim() || el.getAttribute("title") || (el as HTMLInputElement).placeholder || (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent);
            return !name;
          })
          .map((el) => el.outerHTML.slice(0, 80)),
      );
      expect(unnamed, path).toEqual([]);
    }
  });
});
