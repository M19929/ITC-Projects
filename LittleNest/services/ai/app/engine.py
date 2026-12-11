"""The assistant's reasoning: pure functions over catalog rows (no I/O, fully unit-tested).

It is a transparent rule engine, not a language model: every answer is built only from data in
LittleNestDB (prices, ages, materials, seller safety declarations, reviews). Nothing is invented.
Prices are Egyptian pounds (EGP).

A product row looks like:
  {id, name, description, price, stock, minAge, maxAge, categoryId, categoryName, storeName,
   hasSmallParts, rating, reviewCount, materials: [{name, percent}]}
"""
from __future__ import annotations

import datetime as dt
import math
import re
from typing import Any

Product = dict[str, Any]

# Category names in the database -> storefront ids (frontend src/data/taxonomy.ts).
CATEGORY_IDS = {
    "Clothing": "clothing",
    "Educational Toys": "educational-toys",
    "Baby Care": "baby-care",
    "Feeding": "feeding",
    "Shoes": "shoes",
    "School Supplies": "school-supplies",
    "Nursery & Sleep": "nursery",
    "Strollers & Travel": "travel",
}
CATEGORY_NAMES = {v: k for k, v in CATEGORY_IDS.items()}


def category_id(name: str | None) -> str:
    return CATEGORY_IDS.get(name or "", re.sub(r"[^a-z0-9]+", "-", (name or "").lower().replace("&", "and")).strip("-"))


# ───────────── formatting ─────────────

def money(amount: float, ar: bool = False) -> str:
    """EGP 1,299 · EGP 1,299.50 · ١٬٢٩٩ → we keep Latin digits in Arabic too: '1,299 جنيه'."""
    amount = float(amount or 0)
    text = f"{amount:,.0f}" if math.isclose(amount, round(amount)) else f"{amount:,.2f}"
    return f"{text} جنيه" if ar else f"EGP {text}"


def is_arabic(text: str) -> bool:
    return bool(re.search(r"[؀-ۿ]", text))


def age_in_months(dob: dt.date | str, today: dt.date | None = None) -> int:
    if isinstance(dob, str):
        dob = dt.date.fromisoformat(dob[:10])
    today = today or dt.date.today()
    months = (today.year - dob.year) * 12 + (today.month - dob.month)
    if today.day < dob.day:
        months -= 1
    return max(0, months)


def format_age(months: int | None, ar: bool = False) -> str:
    if months is None:
        return ""
    if months < 1:
        return "حديث الولادة" if ar else "newborn"
    if months < 24:
        if ar:
            return "شهر" if months == 1 else ("شهرين" if months == 2 else f"{months} شهور" if months <= 10 else f"{months} شهر")
        return f"{months} month{'s' if months != 1 else ''}"
    years, half = months // 12, months % 12 >= 6
    if ar:
        return (f"{years} سنين" if years <= 10 else f"{years} سنة") + (" ونص" if half else "")
    return f"{years}{'½' if half else ''} years"


def age_range(lo: int, hi: int) -> str:
    if hi <= 24:
        return f"{lo}–{hi}m"
    if lo % 12 == 0:
        return f"{lo // 12}–{round(hi / 12)}y"
    return f"{lo}m–{round(hi / 12)}y"


# ───────────── materials ─────────────

NATURAL = re.compile(r"cotton|wool|linen|bamboo|silk|wood|beech|maple|pine|oak|rubber|straw|cork|glass", re.I)


def cotton_share(p: Product) -> float:
    return sum(m["percent"] for m in p.get("materials", []) if re.search("cotton", m["name"], re.I))


def natural_share(p: Product) -> float:
    return sum(m["percent"] for m in p.get("materials", []) if NATURAL.search(m["name"]))


def material_label(p: Product) -> str:
    return " · ".join(f"{_pct(m['percent'])}% {m['name']}" for m in p.get("materials", []))


def _pct(v: float) -> str:
    return f"{v:.0f}" if math.isclose(v, round(v)) else f"{v:.1f}"


# ───────────── understanding a question ─────────────

