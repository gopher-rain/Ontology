from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_db
from app.models.ontology import Instance, Ontology
from app.schemas.ontology import InstanceCreate, InstanceUpdate, InstanceResponse

router = APIRouter(prefix="/api/v1/instances", tags=["instances"])


async def _get_ontology(ontology_id: UUID, db: AsyncSession):
    result = await db.execute(select(Ontology).where(Ontology.id == ontology_id))
    ontology = result.scalar_one_or_none()
    if not ontology:
        raise HTTPException(status_code=404, detail="本体不存在")
    return ontology


@router.get("/by-ontology/{ontology_id}", response_model=list[InstanceResponse])
async def list_instances(ontology_id: UUID, db: AsyncSession = Depends(get_db)):
    await _get_ontology(ontology_id, db)
    result = await db.execute(
        select(Instance).where(Instance.ontology_id == ontology_id).order_by(Instance.name)
    )
    return result.scalars().all()


@router.get("/{instance_id}", response_model=InstanceResponse)
async def get_instance(instance_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Instance).where(Instance.id == instance_id))
    instance = result.scalar_one_or_none()
    if not instance:
        raise HTTPException(status_code=404, detail="实例不存在")
    return instance


@router.post("/by-ontology/{ontology_id}", response_model=InstanceResponse, status_code=201)
async def create_instance(ontology_id: UUID, body: InstanceCreate, db: AsyncSession = Depends(get_db)):
    await _get_ontology(ontology_id, db)
    instance = Instance(ontology_id=ontology_id, **body.model_dump())
    db.add(instance)
    await db.commit()
    await db.refresh(instance)
    return instance


@router.put("/{instance_id}", response_model=InstanceResponse)
async def update_instance(instance_id: UUID, body: InstanceUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Instance).where(Instance.id == instance_id))
    instance = result.scalar_one_or_none()
    if not instance:
        raise HTTPException(status_code=404, detail="实例不存在")
    for key, val in body.model_dump(exclude_unset=True).items():
        setattr(instance, key, val)
    await db.commit()
    await db.refresh(instance)
    return instance


@router.delete("/{instance_id}", status_code=204)
async def delete_instance(instance_id: UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Instance).where(Instance.id == instance_id))
    instance = result.scalar_one_or_none()
    if not instance:
        raise HTTPException(status_code=404, detail="实例不存在")
    await db.delete(instance)
    await db.commit()