import { Link } from "react-router-dom";
import { paths } from "@/app/paths";
import photoCredits from "@/data/photoCredits.json";
import { PRODUCTS } from "@/data/products";

interface Credit {
  color: string;
  view?: string;
  author: string;
  license: string;
  licenseUrl?: string;
  source: string;
  recolored?: boolean;
}

/**
 * Attribution required by the Creative Commons licences of some product photos.
 * Kept on its own page so product pages stay clean. Public-domain / CC0 photos
 * need no credit and are listed only for completeness.
 */
export default function PhotoCreditsPage() {
  const credits = photoCredits as Record<string, Credit[]>;
  const rows = PRODUCTS.flatMap((p) => (credits[p.slug] ?? []).map((c) => ({ product: p, c })));
  return (
    <div className="ln-container max-w-4xl py-10">
      <h1 className="text-4xl">Photo credits</h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-soft">
        Some product photos are used under Creative Commons licences, which ask us to credit the photographer. Colours marked "colour adjusted" show a
        photo whose garment colour was changed to illustrate that option.
      </p>
      <ul className="mt-6 divide-y divide-line rounded-3xl border border-line bg-paper text-sm">
        {rows.map(({ product, c }, i) => (
          <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
            <Link to={paths.product(product.slug)} className="font-semibold text-ink hover:text-brand">
              {product.name}
              {product.colors.length > 1 && <span className="font-normal text-ink-soft"> · {c.color}</span>}
            </Link>
            <span className="text-ink-soft">
              {c.author} ·{" "}
              <a href={/^https:\/\//.test(c.source) ? c.source : undefined} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-brand">
                {c.license}
              </a>
              {c.recolored && " · colour adjusted"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
