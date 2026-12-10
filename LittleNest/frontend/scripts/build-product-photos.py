"""
Builds the catalog's product photos from Wikimedia Commons.

  python3 scripts/build-product-photos.py

Reads scripts/product-photos.json, downloads each chosen photo through the
public Commons thumbnail service, and writes per product + color:

  public/images/products/<product-slug>/<color-slug>-photo.jpg     (main view)
  public/images/products/<product-slug>/<color-slug>-view2.jpg     (a different real photo, when one exists)
  src/data/photoManifest.json                                      (which views exist, read by the app)
  src/data/photoCredits.json                                       (author, license, source; shown on /photo-credits)

Color variants use a real photo of that color where one exists ("file").
When only one good photo exists, "recolor_from" + "hex" re-tints the garment
in that photo (background and skin tones are left alone) so each swatch shows
a matching image. Every such variant is marked "recolored" in the credits.
"""
import colorsys, io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

import numpy as np
from PIL import Image, ImageFilter, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "images", "products")
UA = {"User-Agent": "LittleNestCatalogBuilder/1.0 (product photo sourcing; demo storefront)"}
API = "https://commons.wikimedia.org/w/api.php"
CACHE = os.path.join(ROOT, "scripts", ".photo-cache")


def slugify(s):
    return re.sub(r"^-+|-+$", "", re.sub(r"[^a-z0-9]+", "-", s.lower().replace("&", "and")))


def fetch(url, tries=6):  # polite pacing; Commons rate-limits shared cloud IPs
    for k in range(tries):
        try:
            time.sleep(2.0)
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429 or k == tries - 1:
                raise
            time.sleep(min(60, int(e.headers.get("Retry-After") or 0) or 6 * (k + 1)))


def commons_info(title, width=960):
    q = urllib.parse.urlencode({"action": "query", "titles": title, "prop": "imageinfo", "iiprop": "url|size|extmetadata",
                                "iiurlwidth": width, "format": "json", "formatversion": 2})
    page = json.loads(fetch(f"{API}?{q}"))["query"]["pages"][0]
    ii = page["imageinfo"][0]
    md = ii.get("extmetadata", {})
    strip = lambda v: re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", v or "")).strip()
    return {
        # Originals smaller than the requested width are fetched as-is (a larger "thumbnail" is a non-standard request).
        "thumb": (ii["url"] if ii.get("width", 0) <= width else ii["thumburl"].replace("https://thumb.wikimedia.org/", "https://upload.wikimedia.org/")).split("?")[0],
        "source": ii["descriptionurl"],
        "author": strip(md.get("Artist", {}).get("value"))[:120] or "Unknown",
        "license": strip(md.get("LicenseShortName", {}).get("value")),
        "licenseUrl": md.get("LicenseUrl", {}).get("value", ""),
    }


OFFLINE = "--offline" in sys.argv


def load(title):
    """Returns (image, credit info) or (None, None) when offline and not cached yet."""
    os.makedirs(CACHE, exist_ok=True)
    key = re.sub(r"[^A-Za-z0-9._-]+", "_", title)[:150]
    meta_p, img_p = os.path.join(CACHE, key + ".json"), os.path.join(CACHE, key + ".img")
    if not os.path.exists(meta_p) or not os.path.exists(img_p):
        if OFFLINE:
            return None, None
        if title.startswith("pexels:"):
            # Pexels licence: free commercial use, no attribution required. Public CDN, no API key needed.
            pid = title.split(":", 1)[1]
            data = fetch(f"https://images.pexels.com/photos/{pid}/pexels-photo-{pid}.jpeg?auto=compress&cs=tinysrgb&w=1400")
            Image.open(io.BytesIO(data)).verify()
            open(img_p, "wb").write(data)
            json.dump({"thumb": "", "source": f"https://www.pexels.com/photo/{pid}/", "author": "Pexels", "license": "Pexels License", "licenseUrl": "https://www.pexels.com/license/"}, open(meta_p, "w"))
            img = ImageOps.exif_transpose(Image.open(img_p)).convert("RGB")
            return img, json.load(open(meta_p))
        info = commons_info(title)
        open(img_p, "wb").write(fetch(info["thumb"]))
        json.dump(info, open(meta_p, "w"))
    img = ImageOps.exif_transpose(Image.open(img_p)).convert("RGB")
    return img, json.load(open(meta_p))


