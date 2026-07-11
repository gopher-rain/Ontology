from urllib.parse import quote
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import PlainTextResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
from app.database import get_db
from app.models.ontology import Ontology, Instance
from app.schemas.ontology import OntologyCreate, OntologyUpdate, OntologyResponse
from app.services.owl_export import export_turtle
from app.services.owl_import import import_turtle

router = APIRouter(prefix="/api/v1/ontologies", tags=["ontologies"])


# ============================================
# 导出 / 导入（必须在参数化路由之前注册）
# ============================================

@router.get("/{ontology_id}/export")
async def export_ontology(ontology_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Ontology).where(Ontology.id == ontology_id))
    ontology = result.scalar_one_or_none()
    if not ontology:
        raise HTTPException(status_code=404, detail="本体不存在")

    inst_result = await db.execute(
        select(Instance).where(Instance.ontology_id == ontology_id).order_by(Instance.name)
    )
    instances = inst_result.scalars().all()

    ttl = export_turtle(ontology, list(instances))
    safe_name = ontology.name.replace("/", "_")
    encoded_name = quote(f"{safe_name}.ttl")
    return PlainTextResponse(
        ttl,
        media_type="text/turtle",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{encoded_name}"},
    )


@router.post("/import", response_model=OntologyResponse, status_code=201)
async def import_ontology(file: UploadFile = File(..., max_size=50 * 1024 * 1024), db: AsyncSession = Depends(get_db)):
    if not file.filename or not file.filename.endswith((".ttl", ".owl")):
        raise HTTPException(status_code=400, detail="请上传 .ttl 或 .owl 格式的文件")

    if file.size and file.size > 50 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="文件大小不能超过 50MB")

    content = await file.read()
    try:
        # 根据文件扩展名选择解析格式
        fmt = "xml" if file.filename and file.filename.endswith(".owl") else "turtle"
        data = import_turtle(content.decode("utf-8"), fmt)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"文件解析失败: {str(e)}")

    ontology = Ontology(
        name=data["name"],
        version=data.get("version", "1.0.0"),
        description=data.get("description", ""),
        status="draft",
        icon="Folder",
        color="#a855f7",
        definition=data["definition"],
    )
    db.add(ontology)
    await db.commit()
    await db.refresh(ontology)

    # 导入实例
    for inst_data in data.get("instances", []):
        instance = Instance(
            ontology_id=ontology.id,
            class_id=inst_data["class_id"],
            name=inst_data["name"],
            data=inst_data.get("data", {}),
        )
        db.add(instance)
    await db.commit()

    return ontology


# ============================================
# 标准 CRUD
# ============================================


@router.get("", response_model=list[OntologyResponse])
async def list_ontologies(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Ontology).order_by(Ontology.updated_at.desc()))
    return result.scalars().all()


@router.get("/{ontology_id}", response_model=OntologyResponse)
async def get_ontology(ontology_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Ontology).where(Ontology.id == ontology_id))
    ontology = result.scalar_one_or_none()
    if not ontology:
        raise HTTPException(status_code=404, detail="本体不存在")
    return ontology


@router.post("", response_model=OntologyResponse, status_code=201)
async def create_ontology(body: OntologyCreate, db: AsyncSession = Depends(get_db)):
    ontology = Ontology(**body.model_dump())
    db.add(ontology)
    await db.commit()
    await db.refresh(ontology)
    return ontology


@router.put("/{ontology_id}", response_model=OntologyResponse)
async def update_ontology(ontology_id: UUID, body: OntologyUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Ontology).where(Ontology.id == ontology_id))
    ontology = result.scalar_one_or_none()
    if not ontology:
        raise HTTPException(status_code=404, detail="本体不存在")
    for key, val in body.model_dump(exclude_unset=True).items():
        setattr(ontology, key, val)
    await db.commit()
    await db.refresh(ontology)
    return ontology


@router.delete("/{ontology_id}", status_code=204)
async def delete_ontology(ontology_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Ontology).where(Ontology.id == ontology_id))
    ontology = result.scalar_one_or_none()
    if not ontology:
        raise HTTPException(status_code=404, detail="本体不存在")
    await db.delete(ontology)
    await db.commit()