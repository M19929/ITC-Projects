import { Minus, Plus } from "lucide-react";
import type { ColorVariant } from "@/types";
import { cn } from "@/utils/cn";

const swatchBg = (c: ColorVariant) =>
  c.swatch && c.swatch.length > 1
    ? `conic-gradient(${c.swatch.map((s, i) => `${s} ${(i / c.swatch!.length) * 360}deg ${((i + 1) / c.swatch!.length) * 360}deg`).join(",")})`
    : c.hex;

/** Product-specific color picker. Each swatch is a radio so screen readers announce the color name. */
export function ColorSwatches({
  colors,
  value,
  onChange,
  size = "md",
  showLabel,
  name,
}: {
  colors: ColorVariant[];
  value: string;
  onChange: (colorId: string) => void;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
  name: string;
}) {
  // Single-variant products (most toys, bottles, kits) have nothing to choose.
  if (colors.length <= 1) return null;
  const selected = colors.find((c) => c.id === value) ?? colors[0];
  const dim = size === "lg" ? "size-10" : size === "md" ? "size-8" : "size-6";
  return (
    <div>
      {showLabel && (
        <p className="mb-2 text-sm text-ink-soft">
          Color: <span className="font-semibold text-ink">{selected.name}</span>
        </p>
      )}
      <div role="radiogroup" aria-label={`${name} colors`} className="flex flex-wrap items-center gap-2.5">
        {colors.map((c) => {
          const on = c.id === selected.id;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={c.name}
              title={c.stock === 0 ? `${c.name} (sold out)` : c.name}
              onClick={(e) => {
                e.stopPropagation();
                onChange(c.id);
              }}
              className={cn(
                "relative rounded-full p-[3px] transition-transform duration-200 ease-soft hover:scale-110",
                on ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : "ring-1 ring-line",
                c.stock === 0 && "opacity-40",
              )}
            >
              <span className={cn("block rounded-full border border-black/10", dim)} style={{ background: swatchBg(c) }} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SizePicker({ sizes, value, onChange, name }: { sizes: string[]; value: string; onChange: (s: string) => void; name: string }) {
  if (!sizes.length) return null;
  return (
    <div>
      <p className="mb-2 text-sm text-ink-soft">
        Size: <span className="font-semibold text-ink">{value || "Choose a size"}</span>
      </p>
      <div role="radiogroup" aria-label={`${name} sizes`} className="flex flex-wrap gap-2">
        {sizes.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={value === s}
            onClick={() => onChange(s)}
            className={cn(
              "min-w-[3.25rem] rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors duration-200",
              value === s ? "border-brand bg-brand text-white" : "border-line bg-paper text-ink hover:border-brand/50",
            )}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

export function QuantityStepper({
  value,
  onChange,
  max = 20,
  label,
  compact,
}: {
  value: number;
  onChange: (n: number) => void;
  max?: number;
  label: string;
  compact?: boolean;
}) {
  const btn = cn("inline-flex items-center justify-center rounded-full text-ink transition-colors hover:bg-brand-mist disabled:opacity-35", compact ? "size-8" : "size-10");
  return (
    <div className="inline-flex items-center rounded-full border border-line bg-paper p-0.5" role="group" aria-label={`Quantity for ${label}`}>
      <button type="button" className={btn} aria-label={`Decrease quantity of ${label}`} disabled={value <= 1} onClick={() => onChange(value - 1)}>
        <Minus className="size-4" aria-hidden />
      </button>
      <span className={cn("text-center font-bold tabular-nums", compact ? "w-6 text-sm" : "w-8")} aria-live="polite">
        {value}
      </span>
      <button type="button" className={btn} aria-label={`Increase quantity of ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}