def recolor(img, hex_color, min_sat=0.16, source_hue=None, hue_range=40):
    """Re-tint saturated garment pixels to hex_color, keeping the photo's light and shadow."""
    a = np.asarray(img).astype(np.float32) / 255.0
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1)
    v = mx
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    # Hue of each pixel, to leave skin tones (orange, 10–45°) untouched.
    h = np.zeros_like(mx)
    d = np.maximum(mx - mn, 1e-6)
    h = np.where(mx == r, ((g - b) / d) % 6, h)
    h = np.where(mx == g, (b - r) / d + 2, h)
    h = np.where(mx == b, (r - g) / d + 4, h)
    h = h * 60
    # The garment's dominant hue: the most common hue among saturated pixels.
    sat = (s > min_sat) & (v > 0.12)
    hist, edges = np.histogram(h[sat], bins=36, range=(0, 360))
    # Use the garment hue given in the spec when the background is more colorful than the item.
    peak = source_hue if source_hue is not None else (edges[hist.argmax()] + 5) % 360
    dist = np.minimum(np.abs(h - peak), 360 - np.abs(h - peak))
    mask = sat & (dist < hue_range)
    m = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.5))
    m = np.asarray(m).astype(np.float32)[..., None] / 255.0

    tr, tg, tb = (int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    th, ts, tv = colorsys.rgb_to_hsv(tr, tg, tb)
    ref_v = np.median(v[mask]) if mask.any() else 0.6
    ref_s = np.median(s[mask]) if mask.any() else 0.5
    nv = np.clip(v * (tv / max(ref_v, 1e-3)), 0, 1)
    ns = np.clip(s * (ts / max(ref_s, 1e-3)), 0, 1)
    # HSV → RGB with the target hue.
    hh = (th * 6) % 6
    i = np.floor(hh)
    f = hh - i
    p, q, t = nv * (1 - ns), nv * (1 - ns * f), nv * (1 - ns * (1 - f))
    i = int(i)
    rgb = [(nv, t, p), (q, nv, p), (p, nv, t), (p, q, nv), (t, p, nv), (nv, p, q)][i % 6]
    new = np.stack(rgb, -1)
    out = a * (1 - m) + new * m
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))


def padded(img, size=1100):
    """Fit the whole crop inside a square on the site's cream background."""
    return ImageOps.pad(img, (size, size), Image.LANCZOS, color=(245, 242, 236))  # LittleNest cream


def framed(img, crop=None, size=1100):
    """Square product frame: optional crop box (fractions l,t,r,b), then center-cover to a square."""
    if crop:
        w, h = img.size
        img = img.crop((int(crop[0] * w), int(crop[1] * h), int(crop[2] * w), int(crop[3] * h)))
    return ImageOps.fit(img, (size, size), Image.LANCZOS, centering=(0.5, 0.5))


def closeup(img, focus=(0.5, 0.5), zoom=1.8, size=1100):
    w, h = img.size
    cw, ch = w / zoom, h / zoom
    cx, cy = focus[0] * w, focus[1] * h
    l, t = min(max(0, cx - cw / 2), w - cw), min(max(0, cy - ch / 2), h - ch)
    return img.crop((int(l), int(t), int(l + cw), int(t + ch))).resize((size, size), Image.LANCZOS)


FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
FONT_SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def placeholder(name, hex_color, size=1100):
    """Clean branded stand-in used until the real photo is added (no broken image paths)."""
    from PIL import ImageDraw, ImageFont
    base = tuple(int(hex_color[i:i + 2], 16) for i in (1, 3, 5))
    tint = lambda c, t: tuple(int(v + (255 - v) * t) for v in c)
    img = Image.new("RGB", (size, size), tint(base, 0.86))
    d = ImageDraw.Draw(img)
    d.ellipse((-220, -260, 640, 600), fill=tint(base, 0.92))
    d.ellipse((560, 620, 1320, 1380), fill=tint(base, 0.74))
    d.rounded_rectangle((330, 300, 770, 740), radius=90, fill=tint(base, 0.55))
    d.ellipse((470, 440, 630, 600), fill=(255, 255, 255))
    try:
        f1, f2 = ImageFont.truetype(FONT, 54), ImageFont.truetype(FONT_SANS, 34)
    except OSError:
        f1 = f2 = ImageFont.load_default()
    ink = (47, 59, 56)
    words, lines, cur = name.split(), [], ""
    for w in words:
        if d.textlength(f"{cur} {w}".strip(), font=f1) > 900:
            lines.append(cur); cur = w
        else:
            cur = f"{cur} {w}".strip()
    lines.append(cur)
    y = 800
    for ln in lines[:2]:
        d.text(((size - d.textlength(ln, font=f1)) / 2, y), ln, font=f1, fill=ink); y += 66
    note = "Photo coming soon"
    d.text(((size - d.textlength(note, font=f2)) / 2, y + 14), note, font=f2, fill=(91, 103, 99))
    return img


