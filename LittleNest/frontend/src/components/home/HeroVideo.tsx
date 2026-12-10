import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { ArrowDown, Pause, Play, ShieldCheck, ShoppingBag, Store, Truck } from "lucide-react";
import { paths } from "@/app/paths";
import { usePrefersReducedMotion } from "@/hooks/useMediaQuery";
import { asset } from "@/utils/asset";
import Magnet from "../reactbits/Magnet";
import SplitText from "../reactbits/SplitText";

gsap.registerPlugin(useGSAP);

/** Your brand film. Replace public/videos/hero.mp4 to change it; nothing is drawn over the footage. */
export const HERO_VIDEO_SRC = asset("/videos/hero.mp4");
const HERO_POSTER = asset("/images/hero-poster.svg");

/** Full-bleed, unobstructed hero video. Only a small pause control sits in the corner (WCAG 2.2.2). */
export function HeroVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = usePrefersReducedMotion();
  const [playing, setPlaying] = useState(!reduced);

  useEffect(() => {
    if (reduced && video.current) {
      video.current.pause();
      setPlaying(false);
    }
  }, [reduced]);

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => undefined);
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  return (
    // Edge-to-edge (full viewport width, no side margins or framing) and a little taller than 16:9,
    // capped at the screen height below the header.
    <section
      className="relative h-[clamp(340px,62vw,calc(100svh-var(--ln-header-h)))] w-full overflow-hidden bg-[#F5F2EC]"
      aria-label="LittleNest brand video"
    >
      <video
        ref={video}
        src={HERO_VIDEO_SRC}
        poster={HERO_POSTER}
        autoPlay={!reduced}
        loop
        muted
        playsInline
        preload="metadata"
        width={1920}
        height={1080}
        aria-hidden
        // Covers the full width. The video is drawn taller than the box and pinned to the bottom,
        // so the top band of the film (the "Baby Store" label) is always cropped out of view.
        className="absolute inset-x-0 bottom-0 block h-[115%] w-full object-cover object-bottom"
        data-testid="hero-video"
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause background video" : "Play background video"}
        className="absolute bottom-3 left-3 inline-flex size-9 items-center justify-center rounded-full bg-white/70 text-ink opacity-80 shadow-soft transition-opacity hover:opacity-100 sm:bottom-4 sm:left-4"
      >
        {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
      </button>
    </section>
  );
}

const PROMISES = [
  { icon: ShieldCheck, label: "Age-checked picks" },
  { icon: Store, label: "Verified local brands" },
  { icon: Truck, label: "One checkout, every seller" },
];

/** The brand message and main calls to action, placed right below the video. */
export function HeroIntro() {
  const root = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-intro-item]", { y: 24, opacity: 0, duration: 0.8, ease: "power3.out", stagger: 0.09, delay: 0.15, clearProps: "transform,opacity" });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="relative border-b border-line bg-paper" aria-labelledby="hero-title">
      <div className="ln-container grid items-center gap-5 py-7 sm:gap-7 sm:py-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12">
        <div>
          <p data-intro-item className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-brand-ink">
            Curated for little ones · 0–12 years
          </p>
          <SplitText
            text="Thoughtful things for little ones"
            tag="h1"
            className="font-display text-[2.3rem] leading-[1.05] text-ink sm:text-[3.4rem]"
            splitType="words"
            effect="rise"
            trigger="load"
            delay={70}
            duration={1}
            mask
            textAlign="left"
          />
        </div>
        <div className="flex flex-col gap-5">
          <p data-intro-item className="max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">
            Soft clothes, safe feeding essentials and brain-building toys from verified local brands, with clear age guidance on every item. Pay once; each seller ships their own package.
          </p>
          <div data-intro-item className="flex flex-wrap items-center gap-3">
            <Magnet padding={50} magnetStrength={4} disabled={reduced}>
              <Link
                to={paths.shop}
                className="inline-flex h-14 items-center gap-2.5 rounded-full bg-brand px-8 text-base font-semibold text-white shadow-clay transition-colors hover:bg-brand-hover"
                data-testid="hero-shop-now"
              >
                <ShoppingBag className="size-5" aria-hidden />
                Shop now
              </Link>
            </Magnet>
            <a
              href="#shop-by-age"
              className="inline-flex h-14 items-center gap-2 rounded-full border border-line bg-paper px-7 text-base font-semibold text-brand transition-colors hover:border-brand/40 hover:bg-brand-mist"
            >
              Shop by age <ArrowDown className="size-4" aria-hidden />
            </a>
          </div>
          <ul data-intro-item className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-ink-soft">
            {PROMISES.map(({ icon: Icon, label }) => (
              <li key={label} className="inline-flex items-center gap-1.5">
                <Icon className="size-4 text-brand" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
