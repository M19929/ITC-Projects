"""SQL for the AI service. Reads the same storefront view of the catalog as Commerce
(active products; small parts = the seller's declaration) and writes only to the AI tables.

Values written must stay inside the shared vocabularies that Identity maps to C# enums:
  AIMessages.SenderType            User | AI
  ProductSuitabilityAssessments    Suitable | PartiallySuitable | NotSuitable
"""
from __future__ import annotations

from typing import Any

from . import db
from .engine import category_id

SELLER_DECLARATION = "seller-declaration"  # same constants as Commerce's ProductSafetyResponse
SMALL_PARTS_STATUS = "Caution"

_PRODUCTS = f"""
SELECT p.ProductID, p.ProductName, p.Description, p.Price, p.StockQuantity, p.SKU,
       COALESCE(p.MinAgeMonths, 0) AS MinAgeMonths, COALESCE(p.MaxAgeMonths, 216) AS MaxAgeMonths,
       c.CategoryName, s.StoreName,
       CASE WHEN EXISTS (SELECT 1 FROM ProductSafetyAssessments a WHERE a.ProductID = p.ProductID
                         AND a.SourceReference = '{SELLER_DECLARATION}' AND a.SafetyStatus = '{SMALL_PARTS_STATUS}')
            THEN 1 ELSE 0 END AS HasSmallParts,
       (SELECT AVG(CAST(r.Rating AS FLOAT)) FROM Reviews r WHERE r.ProductID = p.ProductID) AS Rating,
       (SELECT COUNT(*) FROM Reviews r WHERE r.ProductID = p.ProductID) AS ReviewCount
FROM Products p
JOIN Categories c ON c.CategoryID = p.CategoryID
JOIN Sellers s ON s.SellerID = p.SellerID
WHERE p.IsActive = 1
"""


def _shape(row: dict[str, Any], materials: dict[int, list[dict[str, Any]]]) -> dict[str, Any]:
    return {
        "id": row["ProductID"],
        "name": row["ProductName"],
        "description": row["Description"] or "",
        "price": float(row["Price"]),
        "stock": row["StockQuantity"],
        "sku": row["SKU"],
        "minAge": row["MinAgeMonths"],
        "maxAge": row["MaxAgeMonths"],
        "categoryName": row["CategoryName"],
        "categoryId": category_id(row["CategoryName"]),
        "storeName": row["StoreName"],
        "hasSmallParts": bool(row["HasSmallParts"]),
        "rating": round(float(row["Rating"] or 0), 1),
        "reviewCount": row["ReviewCount"],
        "materials": materials.get(row["ProductID"], []),
    }


def catalog(ids: list[int] | None = None) -> list[dict[str, Any]]:
    sql, params = _PRODUCTS, ()
    if ids is not None:
        if not ids:
            return []
        sql += f" AND p.ProductID IN ({','.join('?' for _ in ids)})"
        params = tuple(ids)
    with db.connection() as conn:
        cur = conn.cursor()
        cur.execute(sql + " ORDER BY p.ProductID", params)
        products = db.rows(cur)
        mat_sql = """SELECT pm.ProductID, m.MaterialName, pm.Percentage FROM ProductMaterials pm
                     JOIN Materials m ON m.MaterialID = pm.MaterialID"""
        if ids is not None:
            mat_sql += f" WHERE pm.ProductID IN ({','.join('?' for _ in ids)})"
        cur.execute(mat_sql + " ORDER BY pm.ProductID, pm.Percentage DESC", params)
        materials: dict[int, list[dict[str, Any]]] = {}
        for m in db.rows(cur):
            materials.setdefault(m["ProductID"], []).append({"name": m["MaterialName"], "percent": float(m["Percentage"] or 0)})
    return [_shape(r, materials) for r in products]


def product(product_id: int) -> dict[str, Any] | None:
    found = catalog([product_id])
    return found[0] if found else None


def user_exists(user_id: int) -> bool:
    return db.fetch_one("SELECT 1 AS ok FROM Users WHERE UserID = ?", (user_id,)) is not None


def child(user_id: int, child_id: int) -> dict[str, Any] | None:
    """The child only if it belongs to this user (no information about other families' children)."""
    row = db.fetch_one("""SELECT ChildID, ChildName, DateOfBirth, Gender, Interests FROM ChildProfiles
                          WHERE ChildID = ? AND UserID = ?""", (child_id, user_id))
    if not row:
        return None
    return {
        "id": row["ChildID"], "name": row["ChildName"], "dob": row["DateOfBirth"], "gender": row["Gender"],
        "interests": [i.strip() for i in (row["Interests"] or "").split(",") if i.strip()],
    }


