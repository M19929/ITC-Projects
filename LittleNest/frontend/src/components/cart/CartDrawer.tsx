import { useNavigate } from "react-router-dom";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { paths } from "@/app/paths";
import { useCart } from "@/context/CartContext";
import { useUI } from "@/context/UIContext";
import { money } from "@/utils/format";
import { Drawer } from "../overlay/Overlay";
import { Button } from "../ui/Button";
import { CartLines } from "./CartLines";

export function CartDrawer() {
  const { cartOpen, closeCart } = useUI();
  const { lines, totals } = useCart();
  const navigate = useNavigate();
  const go = (to: string) => {
    closeCart();
    navigate(to);
  };

  return (
    <Drawer
      open={cartOpen}
      onClose={closeCart}
      label="Shopping cart"
      title={
        <span className="inline-flex items-center gap-2">
          Your cart <span className="rounded-full bg-brand-mist px-2.5 py-0.5 font-sans text-sm font-bold text-brand">{totals.itemCount}</span>
        </span>
      }
      footer={
        lines.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex justify-between text-sm text-ink-soft">
              <span>Shipping</span>
              <span className="tabular-nums">{totals.shipping === 0 ? "Free" : money(totals.shipping)}</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-bold">Total</span>
              <span className="text-xl font-bold tabular-nums" data-testid="drawer-total">
                {money(totals.total)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="secondary" onClick={() => go(paths.cart)}>
                View cart
              </Button>
              <Button onClick={() => go(paths.checkout)} icon={<ArrowRight className="size-4" />} className="flex-row-reverse">
                Checkout
              </Button>
            </div>
          </div>
        )
      }
    >
      {lines.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 py-10 text-center">
          <div className="flex size-16 items-center justify-center rounded-full bg-brand-mist text-brand">
            <ShoppingBag className="size-7" aria-hidden />
          </div>
          <h3 className="text-2xl">Your cart is empty</h3>
          <p className="max-w-[16rem] text-sm text-ink-soft">Add something lovely for your little one.</p>
          <Button className="mt-2" onClick={() => go(paths.shop)}>
            Browse the shop
          </Button>
        </div>
      ) : (
        <CartLines compact onNavigate={closeCart} />
      )}
    </Drawer>
  );
}
