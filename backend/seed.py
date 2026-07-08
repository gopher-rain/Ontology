"""种子数据导入脚本 — 从 JSON 文件导入本体定义，从 mock 数据创建实例"""
import asyncio
import json
import os
from sqlalchemy import select
from app.database import async_session
from app.models.ontology import Ontology, Instance

SEED_DIR = os.path.join(os.path.dirname(__file__), "seed_data")


async def seed():
    async with async_session() as db:
        # 检查是否已有数据
        result = await db.execute(select(Ontology).limit(1))
        if result.scalar_one_or_none():
            print("数据库已有数据，跳过种子导入")
            return

        files = sorted([f for f in os.listdir(SEED_DIR) if f.endswith(".json")])
        for filename in files:
            with open(os.path.join(SEED_DIR, filename), encoding="utf-8") as f:
                data = json.load(f)

            definition = {
                "slug": data.get("slug", ""),
                "classes": data.get("classes", []),
                "relations": data.get("relations", []),
                "properties": data.get("properties", []),
                "inferenceRules": data.get("inferenceRules", []),
                "actionTypes": data.get("actionTypes", []),
                "graphState": None,
            }

            ontology = Ontology(
                name=data["name"],
                version=data.get("version", "1.0.0"),
                description=data.get("description", ""),
                status=data.get("status", "draft"),
                icon=data.get("icon"),
                color=data.get("color"),
                definition=definition,
            )
            db.add(ontology)
            await db.flush()

            # 导入实例
            for inst_data in data.get("instances", []):
                instance = Instance(
                    ontology_id=ontology.id,
                    class_id=inst_data["classId"],
                    name=inst_data["name"],
                    data={
                        "_seedId": inst_data.get("id", ""),
                        **(inst_data.get("properties", {})),
                        "_relations": [
                            {
                                "relationId": r.get("relationId", r.get("relation_id", "")),
                                "targetInstanceId": r.get("targetInstanceId", r.get("target_instance_id", "")),
                            }
                            for r in inst_data.get("relations", [])
                        ],
                    },
                )
                db.add(instance)

            print(f"已导入: {data['name']} ({len(data.get('classes', []))} 类, {len(data.get('instances', []))} 实例)")

        await db.commit()
        print("种子数据导入完成")


if __name__ == "__main__":
    asyncio.run(seed())