import uuid
from datetime import datetime, timezone, timedelta

TZ = timezone(timedelta(hours=8))
from sqlalchemy import String, Text, DateTime, UniqueConstraint, ForeignKey, Index
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


def now_cn():
    """返回当前北京时间（UTC+8）"""
    return datetime.now(TZ).replace(tzinfo=None)


class Ontology(Base):
    __tablename__ = "ontologies"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    version: Mapped[str] = mapped_column(String(50), nullable=False, default="1.0.0")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft")
    icon: Mapped[str | None] = mapped_column(String(50), nullable=True)
    color: Mapped[str | None] = mapped_column(String(7), nullable=True)
    definition: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_cn)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_cn, onupdate=now_cn)

    instances: Mapped[list["Instance"]] = relationship(back_populates="ontology", cascade="all, delete-orphan")

    __table_args__ = (UniqueConstraint("name"),)


class Instance(Base):
    __tablename__ = "instances"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ontology_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("ontologies.id", ondelete="CASCADE"), nullable=False)
    class_id: Mapped[str] = mapped_column(String(200), nullable=False)
    name: Mapped[str] = mapped_column(String(500), nullable=False)
    data: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_cn)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_cn, onupdate=now_cn)

    ontology: Mapped["Ontology"] = relationship(back_populates="instances")

    __table_args__ = (
        Index("idx_instances_ontology", "ontology_id"),
        Index("idx_instances_class", "ontology_id", "class_id"),
    )