AR_DIGITS = "٠١٢٣٤٥٦٧٨٩"
CATEGORY_WORDS: list[tuple[str, re.Pattern[str]]] = [
    ("educational-toys", re.compile(r"\b(toys?|educational|learning|puzzles?|blocks?|montessori|stack\w*|play|games?|sensory|stem|science)\b|لعب|ألعاب|العاب|تعليمي|بازل|مكعبات")),
    ("clothing", re.compile(r"\b(cloth\w*|shirts?|tees?|t-shirts?|hoodies?|dress\w*|pyjamas?|pajamas?|jackets?|outfits?|wear|jumpers?|sweaters?|bodysuits?|hats?|raincoats?)\b|ملابس|هدوم|تيشيرت|فستان|بيجام|جاكيت|لبس")),
    ("shoes", re.compile(r"\b(shoes?|sneakers?|boots?|trainers?|walkers?)\b|حذاء|جزم|كوتشي|شوز")),
    ("school-supplies", re.compile(r"\b(school|backpacks?|bags?|lunch|crayons?|stationery|drawing)\b|مدرس|شنط|ألوان|الوان")),
    ("feeding", re.compile(r"\b(feed\w*|bottles?|cups?|plates?|bibs?|bowls?|weaning|sippy|tableware)\b|رضاع|تغذي|أكل|اكل|ببرون|طبق")),
    ("baby-care", re.compile(r"\b(bath\w*|lotion|skin\w*|thermometer|brush|hygiene|teeth\w*|teether|pacifier|dummy)\b|عناي|حمام|استحمام|كريم|بشر|ترمومتر|سنان")),
    ("nursery", re.compile(r"\b(sleep\w*|nursery|crib|cot|bassinet|night ?light|blankets?|bedtime|swaddle)\b|نوم|سرير|بطاني")),
    ("travel", re.compile(r"\b(strollers?|pram|pushchair|car ?seat|booster|carrier|travel|high ?chair)\b|عربي|عربة|كرسي|سفر|حمال")),
]
STOP = set(("a an the for my our of to and or with in on is are it some any me i we can you please recommend need want find "
            "show looking under below less than old year years month months gift baby kid kids child children egp le "
            "pounds pound safe safety fabric material materials cotton age suitable").split())
SAFETY_WORDS = re.compile(r"\b(safe|safety|hazard|choking|small parts?)\b|امان|أمان|آمن|سلامة|خطر|تحذير|قطع صغيرة")
FABRIC_WORDS = re.compile(r"\b(fabric|materials?|cotton|organic)\b|قماش|خامة|خامات|قطن")


def _normalise(text: str) -> str:
    # Arabic-Indic digits -> 0-9, Arabic decimal separator "٫" -> ".", Arabic thousands separator "٬" -> ",".
    return (re.sub(r"[٠-٩]", lambda m: str(AR_DIGITS.index(m.group(0))), text)
            .replace("٫", ".").replace("٬", ",").lower())


# Budget parsing. A number is only a budget when a currency is next to it ("under EGP 500", "500 جنيه")
# or the message talks about price ("budget", "price", "سعر"...): "toys for kids under 3" is an age, not EGP 3.
_NUMBER = r"(\d[\d,]*(?:\.\d+)?)(?!\d|[.,]\d)"
# A lone "ج" is the currency only when it is not the start of a word (جاكيت = jacket).
_CURRENCY = r"(?:\begp\b|\bl\.e\.?|\ble\b|e£|£|\bpounds?\b|جنيه(?:ات)?|ج\.م|ج(?![؀-ۿ]))"
_LIMIT = r"(?:under|below|less than|max(?:imum)?|up to|cheaper than|within|أقل من|اقل من|لحد|حتى|في حدود|بحد أقصى)"
_NOT_AGE = (r"(?!\s*-?\s*(?:months?|mos?\b|month-old|years?|yrs?|y\.?o\b|year-old|"
            r"شهر|شهور|أشهر|اشهر|سنة|سنه|سنين|سنوات|عام|اعوام|أعوام))")
_PRICE_WORDS = re.compile(r"\b(budget|price[sd]?|cost\w*|spend\w*|cheap\w*|afford\w*)\b|ميزاني|سعر|أسعار|اسعار|تكلف|ثمن")
_BUDGET_WITH_CURRENCY = [
    re.compile(rf"{_LIMIT}\s*{_CURRENCY}\s*{_NUMBER}"),
    re.compile(rf"{_LIMIT}\s*{_NUMBER}\s*{_CURRENCY}"),
    re.compile(rf"{_CURRENCY}\s*{_NUMBER}"),
    re.compile(rf"{_NUMBER}\s*{_CURRENCY}"),
]
_BUDGET_WITH_PRICE_WORD = [
    re.compile(rf"{_LIMIT}\s*{_NUMBER}{_NOT_AGE}"),
    re.compile(rf"(?:budget|ميزاني\w*)\D{{0,12}}?{_NUMBER}{_NOT_AGE}"),
]


