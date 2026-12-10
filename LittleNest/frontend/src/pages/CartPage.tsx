import { ArrowRight, ShoppingBag } from "lucide-react";
import { paths } from "@/app/paths";
import { CartLines } from "@/components/cart/CartLines";
import { OrderSummary } from "@/components/cart/OrderSummary";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState, Skeleton } from "@/components/ui/Primitives";
import { useCart } from "@/context/CartContext";

export default function CartPage() {
  const { lines, items, isHydrating, packages } = useCart();

  return (
    <div className="ln-container py-8 sm:py-10">
      <h1 className="mb-2 text-4xl sm:text-5xl">Your cart</h1>
      {lines.length > 0 && (
        <p className="mb-6 text-ink-soft">
          {packages.length > 1 ? `${packages.length} packages from ${packages.length} sellers, one checkout.` : "Ships as a single package."}
        </p>
      )}
      {isHydrating && lines.length === 0 && items.length > 0 ? (
        <Skeleton className="h-48 w-full" />
      ) : lines.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="size-7" />}
          title="Your cart is empty"
          body="Add something lovely for your little one."
          action={
            <ButtonLink to={paths.shop}>Browse the shop</ButtonLink>
          }
        />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <CartLines />
          <OrderSummary
            cta={
              <ButtonLink to={paths.checkout} size="lg" block className="mt-1" data-testid="to-checkout">
                Proceed to checkout <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
            }
          />
        </div>
      )}
    </div>
  );
}
