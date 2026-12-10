import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { cn } from "@/utils/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "soft";
type Size = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  block?: boolean;
}

const variants: Record<Variant, string> = {
  primary: "bg-brand text-white shadow-clay hover:bg-brand-hover",
  secondary: "bg-paper text-brand border border-line hover:border-brand/40 hover:bg-brand-mist/60",
  ghost: "bg-transparent text-brand hover:bg-brand-mist",
  danger: "bg-danger text-white hover:brightness-95",
  soft: "bg-butter text-butter-ink hover:brightness-[0.97]",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-sm gap-1.5",
  md: "h-11 px-6 text-sm gap-2",
  lg: "h-14 px-8 text-base gap-2.5",
};

export const buttonClasses = (variant: Variant = "primary", size: Size = "md", block?: boolean) =>
  cn(
    "inline-flex select-none items-center justify-center whitespace-nowrap rounded-full font-semibold transition-[background-color,border-color,transform,box-shadow,filter] duration-200 ease-soft active:scale-[0.97] disabled:opacity-55 disabled:active:scale-100",
    variants[variant],
    sizes[size],
    block && "w-full",
  );

/** A router link styled as a button (never nest a <button> inside a link). */
export function ButtonLink({ variant, size, block, icon, className, children, ...rest }: LinkProps & { variant?: Variant; size?: Size; block?: boolean; icon?: ReactNode }) {
  return (
    <Link className={cn(buttonClasses(variant, size, block), className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}

/** Pill button. Press feedback is pure CSS (transform), so it's cheap and respects reduced motion. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, icon, block, className, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonClasses(variant, size, block), className)}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "relative inline-flex size-11 items-center justify-center rounded-full text-brand transition-colors duration-200 hover:bg-brand-mist active:scale-95",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
