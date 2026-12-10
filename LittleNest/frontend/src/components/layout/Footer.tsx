import { Link } from "react-router-dom";
import { Leaf, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { paths, shopWith } from "@/app/paths";
import { CATEGORIES } from "@/data/taxonomy";

const PROMISES = [
  { icon: ShieldCheck, title: "Verified sellers", body: "Every brand is reviewed before it can list." },
  { icon: Leaf, title: "Gentle materials", body: "Clear material and certification details." },
  { icon: Truck, title: "One checkout", body: "Pay once; each seller ships separately." },
  { icon: RotateCcw, title: "Easy returns", body: "14-day returns on unused items." },
];

export function Footer() {
  return (
    <footer className="mt-20 border-t border-line bg-paper">
      <div className="ln-container grid gap-6 py-10 sm:grid-cols-2 lg:grid-cols-4">
        {PROMISES.map((p) => (
          <div key={p.title} className="flex gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-mist text-brand">
              <p.icon className="size-5" aria-hidden />
            </span>
            <div>
              <p className="font-bold">{p.title}</p>
              <p className="text-sm text-ink-soft">{p.body}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="ln-container flex flex-col gap-6 py-8 text-sm md:flex-row md:items-start md:justify-between">
          <div className="max-w-xs">
            <p className="font-display text-xl tracking-[0.25em] text-navy">LITTLE NEST</p>
            <p className="mt-2 text-ink-soft">A calm, curated marketplace for baby and kids essentials from verified local brands.</p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-10 gap-y-2 sm:grid-cols-3">
            {CATEGORIES.map((c) => (
              <Link key={c.id} to={shopWith({ category: c.id })} className="text-ink-soft hover:text-brand">
                {c.name}
              </Link>
            ))}
            <Link to={paths.orders} className="text-ink-soft hover:text-brand">
              Track an order
            </Link>
            <Link to={paths.account} className="text-ink-soft hover:text-brand">
              Account
            </Link>
            <Link to={paths.wishlist} className="text-ink-soft hover:text-brand">
              Wishlist
            </Link>
            <Link to={paths.assistant} className="text-ink-soft hover:text-brand">
              AI shopping assistant
            </Link>
            <Link to={paths.sellerStore} className="text-ink-soft hover:text-brand">
              Seller centre
            </Link>
          </nav>
        </div>
        <p className="ln-container flex flex-wrap gap-x-4 pb-8 text-xs text-ink-soft">
          <span>© 2026 LittleNest. All rights reserved.</span>
          <Link to={paths.photoCredits} className="hover:text-brand">
            Photo credits
          </Link>
        </p>
      </div>
    </footer>
  );
}
