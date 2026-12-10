import { describe, expect, it } from "vitest";
import { cleanDate, cleanEmail, cleanHex, cleanId, cleanImageSrc, cleanInt, cleanList, cleanMultiline, cleanPhone, cleanText, isEmail, isPhone } from "./sanitize";

describe("sanitize", () => {
  it("strips markup, script URLs, control and bidi characters", () => {
    expect(cleanText('<img src=x onerror="alert(1)">Lina<script>alert(1)</script>')).toBe("Linaalert(1)");
    expect(cleanText("javascript:alert(1)")).toBe("alert(1)");
    expect(cleanText("a\u0000b‮c​d")).toBe("abcd");
    expect(cleanText("  lots   of\n\tspace  ")).toBe("lots of space");
    expect(cleanText("x".repeat(500), 10)).toHaveLength(10);
    expect(cleanText({ toString: () => "<b>" })).toBe("");
    expect(cleanText("ملابس قطن <b>لطفل</b>")).toBe("ملابس قطن لطفل");
  });

  it("keeps paragraphs in multi-line text", () => {
    expect(cleanMultiline("Great!\r\n\r\n\r\n\r\n<i>Soft</i> fabric")).toBe("Great!\n\nSoft fabric");
  });

  it("validates contact details", () => {
    expect(cleanEmail(" Mona@Example.COM ")).toBe("mona@example.com");
    expect(isEmail("mona@example.com")).toBe(true);
    expect(isEmail("mona@<x>.com")).toBe(false);
    expect(cleanPhone("+20 (100) 123-4567<script>")).toBe("+20 (100) 123-4567");
    expect(isPhone("+20 100 123 4567")).toBe(true);
    expect(isPhone("call me")).toBe(false);
  });

  it("normalises numbers, ids, colours, dates, lists and images", () => {
    expect(cleanInt("12.7", 0, 10)).toBe(10);
    expect(cleanInt("abc", 1, 5, 3)).toBe(3);
    expect(cleanId("p_001'; DROP")).toBe("p_001DROP");
    expect(cleanHex("red")).toBe("#E6F2F0");
    expect(cleanDate("2025-13-40")).toBe("");
    expect(cleanDate("2025-09-10")).toBe("2025-09-10");
    expect(cleanList(["Music", "music", "<b>x</b>", "", "Music"])).toEqual(["Music", "music", "x"]);
    expect(cleanImageSrc("javascript:alert(1)")).toBeUndefined();
    expect(cleanImageSrc("data:image/svg+xml,<svg onload=alert(1)>")).toBeUndefined();
    expect(cleanImageSrc("data:image/jpeg;base64,AAAA")).toBe("data:image/jpeg;base64,AAAA");
  });
});