def _budget(q: str) -> float | None:
    patterns = _BUDGET_WITH_CURRENCY + (_BUDGET_WITH_PRICE_WORD if _PRICE_WORDS.search(q) else [])
    for rx in patterns:
        m = rx.search(q)
        if m:
            return float(m.group(1).replace(",", ""))
    return None


def understand(message: str) -> dict[str, Any]:
    q = _normalise(message)
    age: int | None = None
    months = re.search(r"(\d+)\s*-?\s*(?:months?|mos?\b|month-old|شهر|شهور|أشهر|اشهر)", q)
    years = re.search(r"(\d+(?:\.\d+)?)\s*-?\s*(?:years?|yrs?|y\.?o\b|year-old|سنة|سنه|سنين|سنوات|عام|اعوام|أعوام)", q)
    if months:
        age = int(months.group(1))
    elif years:
        age = round(float(years.group(1)) * 12)
    elif re.search(r"سنتين|عامين", q):
        age = 24
    elif re.search(r"شهرين", q):
        age = 2
    elif re.search(r"\bnewborn\b|مولود|حديث الولادة", q):
        age = 0
    elif re.search(r"\btoddler\b", q):
        age = 30

    budget = _budget(q)

    categories = [cid for cid, rx in CATEGORY_WORDS if rx.search(q)]
    keywords = [w for w in re.findall(r"[a-z]{3,}", q) if w not in STOP]
    return {
        "ageMonths": age, "budget": budget, "categories": categories, "keywords": keywords,
        "gift": bool(re.search(r"\bgift|present\b|هدي", q)),
        "safety": bool(SAFETY_WORDS.search(q)), "fabric": bool(FABRIC_WORDS.search(q)),
    }


# ───────────── fit for a child ─────────────

def fit(product: Product, age: int | None, name: str, ar: bool = False) -> tuple[str, list[str]]:
    """(status, reasons) using the shared SuitabilityStatus vocabulary:
    Suitable | PartiallySuitable | NotSuitable."""
    if age is None:
        return "PartiallySuitable", ["No date of birth to check against." if not ar else "مفيش تاريخ ميلاد نقارن بيه."]
    lo, hi = product.get("minAge"), product.get("maxAge")
    who = format_age(age, ar)
    reasons: list[str] = []
    status = "Suitable"
    if product.get("hasSmallParts") and age < 36:
        status = "NotSuitable"
        reasons.append(f"فيه قطع صغيرة: مش آمن تحت 3 سنين. {name} عنده {who}." if ar
                       else f"Small parts: not safe under 3. {name} is {who}.")
    if lo is not None and age < lo:
        status = "NotSuitable"
        reasons.append(f"معمول لسن {age_range(lo, hi or lo)}، و{name} عنده {who}." if ar
                       else f"Made for ages {age_range(lo, hi or lo)}. {name} is {who}.")
    elif hi is not None and age > hi:
        if status == "Suitable":
            status = "PartiallySuitable"
        reasons.append(f"معمول لأطفال أصغر ({age_range(lo or 0, hi)}). {name} عنده {who}." if ar
                       else f"Made for younger children ({age_range(lo or 0, hi)}). {name} is {who}.")
    if status == "Suitable":
        reasons.append(f"مناسب لعمر {name} ({who})، داخل نطاق {age_range(lo or 0, hi or 0)}." if ar
                       else f"A good fit for {name} ({who}): made for {age_range(lo or 0, hi or 0)}.")
    return status, reasons


# ───────────── recommendations ─────────────

def _score(p: Product, interests: list[str], keywords: list[str]) -> tuple[float, list[str], list[str]]:
    text = " ".join([p["name"], p.get("description") or "", p.get("categoryName") or ""]).lower()
    # "bath time" matches a bathtub, "stacking" matches stacking cups: any word of 4+ letters counts.
    interest_hits = [i for i in interests if i and any(w.rstrip("s") in text for w in re.findall(r"\w{4,}", i))]
    keyword_hits = [k for k in keywords if k.rstrip("s") in text]
    score = (p.get("rating") or 0) / 5 + min(p.get("reviewCount") or 0, 400) / 2000
    score += 2 * len(interest_hits) + 0.8 * len(keyword_hits)
    return score, interest_hits, keyword_hits


