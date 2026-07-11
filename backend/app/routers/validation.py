"""本体校验服务 — Schema + Data + Reasoning 统一校验"""
import tempfile, os, traceback
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
from app.database import get_db
from app.models.ontology import Ontology, Instance
from app.services.owl_export import export_turtle
from app.routers.reasoning import _get_reasoner

router = APIRouter(prefix="/api/v1/validation", tags=["validation"])


class ValidationRequest(BaseModel):
    ontology_id: str
    reasoner: str = "HermiT"


@router.post("/run")
async def run_validation(body: ValidationRequest, db: AsyncSession = Depends(get_db)):
    """运行完整校验：推理引擎 + Schema/Data 检查"""
    if body.reasoner not in ("HermiT", "Openllet", "Pellet", "JFact", "ELK"):
        raise HTTPException(status_code=400, detail=f"不支持的推理器: {body.reasoner}")

    try:
        # 1. 加载本体 + 推理引擎
        r, onto, tmp_path = await _get_reasoner(body.ontology_id, body.reasoner, db)
        ontology_model = await _load_ontology(body.ontology_id, db)
        defn = ontology_model.definition or {}

        # 2. 获取所有实体
        all_classes = list(onto.classes_in_signature())
        all_individuals = list(onto.individuals_in_signature())
        obj_props = list(onto.object_properties_in_signature())
        data_props = list(onto.data_properties_in_signature())

        # 3. 构建标签映射
        labels = {}
        for c in defn.get("classes", []):
            labels[f"http://ontology.local/ns#{c['id'].replace('-', '_')}"] = c.get("label") or c["name"]
        for rel in defn.get("relations", []):
            labels[f"http://ontology.local/ns#{rel['id'].replace('-', '_')}"] = rel["name"]
        for prop in defn.get("properties", []):
            labels[f"http://ontology.local/ns#{prop['id'].replace('-', '_')}"] = prop["name"]

        db_instances = (await db.execute(
            select(Instance).where(Instance.ontology_id == ontology_model.id)
        )).scalars().all()
        for inst in db_instances:
            seed_id = (inst.data or {}).get("_seedId", "")
            if seed_id:
                labels[f"http://ontology.local/ns#{seed_id.replace('-', '_')}"] = inst.name

        def _lbl(iri_str: str) -> str:
            return labels.get(iri_str, iri_str.split("#")[-1])

        issues = []

        # ====== 推理引擎校验 ======
        # 不可满足类
        for cls in all_classes:
            if not r.is_satisfiable(cls):
                issues.append({
                    "level": "error",
                    "type": "unsatisfiable",
                    "category": "不可满足类",
                    "message": f"类「{_lbl(cls.iri.as_str())}」不可满足，本体存在逻辑矛盾",
                })

        # 等价类
        checked = set()
        for cls in all_classes:
            for eq in r.equivalent_classes(cls):
                if eq.iri.as_str() != cls.iri.as_str() and eq.iri.as_str() not in checked:
                    issues.append({
                        "level": "warning",
                        "type": "equivalent",
                        "category": "等价类",
                        "message": f"类「{_lbl(cls.iri.as_str())}」与「{_lbl(eq.iri.as_str())}」被推理为等价",
                    })
            checked.add(cls.iri.as_str())

        # 互斥冲突
        for cls in all_classes:
            for dj in r.disjoint_classes(cls):
                if dj.iri.as_str() > cls.iri.as_str():
                    cls_insts = set()
                    dj_insts = set()
                    for ind in all_individuals:
                        types = {t.iri.as_str() for t in r.types(ind, direct=False)}
                        if cls.iri.as_str() in types:
                            cls_insts.add(ind.iri.as_str())
                        if dj.iri.as_str() in types:
                            dj_insts.add(ind.iri.as_str())
                    overlap = cls_insts & dj_insts
                    if overlap:
                        issues.append({
                            "level": "error",
                            "type": "disjoint",
                            "category": "互斥冲突",
                            "message": f"互斥类「{_lbl(cls.iri.as_str())}」和「{_lbl(dj.iri.as_str())}」存在共同实例（{len(overlap)} 个）",
                        })

        # ====== Schema 校验 ======
        class_ids = {c["id"] for c in defn.get("classes", [])}
        class_map = {c["id"]: c for c in defn.get("classes", [])}

        # 孤立类
        for c in defn.get("classes", []):
            has_children = any(cc.get("parentClassId") == c["id"] for cc in defn.get("classes", []))
            has_instances = any(inst.class_id == c["id"] for inst in db_instances)
            if not c.get("parentClassId") and not has_children and not has_instances:
                issues.append({
                    "level": "warning",
                    "type": "orphan",
                    "category": "类",
                    "message": f"类「{c.get('label') or c['name']}」无父类、无子类、无实例，可能为孤立类",
                })

        # 断裂引用：父类
        for c in defn.get("classes", []):
            pid = c.get("parentClassId")
            if pid and pid not in class_ids:
                issues.append({
                    "level": "error",
                    "type": "dangling",
                    "category": "类",
                    "message": f"类「{c.get('label') or c['name']}」引用的父类「{pid}」不存在",
                })

        # 断裂引用：关系端点
        for rel in defn.get("relations", []):
            for ep in rel.get("endpoints", []):
                if ep.get("sourceClassId") and ep["sourceClassId"] not in class_ids:
                    issues.append({
                        "level": "error",
                        "type": "dangling",
                        "category": "关系",
                        "message": f"关系「{rel['name']}」的源类「{ep['sourceClassId']}」不存在",
                    })
                if ep.get("targetClassId") and ep["targetClassId"] not in class_ids:
                    issues.append({
                        "level": "error",
                        "type": "dangling",
                        "category": "关系",
                        "message": f"关系「{rel['name']}」的目标类「{ep['targetClassId']}」不存在",
                    })

        # 断裂引用：属性绑定
        for p in defn.get("properties", []):
            for b in p.get("bindings", []):
                if b.get("classId") and b["classId"] not in class_ids:
                    issues.append({
                        "level": "error",
                        "type": "dangling",
                        "category": "属性",
                        "message": f"属性「{p['name']}」绑定的类「{b['classId']}」不存在",
                    })

        # 关系无端点
        for rel in defn.get("relations", []):
            if not rel.get("endpoints"):
                issues.append({
                    "level": "warning",
                    "type": "no_endpoint",
                    "category": "关系",
                    "message": f"关系「{rel['name']}」未定义任何端点",
                })

        # 属性无绑定
        for p in defn.get("properties", []):
            if not p.get("bindings"):
                issues.append({
                    "level": "warning",
                    "type": "no_binding",
                    "category": "属性",
                    "message": f"属性「{p['name']}」未绑定到任何类",
                })

        # 无实例类
        for c in defn.get("classes", []):
            has_children = any(cc.get("parentClassId") == c["id"] for cc in defn.get("classes", []))
            has_instances = any(inst.class_id == c["id"] for inst in db_instances)
            if not has_instances and not has_children:
                issues.append({
                    "level": "info",
                    "type": "no_instance",
                    "category": "类",
                    "message": f"类「{c.get('label') or c['name']}」当前无实例",
                })

        # ====== 数据校验 ======
        # 构建属性绑定索引
        class_bindings = {}
        for p in defn.get("properties", []):
            for b in p.get("bindings", []):
                cid = b.get("classId", "")
                if cid not in class_bindings:
                    class_bindings[cid] = []
                class_bindings[cid].append({"prop": p, "binding": b})

        for inst in db_instances:
            cls_info = class_map.get(inst.class_id, {})
            cls_name = cls_info.get("label") or cls_info.get("name", inst.class_id)
            bindings = class_bindings.get(inst.class_id, [])
            inst_data = inst.data or {}

            for bp in bindings:
                p = bp["prop"]
                b = bp["binding"]
                val = inst_data.get(p["id"]) or inst_data.get(p["name"])
                has_value = val is not None and val != ""

                # 必填检查
                if b.get("required") and not has_value:
                    issues.append({
                        "level": "error",
                        "type": "required",
                        "category": "实例",
                        "message": f"「{inst.name}」({cls_name}) 缺少必填属性「{p['name']}」",
                    })

                if not has_value:
                    continue

                cst = b.get("constraints", {}) or {}
                # 枚举值
                enum_vals = cst.get("enumValues", [])
                if isinstance(enum_vals, list) and enum_vals and str(val) not in [str(v) for v in enum_vals]:
                    issues.append({
                        "level": "error",
                        "type": "enum",
                        "category": "实例",
                        "message": f"「{inst.name}」的「{p['name']}={val}」不在枚举值范围内",
                    })

                # 数值范围
                try:
                    num_val = float(val)
                    if "minValue" in cst and cst["minValue"] is not None and num_val < cst["minValue"]:
                        issues.append({
                            "level": "error",
                            "type": "range",
                            "category": "实例",
                            "message": f"「{inst.name}」的「{p['name']}={val}」低于最小值 {cst['minValue']}",
                        })
                    if "maxValue" in cst and cst["maxValue"] is not None and num_val > cst["maxValue"]:
                        issues.append({
                            "level": "error",
                            "type": "range",
                            "category": "实例",
                            "message": f"「{inst.name}」的「{p['name']}={val}」超过最大值 {cst['maxValue']}",
                        })
                except (ValueError, TypeError):
                    pass

                # 字符串长度
                str_val = str(val)
                if "minLength" in cst and cst["minLength"] is not None and len(str_val) < int(cst["minLength"]):
                    issues.append({
                        "level": "warning",
                        "type": "range",
                        "category": "实例",
                        "message": f"「{inst.name}」的「{p['name']}」长度 {len(str_val)} 低于最小长度 {cst['minLength']}",
                    })
                if "maxLength" in cst and cst["maxLength"] is not None and len(str_val) > int(cst["maxLength"]):
                    issues.append({
                        "level": "warning",
                        "type": "range",
                        "category": "实例",
                        "message": f"「{inst.name}」的「{p['name']}」长度 {len(str_val)} 超过最大长度 {cst['maxLength']}",
                    })

                # 正则
                pattern = cst.get("pattern")
                if pattern:
                    import re
                    try:
                        if not re.match(pattern, str_val):
                            issues.append({
                                "level": "warning",
                                "type": "range",
                                "category": "实例",
                                "message": f"「{inst.name}」的「{p['name']}={val}」不匹配正则 {pattern}",
                            })
                    except re.error:
                        pass

            # 实例关系目标有效性
            for rel in (inst_data.get("_relations") or []):
                target_id = rel.get("targetInstanceId", "")
                if target_id and not any(i.id == target_id for i in db_instances):
                    issues.append({
                        "level": "warning",
                        "type": "link",
                        "category": "实例",
                        "message": f"「{inst.name}」的关系目标实例不存在",
                    })

        # ====== 计算健康度（百分比制） ======
        errors = [i for i in issues if i["level"] == "error"]
        warnings = [i for i in issues if i["level"] == "warning"]
        infos = [i for i in issues if i["level"] == "info"]
        total_entities = len(defn.get("classes", [])) + len(db_instances) + len(defn.get("relations", [])) + len(defn.get("properties", []))
        if total_entities > 0:
            error_rate = len(errors) / total_entities
            warning_rate = len(warnings) / total_entities
            info_rate = len(infos) / total_entities
            health = max(0, round(100 - error_rate * 100 - warning_rate * 40 - info_rate * 10))
        else:
            health = 100

        r.close()
        return {
            "healthScore": health,
            "errors": len(errors),
            "warnings": len(warnings),
            "infos": len(infos),
            "issues": issues,
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"校验失败: {traceback.format_exc()}")
    finally:
        try:
            os.unlink(tmp_path)
        except Exception:
            pass


async def _load_ontology(ontology_id: str, db: AsyncSession):
    """加载本体模型"""
    from uuid import UUID as _UUID
    try:
        uid = _UUID(ontology_id)
        result = await db.execute(select(Ontology).where(Ontology.id == uid))
        ontology = result.scalar_one_or_none()
    except ValueError:
        result = await db.execute(select(Ontology).where(Ontology.slug == ontology_id))
        ontology = result.scalar_one_or_none()
        if not ontology:
            result = await db.execute(select(Ontology).where(Ontology.name == ontology_id))
            ontology = result.scalar_one_or_none()
    if not ontology:
        raise HTTPException(status_code=404, detail="本体不存在")
    return ontology