import { beforeEach, describe, expect, it, vi } from "vitest";

const chat = vi.fn();
vi.mock("@/services/api", () => ({
  assistantApi: { chat: (...args: unknown[]) => chat(...args) },
  errorMessage: (e: unknown) => String(e),
}));

import { events } from "@/services/events";
import { assistantStore } from "./assistantStore";

const reply = { reply: "Here are some picks", items: [], suggestions: [], source: "local" as const };

describe("assistant history on a shared device", () => {
  beforeEach(() => {
    assistantStore.clear();
    chat.mockReset();
  });

  it.each(["auth:logout", "auth:expired"] as const)("is cleared on %s", async (type) => {
    chat.mockResolvedValue(reply);
    await assistantStore.send("Toys for Lina, 18 months", null);
    expect(assistantStore.snapshot().messages).toHaveLength(2);

    events.emit(type, {});

    expect(assistantStore.snapshot().messages).toEqual([]);
    expect(assistantStore.snapshot().pending).toBe(false);
  });

  it("drops a reply that arrives after sign-out", async () => {
    let answer!: (value: typeof reply) => void;
    chat.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const sending = assistantStore.send("Toys for Lina, 18 months", null);

    events.emit("auth:logout", {});
    answer(reply);
    await sending;

    expect(assistantStore.snapshot().messages).toEqual([]);
  });
});