def recommend(message: str, products: list[Product], child: dict[str, Any] | None = None, limit: int = 4) -> dict[str, Any]:
    ar = is_arabic(message)
    u = understand(message)
    child_age = age_in_months(child["dob"]) if child else None
    age = u["ageMonths"] if u["ageMonths"] is not None else child_age
    using_child = u["ageMonths"] is None and child is not None
    interests = [i.lower() for i in (child or {}).get("interests", [])]
    has_criteria = age is not None or u["budget"] is not None or bool(u["categories"]) or bool(u["keywords"])

    scored: list[dict[str, Any]] = []
    for p in products:
        if (p.get("stock") or 0) <= 0:
            continue
        if u["categories"] and p["categoryId"] not in u["categories"]:
            continue
        if u["budget"] is not None and p["price"] > u["budget"]:
            continue
        if age is not None and (age < p["minAge"] or age > p["maxAge"] + 12):
            continue
        if age is not None and age < 36 and p.get("hasSmallParts"):
            continue  # safety first: never suggest small parts under 3
        score, interest_hits, _ = _score(p, interests, u["keywords"])
        reasons: list[str] = []
        if age is not None:
            reasons.append(f"مناسب لعمر {format_age(age, True)}" if ar else f"Fits {format_age(age)}")
        if u["budget"] is not None:
            reasons.append(f"في حدود {money(u['budget'], True)}" if ar else f"Under {money(u['budget'])}")
        if interest_hits:
            reasons.append(f"يناسب اهتمامات {child['name']}" if ar else f"Matches {child['name']}'s interests: {', '.join(interest_hits)}")
        if (age is not None and age < 36) or u["safety"]:
            if not p.get("hasSmallParts"):
                reasons.append("بدون قطع صغيرة (حسب إقرار البائع)" if ar else "No small parts (seller declaration)")
        if p.get("materials") and (u["fabric"] or natural_share(p) >= 80):
            m = p["materials"][0]
            reasons.append(f"{_pct(m['percent'])}% {m['name']}" if ar or not u["fabric"] else f"Materials: {material_label(p)}")
        if p.get("reviewCount"):
            reasons.append(f"تقييم {p['rating']:.1f}★" if ar else f"Rated {p['rating']:.1f}★ by {p['reviewCount']} parents")
        scored.append({"productId": p["id"], "score": round(score, 3), "reasons": reasons})
    scored.sort(key=lambda r: r["score"], reverse=True)
    items = scored[:limit]

    who = child["name"] if using_child else None
    if not has_criteria and not who:
        reply = ("أهلاً! قولّي سن الطفل، الميزانية بالجنيه، أو نوع المنتج اللي بتدوّر عليه. دي أكتر حاجات الأهالي بيحبوها دلوقتي:" if ar
                 else "Hi! Tell me your child's age, your budget in EGP or what you're shopping for. Meanwhile, here are parents' current favourites:")
        best = sorted((p for p in products if (p.get("stock") or 0) > 0),
                      key=lambda p: (p.get("rating") or 0, p.get("reviewCount") or 0), reverse=True)[:3]
        items = [{"productId": p["id"], "score": p.get("rating") or 0,
                  "reasons": [f"تقييم {p['rating']:.1f}★" if ar else f"Rated {p['rating']:.1f}★ by {p['reviewCount']} parents"]}
                 for p in best]
    elif items:
        reply = (f"لقيت {len(items)} اختيارات مناسبة{f' لـ {who}' if who else ''} من المنتجات المتاحة على LittleNest:" if ar
                 else f"Here {'is the best match' if len(items) == 1 else f'are the {len(items)} best matches'}{f' for {who}' if who else ''} on LittleNest:")
    else:
        reply = ("ملقيتش منتج مناسب بالشروط دي. جرّب ميزانية أعلى أو نوع منتج تاني." if ar
                 else "I couldn't find a safe match for that. Try a higher budget or a different kind of product.")
    if u["safety"] and items:
        reply += ("\nملحوظة: معلومات الأمان من إقرار البائع، مش شهادة سلامة مستقلة." if ar
                  else "\nNote: safety information comes from the seller's declaration, not an independent safety certificate.")

    if ar:
        suggestions = ["هدية لطفل 3 سنين أقل من 500 جنيه", "ملابس قطن لطفل 6 شهور", "ألعاب تعليمية لعمر سنتين"]
    else:
        suggestions = [
            f"Same, under {money(max(150, round(u['budget'] * 0.7 / 50) * 50))}" if u["budget"] else "Something under EGP 300",
            "Educational toys instead" if "clothing" in u["categories"] else "Soft cotton clothing",
            "Bath and sleep essentials" if age is not None and age < 36 else "Gifts for a 6 year old",
        ]
    return {
        "reply": reply,
        "items": items,
        "understood": {"ageMonths": age, "budget": u["budget"], "categories": u["categories"], "childName": who},
        "suggestions": suggestions,
    }


