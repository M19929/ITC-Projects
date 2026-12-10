import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { GitCompareArrows, Heart, ShoppingBag } from "lucide-react";
import { paths } from "@/app/paths";
import { ChildFit, ChildPicker } from "@/components/family/FamilyBits";
import { ProductCard, ProductCardSkeleton } from "@/components/product/ProductCard";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState, ErrorState, SectionHeading } from "@/components/ui/Primitives";
import { useAuth } from "@/context/AuthContext";
import { useShortlist } from "@/context/ShortlistContext";
import { useAsync } from "@/hooks/useAsync";
import { productsApi } from "@/services/api";
import { pluralize } from "@/utils/format";

export default function WishlistPage() {
  const { wishlist, setCompare } = useShortlist();
  const { user } = useAuth();
  const navigate = useNavigate();
  // Keep already-loaded cards when an item is removed; only fetch when ids are added.
  const { data, error, isLoading, reload } = useAsync((signal) => productsApi.byIds(wishlist, signal), [wishlist.join(",")]);
  const items = wishlist.map((id) => data?.find((p) => p.id === id)).filter((p) => p !== undefined);

  return (
    <div className="ln-container py-8 sm:py-12">
      <SectionHeading
        level={1}
        eyebrow="Saved for later"
        title={
          <span className="inline-flex items-center gap-3">
            My wishlist <Heart className="size-7 text-blush-ink" fill="#F8DCE6" aria-hidden />
          </span>
        }
        action={<ChildPicker />}
      />

      {wishlist.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <p className="text-sm font-semibold text-ink-soft" data-testid="wishlist-summary">
            {pluralize(wishlist.length, "saved item")}
            {!user && " · sign in to keep them on every device"}
          </p>
          {wishlist.length >= 2 && (
            <Button
              size="sm"
              variant="secondary"
              icon={<GitCompareArrows className="size-4" />}
              onClick={() => {
                setCompare(wishlist.slice(0, 3));
                navigate(paths.compare);
              }}
            >
              Compare {wishlist.length > 3 ? "top 3" : "these"}
            </Button>
          )}
        </div>
      )}

      {wishlist.length === 0 ? (
        <EmptyState
          icon={<Heart className="size-7" />}
          title="Your wishlist is empty"
          body="Tap the heart on any product to save it here, then compare or add it to your cart when you're ready."
          action={
            <ButtonLink to={paths.shop} icon={<ShoppingBag className="size-4" aria-hidden />}>
              Browse the shop
            </ButtonLink>
          }
        />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : isLoading && !items.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {wishlist.slice(0, 4).map((id) => (
            <ProductCardSkeleton key={id} />
          ))}
        </div>
      ) : (
        <motion.ul layout className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="wishlist-grid">
          <AnimatePresence initial={false} mode="popLayout">
            {items.map((p) => (
              <motion.li
                key={p.id}
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: "spring", stiffness: 300, damping: 28 }}
                className="flex flex-col gap-2"
              >
                <ProductCard product={p} />
                <ChildFit product={p} />
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>
      )}
    </div>
  );
}
