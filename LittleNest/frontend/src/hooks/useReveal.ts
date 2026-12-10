import { useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/**
 * Staggered scroll reveal for every `[data-reveal]` child of the returned ref.
 * Uses ScrollTrigger.batch so long grids animate in rows as they enter.
 * Skipped entirely with reduced motion (elements are simply visible).
 */
export function useReveal<T extends HTMLElement>(deps: unknown[] = []) {
  const ref = useRef<T>(null);
  useGSAP(
    () => {
      if (!ref.current) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const items = gsap.utils.toArray<HTMLElement>("[data-reveal]", ref.current);
        if (!items.length) return;
        gsap.set(items, { opacity: 0, y: 28 });
        ScrollTrigger.batch(items, {
          start: "top 92%",
          once: true,
          onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out", stagger: 0.07, overwrite: true, clearProps: "transform" }),
        });
        // Anything already above the fold reveals immediately.
        ScrollTrigger.refresh();
        // Safety net: anything the viewport has already passed must be visible,
        // even if its trigger never fired (fast jumps, anchor links, screenshots).
        const check = () => {
          const passed = items.filter((el) => Number(gsap.getProperty(el, "opacity")) < 1 && el.getBoundingClientRect().top < window.innerHeight);
          if (passed.length) gsap.to(passed, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out", clearProps: "transform" });
        };
        const fallback = window.setInterval(check, 1200);
        return () => window.clearInterval(fallback);
      });
      return () => mm.revert();
    },
    { scope: ref, dependencies: deps, revertOnUpdate: true },
  );
  return ref;
}
