# LittleNest: kids' marketplace (storefront + account, AI, seller & admin)

React 18 + TypeScript + Vite + Tailwind. Motion by **GSAP** (ScrollTrigger, SplitText),
**Lenis** smooth scroll and **React Bits** components, plus `motion` for UI micro-interactions.
Design decisions follow the UI UX Pro Max guidelines (soft "clay" style, 4.5:1 contrast,
visible focus, reduced-motion support, 44px touch targets).

## Run it (VS Code)

1. Open the `frontend` folder in VS Code (**File → Open Folder…**).
2. Open the terminal (**Terminal → New Terminal**) and run:

```bash
npm install
```

```bash
npm run dev
```

3. Open http://localhost:5173. Requires Node.js 18.18+ (20 LTS or 22 LTS recommended). No `.env` is needed: without one the dev server uses the mock backend. (A production build, `npm run build`, needs `VITE_USE_MOCKS` set explicitly.)

By default (`VITE_USE_MOCKS=true`) no backend is needed: an in-browser mock API serves the demo
data. To run against the real Identity + Commerce services, see **Connecting the backend** below
and the [root README](../README.md).

On Windows you can double-click **`start.bat`**: it installs dependencies the first time,
opens the browser and starts the dev server.

**Demo accounts in mock mode** (Login / Register page → "Try a demo account"):

| Button | Signs in as | Lands on |
|---|---|---|
| Demo parent login | Demo Parent, with two children (Lina, 18 months; Yassin, 6 years) | Home |
| Demo seller | Hossam Ali · SmartPlay Toys | Seller centre `/seller` |
| Demo admin | Nadia Fathy | Admin dashboard `/admin` |

You can also sign in with `parent@littlenest.eg`, `seller@littlenest.eg` or
`admin@littlenest.eg` and any 8+ character password. In live mode the demo buttons are hidden;
use the accounts created by `scripts/seed-demo-catalog.mjs` (see the root README).

| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Type-check + production build to `dist/`. Requires `VITE_USE_MOCKS=false` (real backends) or `true` (demo data) to be set explicitly, so a production build never ships the mock backend by accident |
| `npm run preview` | Serve the production build |
| `npm test` | Unit tests (cart math, AI rules, input sanitising, HTTP client, API normalisers) |
| `npm run typecheck` | TypeScript, strict mode |
| `npm run test:e2e` | Playwright UI suite against the mock backend (desktop + mobile, port 5180). First time: `npx playwright install chromium` |
| `npm run test:live` | Playwright full-stack suite against the running services and database (port 5173) |
| `npm run export:catalog` | Writes `../scripts/seed/demo-catalog.json` from the demo data (input for the seed script) |
| `npm run images` | Rebuild product photos from Wikimedia Commons (see `PHOTOS.md`) |

**Hero video:** put your film at **`public/videos/hero.mp4`** (same name). The file shipped
here is a small placeholder; nothing is drawn over the video, so it plays exactly as recorded.

**Product photos:** real photos (Pexels and Wikimedia Commons). Licence credits are on the
**Photo credits** page linked in the footer; `PHOTOS.md` lists every photo file and source.

## Age bands

Every product belongs to exactly one age band, always listed youngest first:
**Newborns (0–12m) → Toddlers (1–3y) → Preschool (3–5y) → Kids (6–9y)**
(`AGE_GROUPS` in `src/data/taxonomy.ts`, `ageGroupId` on each product). The band is shown as
a coloured badge over every product photo (cards, product page, quick view), with a separate
"Small parts" badge where it applies; the product page also gives the manufacturer's exact
age range. The Home page shows a short curated showcase of baby and toddler favourites
(`SHOWCASE_IDS` in `HomeSections.tsx`); the full range is in the Shop catalog.

## What's in the app

| Area | Route | What it does |
|---|---|---|
| Storefront | `/`, `/shop`, `/product/:slug`, `/cart`, `/checkout`, `/orders`, `/account` | The 7 core pages (hero video, per-colour photos, filters, multi-seller cart and checkout) |
| Wishlist | `/wishlist` | Hearts on every card and product page; guests keep a local list that merges into the account on sign-in |
| Compare | `/compare?ids=…` | Up to 3 products side by side: price, rating, age range, fabric bars, small parts, benefits, child fit, plus an **AI summary**. A tray collects products while browsing; links are shareable |
| AI assistant | floating "Ask AI" button + `/assistant` | Chat in English or Arabic; understands age, budget, category and the selected child's interests; never suggests small parts under 3; picks can go to cart / wishlist / compare |
| Profile & children | `/profile` | Account details and child profiles; the selected child drives age warnings on product pages, quick view, wishlist, AI picks and comparisons |
| Seller centre | `/seller`, `/seller/orders` | Store profile, products (inline price/stock, add/edit drawer with photo upload and materials that must total 100 %), orders with status updates, revenue tiles and a 7-day sales chart |
| Admin | `/admin` | Overview tiles; approve/reject sellers, block users, remove/restore products, category counts, update any order's status |

Status changes made by sellers or admins show up in the shopper's **My orders** timeline.
Seller and admin pages are guarded by role; the guard offers to switch to the matching demo
account.

## Folder structure

