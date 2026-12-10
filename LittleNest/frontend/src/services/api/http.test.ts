import { afterEach, describe, expect, it, vi } from "vitest";
import { events } from "../events";
import { ApiError, UserError, errorMessage, request, tokenStore } from "./http";
import { normalizePage, normalizeProduct } from "./normalize";
import { clean } from "./validate";

const reply = (status: number, body: unknown, raw = false) =>
  vi.fn(async () => new Response(raw ? (body as string) : JSON.stringify(body), { status, headers: { "Content-Type": raw ? "text/html" : "application/json" } }));

afterEach(() => {
  vi.unstubAllGlobals();
  tokenStore.set(null);
});

describe("HTTP client (real-backend path)", () => {
  it("returns JSON and sends the bearer token", async () => {
    const fetch = reply(200, { ok: true });
    vi.stubGlobal("fetch", fetch);
    tokenStore.set("abc");
    await expect(request("/x")).resolves.toEqual({ ok: true });
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer abc");
  });

  it("keeps 4xx problem details and field errors", async () => {
    vi.stubGlobal("fetch", reply(422, { title: "Please check the fields.", errors: { email: ["Invalid"] }, code: "validation" }));
    const err = (await request("/x").catch((e) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(422);
    expect(err.fieldErrors).toEqual({ email: ["Invalid"] });
    expect(errorMessage(err)).toBe("Please check the fields.");
  });

  it("never shows 5xx details (they can contain stack traces)", async () => {
    vi.stubGlobal("fetch", reply(500, { title: "NullReferenceException at Orders.cs:42", detail: "   at Foo.Bar()" }));
    const err = await request("/x").catch((e) => e);
    expect(errorMessage(err)).toBe("Something went wrong on our side. Please try again in a moment.");
    expect((err as ApiError).message).not.toMatch(/Exception|Orders\.cs/);
  });

  it("handles HTML/non-JSON responses and network failures", async () => {
    vi.stubGlobal("fetch", reply(200, "<html>proxy page</html>", true));
    expect(((await request("/x").catch((e) => e)) as ApiError).code).toBe("bad_json");
    vi.stubGlobal("fetch", reply(502, "<html>Bad gateway</html>", true));
    expect(((await request("/x").catch((e) => e)) as ApiError).status).toBe(502);
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    expect(errorMessage(await request("/x").catch((e) => e))).toBe("Can't reach the server. Check your connection.");
  });

  it("announces an expired session on 401 when signed in", async () => {
    vi.stubGlobal("fetch", reply(401, { title: "Token expired" }));
    tokenStore.set("old");
    const seen = vi.fn();
    const off = events.on("auth:expired", seen);
    await request("/me").catch(() => undefined);
    off();
    expect(seen).toHaveBeenCalledOnce();
  });

  it("only shows messages written for people", () => {
    expect(errorMessage(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe("Something went wrong. Please try again.");
    expect(errorMessage(new UserError("That image is larger than 12 MB."))).toBe("That image is larger than 12 MB.");
  });
});

describe("normalisers and request cleaners", () => {
  it("fills safe defaults for incomplete products", () => {
    const p = normalizeProduct({ id: "p_x", slug: "x", name: "X" });
    expect(p.colors).toHaveLength(1);
    expect(p.colors[0].images).toEqual([]);
    expect(p.materials).toEqual([]);
    expect(normalizePage(undefined)).toEqual({ items: [], total: 0, page: 1, pageSize: 1 });
  });

  it("cleans outgoing payloads", () => {
    expect(clean.productQuery({ q: "<b>hat</b>", categoryId: "evil" as never, sort: "drop" as never, pageSize: 10_000 })).toMatchObject({ q: "hat", categoryId: "clothing", sort: "featured", pageSize: 500 });
    expect(clean.review({ rating: 9, title: "<i>t</i>", body: "ok <script>x</script> fine" })).toMatchObject({ rating: 5, title: "t", body: "ok x fine" });
    expect(clean.order({ addressId: "a_1", paymentMethod: "bitcoin" as never, items: [{ productId: "p_1", colorId: "c", size: "", quantity: 999 }], cardLast4: "12ab" })).toMatchObject({
      paymentMethod: "cod",
      items: [{ quantity: 20 }],
      cardLast4: undefined,
    });
    expect(clean.ids(["p_1", "p_1", "../../etc"])).toEqual(["p_1", "etc"]);
  });
});
