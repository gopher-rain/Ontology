"""本体服务共享工具 — 命名空间常量、标签映射构建、本体加载"""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import HTTPException
from uuid import UUID
from app.models.ontology import Ontology, Instance

NS = "http://ontology.local/ns#"


def _ns_iri(seg: str) -> str:
    """将片段转为完整 IRI"""
    return f"{NS}{seg.replace('-', '_')}"


async def _load_ontology(ontology_id: str, db: AsyncSession) -> Ontology:
    """加载本体模型（UUID / slug / name 三种方式）"""
    ontology = None
    try:
        oid = UUID(ontology_id)
        result = await db.execute(select(Ontology).where(Ontology.id == oid))
        ontology = result.scalar_one_or_none()
    except ValueError:
        pass
    if not ontology:
        result = await db.execute(select(Ontology))
        for o in result.scalars().all():
            defn = o.definition or {}
            if defn.get("slug") == ontology_id or o.name == ontology_id:
                ontology = o
                break
    if not ontology:
        raise HTTPException(status_code=404, detail="本体不存在")
    return ontology


async def _build_label_map(ontology_model: Ontology, db: AsyncSession) -> dict:
    """构建 IRI → 中文名 映射（类、关系、属性、实例）"""
    defn = ontology_model.definition or {}
    label_map = {}
    for c in defn.get("classes", []):
        label_map[_ns_iri(c["id"])] = c.get("label") or c["name"]
    for rel in defn.get("relations", []):
        label_map[_ns_iri(rel["id"])] = rel["name"]
    for prop in defn.get("properties", []):
        label_map[_ns_iri(prop["id"])] = prop["name"]
    db_instances = (await db.execute(
        select(Instance).where(Instance.ontology_id == ontology_model.id)
    )).scalars().all()
    for inst in db_instances:
        seed_id = (inst.data or {}).get("_seedId", "")
        if seed_id:
            label_map[_ns_iri(seed_id)] = inst.name
    return label_map