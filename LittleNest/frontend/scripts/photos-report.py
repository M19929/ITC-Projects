"""Writes PHOTOS.md: every product photo, its source and licence, and anything still on a placeholder.

  python3 scripts/photos-report.py
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
credits = json.load(open(os.path.join(ROOT, "src", "data", "photoCredits.json")))
spec = json.load(open(os.path.join(ROOT, "scripts", "product-photos.json")))
src = open(os.path.join(ROOT, "src", "data", "products.ts"), encoding="utf-8").read()
slug = lambda s: re.sub(r"^-+|-+$", "", re.sub(r"[^a-z0-9]+", "-", s.lower().replace("&", "and")))

order, age = [], {}
for blk in src.split("  {\n    n: ")[1:]:
    name = re.search(r'name: "([^"]+)"', blk).group(1)
    order.append(slug(name))
    age[slug(name)] = re.search(r'ageGroupId: "([^"]+)"', blk).group(1)

groups = {"0-12m": "Newborn & Baby (0–12m)", "2-4y": "Toddlers (2–4y)", "6-12y": "Older Kids (6–12y)"}
L = [
    "# Product photo inventory",
    "",
    "Photos come from **Wikimedia Commons** under free licences. Each product page shows the author and licence under the photo, as the licences require.",
    "",
    "- **Real photo**: the photographed item in that colour. Several colours sometimes come from one photo (for example a navy and a white tee hanging side by side), each cropped separately.",
    "- **Real photo (re-tinted)**: a real photo of the same item with only the garment's colour adjusted, used where Commons had a single colour. The product page says so.",
    "- **Placeholder**: a branded \"Photo coming soon\" tile at the final path, so nothing is broken.",
    "",
    "Files: `public/images/products/<product>/<colour>-photo.jpg` (main) and `<colour>-closeup.jpg` (close-up).",
    "",
]
real = ph = 0
for g, gname in groups.items():
    L += [f"## {gname}", "", "| Product | Colour | Status | File | Source |", "|---|---|---|---|---|"]
    for sl in order:
        if age[sl] != g:
            continue
        for c in spec[sl]["colors"]:
            cr = next((x for x in credits.get(sl, []) if x["color"] == c["name"]), None)
            f = f"`{sl}/{slug(c['name'])}-photo.jpg`"
            if cr:
                real += 1
                status = "Real photo" + (" (re-tinted)" if cr.get("recolored") else "")
                source = f"[{cr['license']}]({cr['source']}) · {cr['author'][:40]}"
            else:
                ph += 1
                status = "**Placeholder**"
                source = f"Planned: `{c.get('file') or c.get('recolor_from')}`"
            L.append(f"| {spec[sl]['display']} | {c['name']} | {status} | {f} | {source} |")
    L.append("")
L += [
    f"**Totals:** {real} colour variants with real photos, {ph} placeholder(s).",
    "",
    "## Updating photos",
    "",
    "Download anything still missing from Commons (needs access to commons.wikimedia.org and upload.wikimedia.org; Commons rate-limits, so re-run if some are deferred):",
    "",
    "```bash",
    "npm run images",
    "```",
    "",
    "Rebuild from already-downloaded photos only (no network):",
    "",
    "```bash",
    "python3 scripts/build-product-photos.py --offline",
    "```",
    "",
    "Use your own photo instead: save a JPG over the file at the same path (and its `-closeup.jpg`). No code change is needed. Then refresh this list:",
    "",
    "```bash",
    "npm run photos:report",
    "```",
    "",
]
open(os.path.join(ROOT, "PHOTOS.md"), "w").write("\n".join(L))
print(f"PHOTOS.md: {real} real, {ph} placeholder")