def render(entry, img):
    """Apply a spec entry's crop / recolor / framing to a source image."""
    if entry.get("crop"):
        w, h = img.size
        c = entry["crop"]
        img = img.crop((int(c[0] * w), int(c[1] * h), int(c[2] * w), int(c[3] * h)))
    if "recolor_from" in entry:
        img = recolor(img, entry["hex"], source_hue=entry.get("source_hue"), hue_range=entry.get("hue_range", 40))
    return padded(img) if entry.get("pad") else framed(img)


def main():
    """
    Each colour has a main photo and, optionally, "views": extra entries that are
    genuinely different photos (another angle, a flat-lay, the product on its own).
    Nothing is ever a zoomed copy of the main photo. A manifest lists the views that
    exist, so the app never links to a missing file.
    """
    spec = json.load(open(os.path.join(ROOT, "scripts", "product-photos.json")))
    hexes = product_hexes()
    credits, missing = {}, []
    man_path = os.path.join(ROOT, "src", "data", "photoManifest.json")
    only = {a for a in sys.argv[1:] if not a.startswith("--")}
    manifest = json.load(open(man_path)) if (only and os.path.exists(man_path)) else {}
    for slug, item in spec.items():
        if only and slug not in only:
            continue
        d = os.path.join(OUT, slug)
        os.makedirs(d, exist_ok=True)
        for f in os.listdir(d):  # clear stale views for this product
            os.remove(os.path.join(d, f))
        manifest[slug] = {}
        for color in item["colors"]:
            cs = slugify(color["name"])
            views = []
            for i, entry in enumerate([color] + color.get("views", [])):
                name = "photo" if i == 0 else f"view{i + 1}"
                title = entry.get("file") or entry["recolor_from"]
                try:
                    img, info = load(title)
                except Exception as e:  # rate limited or offline: keep going, retry on the next run
                    print("deferred", slug, color["name"], name, str(e)[:60])
                    img, info = None, None
                if img is None:
                    if i == 0:
                        ph = placeholder(item.get("display", slug.replace("-", " ").title()), hexes.get((slug, color["name"]), "#9FB29A"))
                        ph.save(os.path.join(d, f"{cs}-photo.jpg"), quality=84, optimize=True)
                        views.append(name)
                    missing.append((slug, color["name"], title))
                    continue
                render(entry, img).save(os.path.join(d, f"{cs}-{name}.jpg"), quality=84, optimize=True, progressive=True)
                views.append(name)
                if info["license"] != "Pexels License":
                    credits.setdefault(slug, []).append({
                        "color": color["name"], "view": name, "author": info["author"], "license": info["license"],
                        "licenseUrl": info["licenseUrl"], "source": info["source"], "recolored": "recolor_from" in entry,
                    })
            manifest[slug][cs] = views
            print("ok", slug, color["name"], views)
    json.dump([{"product": a, "color": b, "commonsFile": c} for a, b, c in missing],
              open(os.path.join(ROOT, "scripts", "missing-photos.json"), "w"), indent=1, ensure_ascii=False)
    print(f"{sum(len(v) for v in credits.values())} real photos, {len(missing)} missing")
    json.dump(manifest, open(man_path, "w"), indent=1, ensure_ascii=False)
    path = os.path.join(ROOT, "src", "data", "photoCredits.json")
    existing = json.load(open(path)) if (only and os.path.exists(path)) else {}
    existing.update(credits)
    json.dump(existing, open(path, "w"), indent=1, ensure_ascii=False)


def product_hexes():
    """(product-slug, color name) -> hex, read from src/data/products.ts for placeholder tints and names."""
    src = open(os.path.join(ROOT, "src", "data", "products.ts"), encoding="utf-8").read()
    out = {}
    for block in src.split("  {\n    n: ")[1:]:
        m = re.search(r'name: "([^"]+)"', block)
        if not m:
            continue
        slug = slugify(m.group(1))
        for cname, chex in re.findall(r'\["([^"]+)", "(#[0-9A-Fa-f]{6})"', block):
            out[(slug, cname)] = chex
    return out


if __name__ == "__main__":
    main()
