"""为已有实例补充 _seedId 字段，解决导出时实例关系引用断裂问题

运行方式: python migrate_seed_id.py
"""
import asyncio
import json
import os
from sqlalchemy import select, update
from app.database import async_session
from app.models.ontology import Ontology, Instance

SEED_DIR = os.path.join(os.path.dirname(__file__), "seed_data")


async def migrate():
    async with async_session() as db:
        # 读取所有种子数据，构建 (ontology_name, instance_name) → seedId 的映射
        name_to_seed_id: dict[tuple, str] = {}
        files = sorted([f for f in os.listdir(SEED_DIR) if f.endswith(".json")])
        for filename in files:
            with open(os.path.join(SEED_DIR, filename), encoding="utf-8") as f:
                data = json.load(f)
            for inst in data.get("instances", []):
                key = (data["name"], inst["name"])
                name_to_seed_id[key] = inst.get("id", "")

        # 遍历所有实例，补充 _seedId
        result = await db.execute(select(Instance).join(Ontology))
        instances = result.scalars().all()

        updated = 0
        for inst in instances:
            data = dict(inst.data or {})
            if "_seedId" in data:
                continue  # 已有，跳过

            # 需要知道 ontology 名称来匹配
            onto_result = await db.execute(select(Ontology.name).where(Ontology.id == inst.ontology_id))
            onto_name = onto_result.scalar_one_or_none()
            if not onto_name:
                continue

            seed_id = name_to_seed_id.get((onto_name, inst.name))
            if seed_id:
                data["_seedId"] = seed_id
                inst.data = data
                updated += 1

        await db.commit()
        print(f"已为 {updated} 个实例补充 _seedId")


if __name__ == "__main__":
    asyncio.run(migrate())
