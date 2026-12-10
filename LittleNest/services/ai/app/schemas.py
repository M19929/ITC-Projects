"""Request bodies (camelCase JSON, unknown fields rejected), same conventions as the .NET APIs."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel


class _Body(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid", str_strip_whitespace=True)


def _no_markup(value: str) -> str:
    if "<" in value or ">" in value:
        raise ValueError("Remove < and > characters.")
    return "".join(ch for ch in value if ch in "\n\t" or ord(ch) >= 32)


class ChatRequest(_Body):
    message: str = Field(min_length=1, max_length=1000)
    child_id: int | None = Field(default=None, ge=1)
    conversation_id: int | None = Field(default=None, ge=1)

    _clean = field_validator("message")(_no_markup)


class RecommendationRequest(_Body):
    child_id: int | None = Field(default=None, ge=1)
    top_n: int = Field(default=5, ge=1, le=20)


class CompareRequest(_Body):
    product_ids: list[int] = Field(min_length=2, max_length=4)
    child_id: int | None = Field(default=None, ge=1)

    @field_validator("product_ids")
    @classmethod
    def _distinct(cls, ids: list[int]) -> list[int]:
        if any(i < 1 for i in ids):
            raise ValueError("Product ids must be positive.")
        if len(set(ids)) != len(ids):
            raise ValueError("Product ids must be different.")
        return ids


class SuitabilityRequest(_Body):
    product_id: int = Field(ge=1)
    child_id: int = Field(ge=1)
    save: bool = False