def save_chat(user_id: int, child_id: int | None, conversation_id: int | None, question: str, answer: str) -> int:
    with db.connection() as conn:
        cur = conn.cursor()
        if conversation_id is None:
            cur.execute("""INSERT INTO AIConversations (UserID, ChildID, ConversationTitle)
                           OUTPUT INSERTED.ConversationID VALUES (?, ?, ?)""", (user_id, child_id, question[:250]))
            conversation_id = int(cur.fetchone()[0])
        cur.execute("INSERT INTO AIMessages (ConversationID, SenderType, MessageText) VALUES (?, 'User', ?)", (conversation_id, question))
        cur.execute("INSERT INTO AIMessages (ConversationID, SenderType, MessageText) VALUES (?, 'AI', ?)", (conversation_id, answer))
    return conversation_id


def conversation_owner(conversation_id: int) -> int | None:
    row = db.fetch_one("SELECT UserID FROM AIConversations WHERE ConversationID = ?", (conversation_id,))
    return row["UserID"] if row else None


def conversations(user_id: int, take: int = 20) -> list[dict[str, Any]]:
    return db.fetch_all("""SELECT TOP (?) c.ConversationID AS conversationId, c.ConversationTitle AS title,
                                  c.ChildID AS childId, c.StartedAt AS startedAt,
                                  (SELECT COUNT(*) FROM AIMessages m WHERE m.ConversationID = c.ConversationID) AS messageCount
                           FROM AIConversations c WHERE c.UserID = ? ORDER BY c.StartedAt DESC, c.ConversationID DESC""",
                        (take, user_id))


def messages(conversation_id: int) -> list[dict[str, Any]]:
    return db.fetch_all("""SELECT MessageID AS messageId, SenderType AS sender, MessageText AS text, SentAt AS sentAt
                           FROM AIMessages WHERE ConversationID = ? ORDER BY MessageID""", (conversation_id,))


def save_recommendation(user_id: int, child_id: int | None, reason: str, items: list[dict[str, Any]]) -> int:
    with db.connection() as conn:
        cur = conn.cursor()
        cur.execute("""INSERT INTO Recommendations (UserID, ChildID, RecommendationReason)
                       OUTPUT INSERTED.RecommendationID VALUES (?, ?, ?)""", (user_id, child_id, reason))
        rec_id = int(cur.fetchone()[0])
        for item in items:
            cur.execute("""INSERT INTO RecommendationProducts (RecommendationID, ProductID, Score, Explanation)
                           VALUES (?, ?, ?, ?)""", (rec_id, item["productId"], item["score"], "; ".join(item["reasons"])))
    return rec_id


def save_comparison(user_id: int, product_ids: list[int]) -> int:
    with db.connection() as conn:
        cur = conn.cursor()
        cur.execute("INSERT INTO ProductComparisons (UserID) OUTPUT INSERTED.ComparisonID VALUES (?)", (user_id,))
        comparison_id = int(cur.fetchone()[0])
        for pid in dict.fromkeys(product_ids):
            cur.execute("INSERT INTO ComparisonProducts (ComparisonID, ProductID) VALUES (?, ?)", (comparison_id, pid))
    return comparison_id


def save_suitability(product_id: int, child_id: int, status: str, explanation: str) -> int:
    assert status in ("Suitable", "PartiallySuitable", "NotSuitable")
    with db.connection() as conn:
        cur = conn.cursor()
        cur.execute("""INSERT INTO ProductSuitabilityAssessments (ProductID, ChildID, SuitabilityStatus, Explanation)
                       OUTPUT INSERTED.SuitabilityID VALUES (?, ?, ?, ?)""", (product_id, child_id, status, explanation))
        return int(cur.fetchone()[0])


def safety_records(product_id: int) -> list[dict[str, Any]]:
    assessments = db.fetch_all("""SELECT TOP 5 AssessmentID, AssessedAt, SafetyStatus, AssessmentResult, SourceReference, ModelVersion
                                  FROM ProductSafetyAssessments WHERE ProductID = ?
                                  ORDER BY AssessedAt DESC, AssessmentID DESC""", (product_id,))
    out = []
    for a in assessments:
        warnings = db.fetch_all("SELECT WarningText AS text, Severity AS severity FROM SafetyWarnings WHERE AssessmentID = ?",
                                (a["AssessmentID"],))
        out.append({"assessedAt": a["AssessedAt"], "status": a["SafetyStatus"], "result": a["AssessmentResult"],
                    "source": a["SourceReference"], "modelVersion": a["ModelVersion"], "warnings": warnings})
    return out


def fabric_records(product_id: int) -> list[dict[str, Any]]:
    return db.fetch_all("""SELECT TOP 5 AnalysisDate AS analysisDate, FabricDescription AS description,
                                  CottonPercentage AS cottonPercent, AnalysisResult AS result, SourceType AS source
                           FROM FabricAnalysis WHERE ProductID = ? ORDER BY AnalysisDate DESC""", (product_id,))