```
src/
  app/            router (+ ProtectedRoute wrapping), lazyPage (chunk recovery + prefetch), providers, paths.ts
  pages/          Home, Shop, ProductDetails, Cart, Checkout, Orders, Auth, NotFound, PhotoCredits
    account/      WishlistPage, ComparePage, AssistantPage, ProfilePage
    seller/       SellerStorePage, ProductFormDrawer, SellerOrdersPage
    admin/        AdminPage
  components/
    layout/       Header, MenuDrawer, Footer, Toaster, AppLayout, navigation config
    overlay/      Portal, Drawer, Modal (focus trap, scroll lock, no black-bar bug)
    product/      ProductCard, QuickView, ProductGallery, ColorSwatches, SizePicker…
    cart/         CartLines (grouped by seller), OrderSummary + PromoForm, CartDrawer
    orders/       OrderCard + per-seller tracking Timeline
    home/         HeroVideo, Marquee, ShopByAge, NewArrivals, CategoryBento, TrustStats
    assistant/    AssistantChat, AssistantWidget (floating), assistantStore (shared conversation)
    compare/      CompareTray
    auth/         ProtectedRoute (role guard)
    dashboard/    DashboardShell, Field/StatTile, OrderRows
    family/       ChildPicker, ChildFit / FitList (age & safety guidance)
    reactbits/    SplitText, AnimatedContent, Magnet, CountUp (copied from React Bits)
    ui/           Button/ButtonLink, Card, Badge, Rating, Pill, Skeleton, ErrorBoundary, ProductImage (fallback)…
  context/        AuthContext, CartContext, UIContext (overlays + toasts),
                  FamilyContext (children + selected child), ShortlistContext (wishlist + compare)
  hooks/          useAsync, data hooks (useProducts, useProduct, useReviews, useOrders,
                  useAddresses), useSmoothScroll (Lenis+GSAP), useReveal, useMediaQuery…
  services/api/   config, http client, typed endpoints, validate (request cleaning),
                  normalize (response defaults), mock/ (in-browser backend)
  services/events.ts  typed event bus for integrations (analytics, webhooks relays…)
  data/           seed catalog (58 products), reviews, sellers, promos, orders, marketplace orders, addresses, photo credits
  types/          API models: Product, ColorVariant, CartItem, Order, SellerOrder, User…
  utils/          cart math, AI rules, sanitize (pure + unit-tested), formatting, storage, image, cn
scripts/          product photo builder (Wikimedia Commons download, crops, color variants)
tests/e2e/        Playwright specs
public/images/products/<product>/<color>-<photo|view2>.jpg
```

## Connecting the backend

All data goes through `src/services/api/` (pages never call `fetch`). Copy `.env.example` to
`.env.local` and set:

```bash
VITE_USE_MOCKS=false
VITE_IDENTITY_API=http://localhost:5101
VITE_COMMERCE_API=http://localhost:5102
```

`services/api/live/` maps every call to the real routes (`live/contracts.ts` holds the backend
DTOs). Features the backend does not have (promo codes, shipping fees, demo login, admin user
blocking, colour variants, guest checkout and guest reviews) are hidden by `FEATURES` in
`services/api/config.ts`. Run the dev server on port **5173**: that is the origin the services
allow through CORS. Endpoint reference: [../docs/API.md](../docs/API.md); security model:
[../docs/SECURITY.md](../docs/SECURITY.md).

## Security & reliability

- **Input hygiene:** every outgoing payload is cleaned in `services/api/validate.ts`
  (markup, control and invisible characters removed, lengths capped, enums and numbers
  checked); forms validate on the client first, with `maxLength` on every field.
  React escapes all output, and there is no `innerHTML` anywhere.
- **Route guards:** `ProtectedRoute` (in `app/router.tsx`) wraps Profile, Seller and Admin
  (and, in live mode, checkout and orders). Customers who open `/seller` get the
  "Sell on LittleNest" application; pending stores wait for an admin.
- **Session:** in live mode the JWT is kept in `sessionStorage` and the app signs out when it expires.
- **Safe errors:** `errorMessage()` only shows messages written for people; 5xx bodies,
  stack traces and raw exceptions become a friendly generic message.
- **Resilience:** lazy pages reload once if a code chunk is missing after a deploy
  (`app/lazyPage.ts`); `RouteErrorPage` replaces crash screens; `ErrorBoundary` isolates
  page sections and floating widgets; images fall back to a branded placeholder.
- **Headers:** production builds include a strict Content-Security-Policy; external links use
  `rel="noopener noreferrer"`. No secrets are stored in the code.

## How the add-ons fit the storefront

- **One theme.** Every add-on uses the storefront's Tailwind tokens, fonts, `Card`, `Button`,
  `Pill`, `Badge` and `Drawer`; the dashboard module's own CSS was not imported.
- **One state layer.** The dashboard's `AppContext` was split into the existing providers:
  user/role → `AuthContext`, children → `FamilyContext`, wishlist/compare → `ShortlistContext`,
  cart → the real `CartContext` (no stub). Products are the storefront's `Product` type.
- **One API layer.** Everything goes through `services/api/endpoints.ts`
  (`profileApi`, `childrenApi`, `wishlistApi`, `assistantApi`, `sellerApi`, `adminApi`).
- **Overlays.** The AI widget and compare tray render through `#ln-overlay-root` with
  `z-widget` (header 30 < widget 45 < backdrop 50 < drawer 51 < modal 55 < toast 60) and
  hide while a drawer or modal is open and on seller/admin pages.
- **Motion.** GSAP (`useGSAP` + `matchMedia`) for card entrances, the sales chart and AI
  insights; `motion` for layout and micro-interactions; React Bits `CountUp` and `SplitText`;
  Lenis for page scroll (scrollable panels use `data-lenis-prevent`). Everything respects
  `prefers-reduced-motion`.
