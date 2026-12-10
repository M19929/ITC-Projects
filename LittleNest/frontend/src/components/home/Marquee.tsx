import { Heart, Leaf, ShieldCheck, Sparkles, Star } from "lucide-react";

const ITEMS = [
  { icon: Leaf, text: "Natural, breathable materials" },
  { icon: ShieldCheck, text: "Clear age & safety guidance" },
  { icon: Sparkles, text: "For happy development" },
  { icon: Heart, text: "Verified local brands" },
];

/** Infinite ticker. Pure CSS (transform only); pauses on hover and stops with reduced motion. */
export function Marquee() {
  const row = (hidden: boolean) => (
    <div className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {ITEMS.concat(ITEMS).map((it, i) => (
        <span key={i} className="inline-flex items-center gap-3 whitespace-nowrap px-6 text-sm font-bold uppercase tracking-[0.18em] text-navy">
          <Star className="size-4 fill-[#C9B6E4] text-[#A98BD0]" aria-hidden />
          <it.icon className="size-4 text-brand" aria-hidden />
          {it.text}
        </span>
      ))}
    </div>
  );
  return (
    <div className="group overflow-hidden border-y border-[#E3D9F0] bg-paper py-4">
      <div className="flex w-max animate-marquee group-hover:[animation-play-state:paused] motion-reduce:animate-none">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
