from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

CONTROL_CHARS_RE = re.compile(r"[\x00-\x1f\x7f]")


def clean_text(value: str) -> str:
    return CONTROL_CHARS_RE.sub("", value).strip()


CulturalMode = Literal[
    "family_friendly",
    "eid_gathering",
    "wedding_holud",
    "cousins_night",
    "university_friends",
    "general_bd",
]

PackGameType = Literal["word_pairs", "truth_or_dare", "most_likely_to"]


class WordPairInput(BaseModel):
    category_en: str = Field(min_length=1, max_length=80)
    category_bn: str = Field(min_length=1, max_length=80)
    common_word_en: str = Field(min_length=1, max_length=80)
    common_word_bn: str = Field(min_length=1, max_length=80)
    common_aliases: list[str] = Field(default_factory=list, max_length=10)
    spy_word_en: str = Field(min_length=1, max_length=80)
    spy_word_bn: str = Field(min_length=1, max_length=80)
    difficulty: Literal["easy", "medium", "hard"] = "medium"

    @field_validator(
        "category_en",
        "category_bn",
        "common_word_en",
        "common_word_bn",
        "spy_word_en",
        "spy_word_bn",
        mode="before",
    )
    @classmethod
    def sanitize_fields(cls, value: str) -> str:
        return clean_text(value)


class PromptItemInput(BaseModel):
    prompt_type: Literal["truth", "dare", "most_likely_to"]
    text_en: str = Field(min_length=2, max_length=400)
    text_bn: str = Field(min_length=2, max_length=400)
    intensity: Literal["mild", "fun", "bold"] = "fun"
    cultural_mode: CulturalMode = "general_bd"

    @field_validator("text_en", "text_bn", mode="before")
    @classmethod
    def sanitize_prompt(cls, value: str) -> str:
        return clean_text(value)


class PackCreateRequest(BaseModel):
    game_type: PackGameType
    title_en: str = Field(min_length=2, max_length=120)
    title_bn: str = Field(min_length=2, max_length=120)
    description_en: str = Field(default="", max_length=300)
    description_bn: str = Field(default="", max_length=300)
    cultural_mode: CulturalMode = "general_bd"
    word_pairs: list[WordPairInput] = Field(default_factory=list, max_length=100)
    prompt_items: list[PromptItemInput] = Field(default_factory=list, max_length=150)

    @field_validator("title_en", "title_bn", "description_en", "description_bn", mode="before")
    @classmethod
    def sanitize_strings(cls, value: str) -> str:
        return clean_text(value)


class PackUpdateRequest(BaseModel):
    title_en: str | None = Field(default=None, min_length=2, max_length=120)
    title_bn: str | None = Field(default=None, min_length=2, max_length=120)
    description_en: str | None = Field(default=None, max_length=300)
    description_bn: str | None = Field(default=None, max_length=300)
    cultural_mode: CulturalMode | None = None
    word_pairs: list[WordPairInput] | None = Field(default=None, max_length=100)
    prompt_items: list[PromptItemInput] | None = Field(default=None, max_length=150)

    @field_validator("title_en", "title_bn", "description_en", "description_bn", mode="before")
    @classmethod
    def sanitize_optional(cls, value: str | None) -> str | None:
        return clean_text(value) if value is not None else None
