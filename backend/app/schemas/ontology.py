import uuid
from datetime import datetime
from pydantic import BaseModel, Field


# ============================================
# 本体 Schema
# ============================================

class OntologyCreate(BaseModel):
    name: str = Field(max_length=200)
    version: str = Field(default="1.0.0", max_length=50)
    description: str = Field(default="")
    status: str = Field(default="draft", max_length=20)
    icon: str | None = Field(default=None, max_length=50)
    color: str | None = Field(default=None, max_length=7)
    definition: dict = Field(default_factory=dict)


class OntologyUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=200)
    version: str | None = Field(default=None, max_length=50)
    description: str | None = None
    status: str | None = Field(default=None, max_length=20)
    icon: str | None = Field(default=None, max_length=50)
    color: str | None = Field(default=None, max_length=7)
    definition: dict | None = None


class OntologyResponse(BaseModel):
    id: uuid.UUID
    name: str
    version: str
    description: str
    status: str
    icon: str | None
    color: str | None
    definition: dict
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ============================================
# 实例 Schema
# ============================================

class InstanceCreate(BaseModel):
    class_id: str = Field(max_length=200)
    name: str = Field(max_length=500)
    data: dict = Field(default_factory=dict)


class InstanceUpdate(BaseModel):
    class_id: str | None = Field(default=None, max_length=200)
    name: str | None = Field(default=None, max_length=500)
    data: dict | None = None


class InstanceResponse(BaseModel):
    id: uuid.UUID
    ontology_id: uuid.UUID
    class_id: str
    name: str
    data: dict
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}