def recommend_for_child(products: list[Product], child: dict[str, Any] | None, limit: int = 5) -> list[dict[str, Any]]:
    """Picks without a question: the child's age and interests, then ratings."""
    age = age_in_months(child["dob"]) if child else None
    interests = [i.lower() for i in (child or {}).get("interests", [])]
    out = []
    for p in products:
        if (p.get("stock") or 0) <= 0:
            continue
        if age is not None:
            status, _ = fit(p, age, child["name"])
            if status == "NotSuitable" or age > p["maxAge"] + 12:
                continue
        score, interest_hits, _ = _score(p, interests, [])
        reasons = []
        if age is not None:
            reasons.append(f"Fits {format_age(age)} ({age_range(p['minAge'], p['maxAge'])})")
            score += 1
        if interest_hits:
            reasons.append(f"Matches interests: {', '.join(interest_hits)}")
        if p.get("reviewCount"):
            reasons.append(f"Rated {p['rating']:.1f}★ by {p['reviewCount']} parents")
        out.append({"productId": p["id"], "score": round(score, 2), "reasons": reasons or ["Available now"]})
    out.sort(key=lambda r: r["score"], reverse=True)
    return out[:limit]


# ───────────── comparison ─────────────

def compare(products: list[Product], child: dict[str, Any] | None = None) -> list[dict[str, str]]:
    if len(products) < 2:
        return []
    out: list[dict[str, str]] = []
    cheapest = min(products, key=lambda p: p["price"])
    priciest = max(products, key=lambda p: p["price"])
    out.append({"icon": "price", "text": f"Same price: {money(cheapest['price'])}." if cheapest["price"] == priciest["price"] else
                f"{cheapest['name']} is the best value at {money(cheapest['price'])}, {money(priciest['price'] - cheapest['price'])} less than {priciest['name']}."})
    best = max(products, key=lambda p: (p.get("rating") or 0, p.get("reviewCount") or 0))
    out.append({"icon": "rating", "text": f"{best['name']} is the highest rated: {(best.get('rating') or 0):.1f}★ from {best.get('reviewCount') or 0} parents."
                if best.get("reviewCount") else "None of these has reviews yet."})
    with_cotton = [p for p in products if cotton_share(p) > 0]
    if len(with_cotton) >= 2:
        top = max(with_cotton, key=cotton_share)
        out.append({"icon": "fabric", "text": f"{top['name']} has the most cotton ({_pct(cotton_share(top))}%). More cotton is usually softer and more breathable on sensitive skin; blends with polyester dry faster and keep their shape longer."})
    else:
        natural = max(products, key=natural_share)
        if natural_share(natural) > 0:
            out.append({"icon": "fabric", "text": f"{natural['name']} uses the most natural materials ({material_label(natural)})."})
    risky = [p["name"] for p in products if p.get("hasSmallParts")]
    out.append({"icon": "safety", "text": f"Small parts (choking hazard under 3): {', '.join(risky)}." if risky else "None of these has small parts."})
    if child:
        age = age_in_months(child["dob"])
        ok = [p for p in products if fit(p, age, child["name"])[0] != "NotSuitable" and age <= p["maxAge"] + 12]
        if ok:
            pick = max(ok, key=lambda p: p.get("rating") or 0)
            names = ", ".join(p["name"] for p in ok)
            out.append({"icon": "child", "text": f"For {child['name']} ({format_age(age)}): {names} {'is' if len(ok) == 1 else 'are'} a safe fit. Our pick: {pick['name']}."})
        else:
            out.append({"icon": "child", "text": f"For {child['name']} ({format_age(age)}): none of these is a good fit yet."})
    else:
        out.append({"icon": "age", "text": "Add a child in your profile to see which one fits their age."})
    return out


# ───────────── fabric ─────────────

def fabric_summary(p: Product) -> str:
    mats = p.get("materials", [])
    if not mats:
        return "The seller has not listed the materials for this product yet."
    cotton, natural = cotton_share(p), natural_share(p)
    parts = [f"Made of {material_label(p)}."]
    if cotton >= 95:
        parts.append("Pure cotton: soft and breathable, a good choice for sensitive skin.")
    elif cotton >= 60:
        parts.append(f"Mostly cotton ({_pct(cotton)}%): soft and breathable; the rest adds stretch or durability.")
    elif cotton > 0:
        parts.append(f"A blend with {_pct(cotton)}% cotton: dries faster and keeps its shape, slightly less breathable.")
    elif natural >= 80:
        parts.append(f"{_pct(natural)}% natural materials.")
    else:
        parts.append("Mainly synthetic or other materials; check the care label.")
    return " ".join(parts)
