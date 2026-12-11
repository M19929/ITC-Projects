"""Unit tests for the pure recommendation / safety / fabric logic (no database)."""
import datetime as dt

from app import engine


def product(**kw):
    base = {"id": 1, "name": "Soft Blocks", "description": "Stacking blocks", "price": 699.0, "stock": 5,
            "minAge": 6, "maxAge": 36, "categoryId": "educational-toys", "categoryName": "Educational Toys",
            "storeName": "SmartPlay Toys", "hasSmallParts": False, "rating": 4.5, "reviewCount": 10,
            "materials": [{"name": "Cotton", "percent": 100.0}]}
    base.update(kw)
    return base


def test_money_is_egp():
    assert engine.money(1299) == "EGP 1,299"
    assert engine.money(1299.5) == "EGP 1,299.50"
    assert "جنيه" in engine.money(1500, ar=True)


def test_understand_english_age_budget_category():
    u = engine.understand("Educational toys for a 2 year old under EGP 1,500")
    assert u["ageMonths"] == 24
    assert u["budget"] == 1500
    assert "educational-toys" in u["categories"]


def test_understand_arabic():
    u = engine.understand("عايز ألعاب تعليمية لطفل عنده سنتين بأقل من ٨٠٠ جنيه")
    assert u["ageMonths"] == 24
    assert u["budget"] == 800
    assert "educational-toys" in u["categories"]
    assert engine.understand("ملابس قطن لطفل 6 شهور")["ageMonths"] == 6


def test_under_n_without_price_context_is_not_a_budget():
    # "under 3" is an age, not EGP 3.
    assert engine.understand("toys for kids under 3")["budget"] is None
    u = engine.understand("toys under 3 years old")
    assert u["ageMonths"] == 36 and u["budget"] is None
    assert engine.understand("لعب لحد 3 سنين")["budget"] is None
    # A bare "ج" at the start of a word (جاكيت = jacket) is not the currency.
    assert engine.understand("عايز 2 جاكيت")["budget"] is None


def test_under_n_with_price_context_is_a_budget():
    assert engine.understand("toys under 500 EGP")["budget"] == 500
    assert engine.understand("toys under 300, my budget is tight")["budget"] == 300
    assert engine.understand("my budget is 750")["budget"] == 750
    assert engine.understand("هدية بسعر أقل من 400")["budget"] == 400
    assert engine.understand("لعبة ب 250 ج")["budget"] == 250


def test_arabic_thousands_separator():
    assert engine.understand("أقل من ١٬٥٠٠ جنيه")["budget"] == 1500
    assert engine.understand("في حدود ٢٬٥٠٠٫٥٠ ج.م")["budget"] == 2500.5


def test_fit_uses_shared_enum_vocabulary():
    ok, _ = engine.fit(product(), 12, "Lina")
    assert ok == "Suitable"
    small, reasons = engine.fit(product(hasSmallParts=True), 12, "Lina")
    assert small == "NotSuitable" and any("Small parts" in r for r in reasons)
    older, _ = engine.fit(product(maxAge=24), 40, "Lina")
    assert older == "PartiallySuitable"
    young, _ = engine.fit(product(minAge=36, maxAge=72), 12, "Lina")
    assert young == "NotSuitable"
    unknown, _ = engine.fit(product(), None, "Lina")
    assert unknown in {"Suitable", "PartiallySuitable", "NotSuitable"}


def test_recommend_filters_budget_age_stock_and_small_parts():
    products = [
        product(id=1, name="Cheap Cups", price=499),
        product(id=2, name="Pricey Cubes", price=2999),
        product(id=3, name="Tiny Beads", price=399, hasSmallParts=True),
        product(id=4, name="Out Of Stock", price=399, stock=0),
        product(id=5, name="Big Kid Kit", price=399, minAge=72, maxAge=120),
    ]
    out = engine.recommend("toys for a 1 year old under 1000 EGP", products)
    ids = [i["productId"] for i in out["items"]]
    assert ids == [1]
    assert out["understood"]["budget"] == 1000
    assert all("$" not in r for i in out["items"] for r in i["reasons"])


def test_recommend_uses_child_interests():
    child = {"id": 7, "name": "Lina", "dob": (dt.date.today() - dt.timedelta(days=400)).isoformat(),
             "interests": ["bath time"]}
    products = [product(id=1, name="Plain Blocks", rating=5), product(id=2, name="Bath Duck", description="bath toy",
                                                                       categoryId="baby-care", rating=3)]
    out = engine.recommend("something nice", products, child)
    assert out["items"][0]["productId"] == 2
    assert out["understood"]["childName"] == "Lina"


def test_recommend_without_criteria_shows_favourites_and_egp_hint():
    out = engine.recommend("please recommend", [product(id=1), product(id=2, rating=3)])
    assert "EGP" in out["reply"]
    assert out["items"][0]["productId"] == 1


def test_safety_question_adds_disclaimer():
    out = engine.recommend("safe toys for 2 year old", [product()])
    assert "seller's declaration" in out["reply"]


def test_compare_and_fabric():
    a, b = product(id=1, price=499), product(id=2, price=999, materials=[{"name": "Polyester", "percent": 100.0}])
    insights = engine.compare([a, b])
    assert insights and all({"icon", "text"} <= set(i) for i in insights)
    assert "EGP" in " ".join(i["text"] for i in insights)
    assert "Cotton" in engine.fabric_summary(a) or "cotton" in engine.fabric_summary(a)


def test_recommend_for_child_skips_unsafe():
    child = {"id": 1, "name": "Lina", "dob": (dt.date.today() - dt.timedelta(days=365)).isoformat(), "interests": []}
    picks = engine.recommend_for_child([product(id=1), product(id=2, hasSmallParts=True)], child)
    assert [p["productId"] for p in picks] == [1]
