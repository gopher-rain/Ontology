"""本体推理服务 — owlapy + HermiT DL 推理器"""
import tempfile, os, traceback
from collections import deque
from rdflib import Graph as RDFGraph
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
from app.database import get_db
from app.models.ontology import Ontology, Instance
from app.services.owl_export import export_turtle

router = APIRouter(prefix="/api/v1/reasoning", tags=["reasoning"])

REASONERS = ["HermiT", "Pellet", "JFact", "Openllet", "ELK"]


def _cleanup(tmp_path: str | None):
    if tmp_path:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass


async def _load_ontology(ontology_id: str, db: AsyncSession):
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


def _label(entity) -> str:
    if hasattr(entity, "label") and entity.label:
        labels = entity.label
        if isinstance(labels, list) and labels:
            for l in labels:
                val = str(l)
                if any("一" <= c <= "鿿" for c in val):
                    return val
            return str(labels[0])
        return str(labels)
    if hasattr(entity, "name"):
        return entity.name
    # owlapy IRI: 用 as_str() 获取完整 URI
    if hasattr(entity, "iri") and hasattr(entity.iri, "as_str"):
        return entity.iri.as_str().split("#")[-1]
    val = str(entity)
    if "#" in val:
        return val.split("#")[-1]
    if "/" in val:
        return val.rsplit("/", 1)[-1]
    return val


async def _get_reasoner(ontology_id: str, reasoner: str, db: AsyncSession):
    """加载本体, 导出 RDF/XML, 创建 SyncReasoner。返回 (reasoner, onto, tmp_path)"""
    ontology = await _load_ontology(ontology_id, db)
    inst_result = await db.execute(
        select(Instance).where(Instance.ontology_id == ontology.id).order_by(Instance.name)
    )
    instances = inst_result.scalars().all()

    ttl = export_turtle(ontology, list(instances))
    g = RDFGraph()
    g.parse(data=ttl, format="turtle")
    rdf_xml = g.serialize(format="xml")

    tmp = tempfile.NamedTemporaryFile(suffix=".owl", delete=False, mode="wb")
    tmp.write(rdf_xml.encode("utf-8"))
    tmp_path = tmp.name
    tmp.close()

    from owlapy.owl_reasoner import SyncReasoner
    try:
        r = SyncReasoner(tmp_path, reasoner=reasoner)
        onto = r.get_root_ontology()
        return r, onto, tmp_path
    except Exception:
        os.unlink(tmp_path)
        raise


# ============================================================
# Request / Response Models
# ============================================================

class ReasoningRequest(BaseModel):
    ontology_id: str
    reasoner: str = "HermiT"


class IndividualAnalysisRequest(BaseModel):
    ontology_id: str
    individual_iri: str
    reasoner: str = "HermiT"


class PathSearchRequest(BaseModel):
    ontology_id: str
    start_iri: str
    end_iri: str
    mode: str = "individual"
    reasoner: str = "HermiT"


class ClassAnalysisRequest(BaseModel):
    ontology_id: str
    class_iri: str
    reasoner: str = "HermiT"


class HypotheticalRequest(BaseModel):
    ontology_id: str
    source_iri: str
    relation_iri: str
    target_iri: str
    reasoner: str = "HermiT"


# ============================================================
# POST /run — 全局推理
# ============================================================

@router.post("/run")
async def run_reasoning(body: ReasoningRequest, db: AsyncSession = Depends(get_db)):
    if body.reasoner not in REASONERS:
        raise HTTPException(status_code=400, detail=f"不支持的推理器: {body.reasoner}")

    tmp_path = None
    try:
        r, onto, tmp_path = await _get_reasoner(body.ontology_id, body.reasoner, db)
        all_classes = list(onto.classes_in_signature())
        all_individuals = list(onto.individuals_in_signature())
        obj_props = list(onto.object_properties_in_signature())
        data_props = list(onto.data_properties_in_signature())

        # 构建标签映射（从数据库定义获取中文名）
        ontology_model = await _load_ontology(body.ontology_id, db)
        defn = ontology_model.definition or {}
        run_labels = {}
        for c in defn.get("classes", []):
            run_labels[f"http://ontology.local/ns#{c['id'].replace('-', '_')}"] = c.get("label") or c["name"]
        for rel in defn.get("relations", []):
            run_labels[f"http://ontology.local/ns#{rel['id'].replace('-', '_')}"] = rel["name"]
        for prop in defn.get("properties", []):
            run_labels[f"http://ontology.local/ns#{prop['id'].replace('-', '_')}"] = prop["name"]
        # 实例标签：seedId → 实例名
        db_instances = (await db.execute(
            select(Instance).where(Instance.ontology_id == ontology_model.id)
        )).scalars().all()
        for inst in db_instances:
            seed_id = (inst.data or {}).get("_seedId", "")
            if seed_id:
                run_labels[f"http://ontology.local/ns#{seed_id.replace('-', '_')}"] = inst.name

        def _run_label(entity) -> str:
            """解析实体标签，优先数据库中文名"""
            if hasattr(entity, "iri") and hasattr(entity.iri, "as_str"):
                key = entity.iri.as_str()
                if key in run_labels:
                    return run_labels[key]
                return key.split("#")[-1]
            return _run_label(entity)

        # --- 类层级 ---
        class_hierarchy = []
        for cls in all_classes:
            super_iris = [str(s.iri) for s in set(r.super_classes(cls, direct=True))]
            class_hierarchy.append({
                "iri": cls.iri.as_str(),
                "label": _run_label(cls),
                "superClasses": super_iris,
                "depth": len(super_iris),
            })

        # --- 推断子类 ---
        inferred_subclasses = []
        for cls in all_classes:
            all_supers = list(r.super_classes(cls, direct=False))
            direct_supers = list(r.super_classes(cls, direct=True))
            direct_iris = {str(s.iri) for s in direct_supers}
            for sup in all_supers:
                if str(sup.iri) not in direct_iris:
                    inferred_subclasses.append({
                        "child": _run_label(cls),
                        "childIri": str(cls.iri),
                        "parent": _run_label(sup),
                        "parentIri": str(sup.iri),
                    })

        # --- 个体类型推断 ---
        individual_inferences = []
        for ind in all_individuals:
            types = list(r.types(ind, direct=False))
            direct_types = list(r.types(ind, direct=True))
            direct_iris = {str(t.iri) for t in direct_types}
            inferred_types = [
                {"iri": str(t.iri), "label": _run_label(t)}
                for t in types if str(t.iri) not in direct_iris
            ]
            all_types = [{"iri": str(t.iri), "label": _run_label(t)} for t in types]
            if all_types:
                individual_inferences.append({
                    "name": _run_label(ind),
                    "iri": ind.iri.as_str(),
                    "typeCount": len(all_types),
                    "types": all_types,
                    "directTypes": [{"iri": str(t.iri), "label": _run_label(t)} for t in direct_types],
                    "inferredTypes": inferred_types,
                })

        # --- 一致性检验 ---
        issues = []

        # 不可满足类
        unsatisfiables = list(r.unsatisfiable_classes())
        if unsatisfiables:
            for cls in unsatisfiables:
                issues.append({
                    "level": "error",
                    "type": "unsatisfiable",
                    "class": _run_label(cls),
                    "message": f"类「{_run_label(cls)}」不可满足，本体存在逻辑矛盾",
                })

        # 等价类检测
        class_iris = {str(c.iri.as_str()): c for c in all_classes}
        checked = set()
        for cls in all_classes:
            equivs = list(r.equivalent_classes(cls))
            for eq in equivs:
                if str(eq.iri) != str(cls.iri) and str(eq.iri) not in checked:
                    issues.append({
                        "level": "warning",
                        "type": "equivalent",
                        "class": _run_label(cls),
                        "message": f"类「{_run_label(cls)}」与「{_run_label(eq)}」被推理为等价",
                    })
            checked.add(str(cls.iri))

        # 互斥冲突检测
        individuals_by_class = {}
        for ind in all_individuals:
            for t in r.types(ind, direct=False):
                key = str(t.iri)
                if key not in individuals_by_class:
                    individuals_by_class[key] = set()
                individuals_by_class[key].add(str(ind.iri))

        for cls in all_classes:
            disjoints = list(r.disjoint_classes(cls))
            for dj in disjoints:
                if str(dj.iri) > str(cls.iri):
                    cls_insts = individuals_by_class.get(str(cls.iri), set())
                    dj_insts = individuals_by_class.get(str(dj.iri), set())
                    overlap = cls_insts & dj_insts
                    if overlap:
                        issues.append({
                            "level": "error",
                            "type": "disjoint_conflict",
                            "class": _run_label(cls),
                            "message": f"互斥类「{_run_label(cls)}」和「{_run_label(dj)}」存在共同实例（{len(overlap)} 个）",
                        })

        # 孤立类
        for cls in all_classes:
            has_super = len(list(r.super_classes(cls, direct=True))) > 0
            has_sub = len(list(r.sub_classes(cls, direct=True))) > 0
            has_instances = len(list(r.instances(cls, direct=True))) > 0
            if not has_super and not has_sub and not has_instances and len(all_classes) > 5:
                issues.append({
                    "level": "warning",
                    "type": "isolated",
                    "class": _run_label(cls),
                    "message": f"类「{_run_label(cls)}」孤立，无继承或实例关联",
                })

        # --- 继承链 ---
        inheritance_chains = []
        for cls in all_classes:
            chain = []
            cur = cls
            visited = set()
            for _ in range(10):
                if str(cur.iri) in visited:
                    break
                visited.add(str(cur.iri))
                supers = list(r.super_classes(cur, direct=True))
                if not supers:
                    break
                chain.append({"iri": str(supers[0].iri), "label": _run_label(supers[0])})
                cur = supers[0]
            if len(chain) >= 2:
                inheritance_chains.append({
                    "from": _run_label(cls),
                    "chain": [c["label"] for c in chain],
                    "chainIris": [c["iri"] for c in chain],
                })

        # --- 隐式关系 ---
        implicit_relationships = []
        for r1 in obj_props:
            for r2 in obj_props:
                if str(r1.iri) == str(r2.iri):
                    continue
                r1_ranges = list(r.object_property_ranges(r1, direct=True))
                r2_domains = list(r.object_property_domains(r2, direct=True))
                for rng in r1_ranges:
                    for dom in r2_domains:
                        if str(rng.iri) == str(dom.iri):
                            r1_domains = list(r.object_property_domains(r1, direct=True))
                            r2_ranges = list(r.object_property_ranges(r2, direct=True))
                            for src in r1_domains:
                                for tgt in r2_ranges:
                                    if str(src.iri) != str(tgt.iri):
                                        implicit_relationships.append({
                                            "source": _run_label(src),
                                            "via": _run_label(r1),
                                            "mid": _run_label(rng),
                                            "via2": _run_label(r2),
                                            "target": _run_label(tgt),
                                        })
                            if len(implicit_relationships) >= 10:
                                break
                        if len(implicit_relationships) >= 10:
                            break
                    if len(implicit_relationships) >= 10:
                        break
                if len(implicit_relationships) >= 10:
                    break

        # --- 属性继承 ---
        inherited_properties = []
        for cls in all_classes[:15]:
            cls_iri = str(cls.iri)
            own_iris = set()
            for p in obj_props:
                domains = [str(d.iri) for d in r.object_property_domains(p, direct=True)]
                if cls_iri in domains:
                    own_iris.add(str(p.iri))
            for p in data_props:
                domains = [str(d.iri) for d in r.data_property_domains(p, direct=True)]
                if cls_iri in domains:
                    own_iris.add(str(p.iri))
            inherited = []
            for sup in r.super_classes(cls, direct=False):
                if str(sup.iri) == cls_iri:
                    continue
                sup_iri = str(sup.iri)
                for p in obj_props:
                    if str(p.iri) not in own_iris:
                        domains = [str(d.iri) for d in r.object_property_domains(p, direct=True)]
                        if sup_iri in domains:
                            inherited.append({"name": _run_label(p), "from": _run_label(sup), "type": "relation"})
                if len(inherited) >= 10:
                    break
            if inherited:
                inherited_properties.append({
                    "class": _run_label(cls),
                    "classIri": cls_iri,
                    "inherited": inherited[:10],
                })

        # --- 汇总 ---
        error_count = sum(1 for i in issues if i["level"] == "error")
        warning_count = sum(1 for i in issues if i["level"] == "warning")
        health = max(0, 100 - error_count * 15 - warning_count * 5)

        result = {
            "engine": body.reasoner,
            "summary": {
                "classes": len(all_classes),
                "objectProperties": len(obj_props),
                "dataProperties": len(data_props),
                "individuals": len(all_individuals),
                "inferredSubclasses": len(inferred_subclasses),
                "inferredTypes": len(individual_inferences),
                "inheritanceChains": len(inheritance_chains),
                "inheritedProperties": len(inherited_properties),
                "implicitRelationships": len(implicit_relationships),
                "issues": len(issues),
                "errors": error_count,
                "warnings": warning_count,
                "healthScore": health,
            },
            "classHierarchy": class_hierarchy,
            "inferredSubclasses": inferred_subclasses[:30],
            "individualInferences": individual_inferences,
            "inheritanceChains": inheritance_chains[:10],
            "inheritedProperties": inherited_properties,
            "implicitRelationships": implicit_relationships,
            "objPropList": [{"iri": p.iri.as_str(), "name": _run_label(p)} for p in obj_props],
            "issues": issues,
        }

        r.close()
        return result

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"推理失败: {str(e)}")

    finally:
        try:
            _cleanup(tmp_path)
        except Exception:
            pass


# ============================================================
# POST /individual — 个体完整画像
# ============================================================

@router.post("/individual")
async def individual_analysis(body: IndividualAnalysisRequest, db: AsyncSession = Depends(get_db)):
    if body.reasoner not in REASONERS:
        raise HTTPException(status_code=400, detail=f"不支持的推理器: {body.reasoner}")

    tmp_path = None
    try:
        r, onto, tmp_path = await _get_reasoner(body.ontology_id, body.reasoner, db)

        all_individuals = list(onto.individuals_in_signature())
        all_classes = list(onto.classes_in_signature())
        obj_props = list(onto.object_properties_in_signature())
        data_props = list(onto.data_properties_in_signature())

        # 加载数据库本体数据
        ontology_model = await _load_ontology(body.ontology_id, db)

        # 构建标签映射
        defn = ontology_model.definition or {}
        ind_labels_map = {}
        for c in defn.get("classes", []):
            ind_labels_map[f"http://ontology.local/ns#{c['id'].replace('-', '_')}"] = c.get("label") or c["name"]
        for rel in defn.get("relations", []):
            ind_labels_map[f"http://ontology.local/ns#{rel['id'].replace('-', '_')}"] = rel["name"]
        for prop in defn.get("properties", []):
            ind_labels_map[f"http://ontology.local/ns#{prop['id'].replace('-', '_')}"] = prop["name"]
        # 实例标签
        all_db_instances_result = await db.execute(select(Instance).where(Instance.ontology_id == ontology_model.id))
        all_db_instances = all_db_instances_result.scalars().all()
        for inst in all_db_instances:
            seed_id = (inst.data or {}).get("_seedId", "")
            if seed_id:
                ind_labels_map[f"http://ontology.local/ns#{seed_id.replace('-', '_')}"] = inst.name

        def _ilbl(iri: str) -> str:
            if iri in ind_labels_map:
                return ind_labels_map[iri]
            if "XMLSchema" in iri:
                return iri.split("#")[-1]
            return iri.split("#")[-1]

        # 找到目标个体（先查数据库获取 seedId，再匹配本体 IRI）
        db_inst_result = await db.execute(
            select(Instance).where(Instance.ontology_id == ontology_model.id, Instance.name == body.individual_iri)
        )
        db_inst = db_inst_result.scalar_one_or_none()
        target_iri = None
        if db_inst:
            seed_id = (db_inst.data or {}).get("_seedId", "")
            if seed_id:
                target_iri = f"http://ontology.local/ns#{seed_id.replace('-', '_')}"
        target = None
        if target_iri:
            for ind in all_individuals:
                if ind.iri.as_str() == target_iri:
                    target = ind
                    break
        if not target:
            raise HTTPException(status_code=404, detail=f"个体不存在: {body.individual_iri}")

        # 类型
        direct_types = list(r.types(target, direct=True))
        all_types = list(r.types(target, direct=False))
        # 区分：声明类型（TTL中显式声明）、domain/range推理类型、继承类型
        asserted_iris = set()
        # 从实例数据中获取显式声明的类型
        if db_inst:
            cls_iri = f"http://ontology.local/ns#{db_inst.class_id.replace('-', '_')}"
            asserted_iris.add(cls_iri)
        direct_iris = {t.iri.as_str() for t in direct_types}
        all_iris = {t.iri.as_str() for t in all_types}
        # 显式声明 = 与数据库 class_id 匹配
        # domain/range 推理 = direct_types 中非显式声明的
        # 继承类型 = all_types 中非 direct 的
        domain_inferred = [t for t in direct_types if t.iri.as_str() not in asserted_iris]
        inherited_types = [t for t in all_types if t.iri.as_str() not in direct_iris]

        # 类型链
        type_chain = []
        if direct_types:
            cur = direct_types[0]
            visited = set()
            for _ in range(10):
                if cur.iri.as_str() in visited:
                    break
                visited.add(cur.iri.as_str())
                type_chain.append({"iri": cur.iri.as_str(), "label": _ilbl(cur.iri.as_str()), "depth": len(type_chain)})
                supers = list(r.super_classes(cur, direct=True))
                if not supers:
                    break
                cur = supers[0]

        # 继承属性
        inherited_properties = []
        own_iris = set()
        for p in obj_props:
            domains = [d.iri.as_str() for d in r.object_property_domains(p, direct=True)]
            for t in all_types:
                if t.iri.as_str() in domains:
                    own_iris.add(p.iri.as_str())
        for p in data_props:
            domains = [d.iri.as_str() for d in r.data_property_domains(p, direct=True)]
            for t in all_types:
                if t.iri.as_str() in domains:
                    own_iris.add(p.iri.as_str())
        for t in all_types:
            for sup in r.super_classes(t, direct=False):
                if sup.iri.as_str() == t.iri.as_str():
                    continue
                sup_iri = sup.iri.as_str()
                for p in obj_props:
                    if p.iri.as_str() not in own_iris:
                        domains = [d.iri.as_str() for d in r.object_property_domains(p, direct=True)]
                        if sup_iri in domains:
                            inherited_properties.append({
                                "name": _ilbl(p.iri.as_str()), "from": _ilbl(sup.iri.as_str()), "type": "relation",
                            })
                if len(inherited_properties) >= 10:
                    break
            if len(inherited_properties) >= 10:
                break

        # 对象关系（仅返回实例数据中实际存在的关系）
        object_relations = []
        inst_rels = (db_inst.data or {}).get("_relations", []) if db_inst else []
        for rel in inst_rels:
            rel_id = rel.get("relationId", "")
            target_id = rel.get("targetInstanceId", "")
            if not rel_id or not target_id:
                continue
            # 查找关系名称
            rel_def = next((r for r in defn.get("relations", []) if r["id"] == rel_id), None)
            rel_name = rel_def["name"] if rel_def else rel_id
            # 查找目标实例名称
            target_name = target_id
            for mi in all_db_instances:
                if (mi.data or {}).get("_seedId", "") == target_id:
                    target_name = mi.name
                    break
            object_relations.append({
                "relation": rel_name,
                "relationIri": f"http://ontology.local/ns#{rel_id.replace('-', '_')}",
                "target": target_name,
                "targetIri": f"http://ontology.local/ns#{target_id.replace('-', '_')}",
            })

        # 约束验证（含父类继承）
        constraint_issues = []
        class_iris = [t.iri.as_str() for t in all_types]
        inst_data = db_inst.data if db_inst else {}
        # 构建属性名 → 绑定信息映射（含父类链）
        classes_map = {c["id"]: c for c in defn.get("classes", [])}
        inst_class_id = db_inst.class_id if db_inst else ""
        # 收集当前类 + 所有父类的 classId
        all_class_ids = {inst_class_id}
        cur_id = inst_class_id
        while cur_id and cur_id in classes_map:
            all_class_ids.add(cur_id)
            cur_id = classes_map[cur_id].get("parentClassId", "")

        for p in defn.get("properties", []):
            for b in p.get("bindings", []):
                bid = b.get("classId", "")
                if bid not in all_class_ids:
                    continue
                is_inherited = bid != inst_class_id
                source_cls = p["name"] if not is_inherited else f"{p['name']}(来自{classes_map.get(bid, {}).get('label', bid)})"
                val = inst_data.get(p["name"], None)
                c = b.get("constraints", {}) or {}
                if b.get("required") and (val is None or val == ""):
                    constraint_issues.append({
                        "type": "required_missing",
                        "property": p["name"],
                        "source": f"继承自「{classes_map.get(bid, {}).get('label', bid)}」" if is_inherited else "当前类",
                        "message": f"必填属性「{p['name']}」缺失" + (f"（继承自「{classes_map.get(bid, {}).get('label', bid)}」）" if is_inherited else ""),
                    })
                if val is not None and val != "":
                    if c.get("minLength") is not None and len(str(val)) < int(c["minLength"]):
                        constraint_issues.append({
                            "type": "min_length",
                            "property": p["name"],
                            "source": f"继承自「{classes_map.get(bid, {}).get('label', bid)}」" if is_inherited else "当前类",
                            "message": f"「{p['name']}」={val}，长度不足（要求≥{c['minLength']}，实际{len(str(val))}）",
                        })
                    if c.get("maxLength") is not None and len(str(val)) > int(c["maxLength"]):
                        constraint_issues.append({
                            "type": "max_length",
                            "property": p["name"],
                            "source": f"继承自「{classes_map.get(bid, {}).get('label', bid)}」" if is_inherited else "当前类",
                            "message": f"「{p['name']}」={val}，长度超出（要求≤{c['maxLength']}，实际{len(str(val))}）",
                        })
                    if c.get("enumValues") and isinstance(c["enumValues"], list) and str(val) not in c["enumValues"]:
                        constraint_issues.append({
                            "type": "enum_violation",
                            "property": p["name"],
                            "source": f"继承自「{classes_map.get(bid, {}).get('label', bid)}」" if is_inherited else "当前类",
                            "message": f"「{p['name']}」={val}，不在枚举范围（允许: {', '.join(c['enumValues'])}）",
                        })

        # 画像完整度（含父类）
        total_expected = 0
        filled_count = 0
        for p in defn.get("properties", []):
            for b in p.get("bindings", []):
                if b.get("classId", "") in all_class_ids:
                    total_expected += 1
                    val = inst_data.get(p["name"], None)
                    if val is not None and val != "":
                        filled_count += 1
                    break  # 一个属性只计算一次
        completeness = round(filled_count / total_expected * 100) if total_expected > 0 else 100

        # 互斥冲突
        disjoint_issues = []
        for i, t1 in enumerate(all_types):
            for t2 in all_types[i + 1:]:
                for dj in r.disjoint_classes(t1):
                    if dj.iri.as_str() == t2.iri.as_str():
                        disjoint_issues.append({
                            "class1": _ilbl(t1.iri.as_str()),
                            "class2": _ilbl(t2.iri.as_str()),
                            "message": f"实例同时属于互斥类「{_ilbl(t1.iri.as_str())}」和「{_ilbl(t2.iri.as_str())}」",
                        })

        # 传递闭包（属性链 + 实例路径）
        transitive_relations = []
        visited_props = set()
        # 获取实例的实际关系数据
        inst_rels = (db_inst.data or {}).get("_relations", []) if db_inst else []
        inst_targets = {}
        for rel in inst_rels:
            rel_id = rel.get("relationId", "")
            target_id = rel.get("targetInstanceId", "")
            if rel_id:
                inst_targets[rel_id] = target_id

        for p1 in obj_props:
            for p2 in obj_props:
                if p1.iri.as_str() == p2.iri.as_str():
                    continue
                p1_ranges = [rng.iri.as_str() for rng in r.object_property_ranges(p1, direct=True)]
                p2_domains = [d.iri.as_str() for d in r.object_property_domains(p2, direct=True)]
                p1_domains = [d.iri.as_str() for d in r.object_property_domains(p1, direct=True)]
                p2_ranges = [rng.iri.as_str() for rng in r.object_property_ranges(p2, direct=True)]
                p1_ranges_set = set(p1_ranges)
                p2_domains_set = set(p2_domains)
                p2_ranges_set = set(p2_ranges)
                p1_domains_set = set(p1_domains)
                if any(rr in p2_domains for rr in p1_ranges):
                    key = f"{p1.iri.as_str()}|{p2.iri.as_str()}"
                    if key in visited_props:
                        continue
                    visited_props.add(key)
                    # 查找实际实例路径
                    p1_seed_id = next((pr["id"] for pr in defn.get("relations", [])
                        if f"http://ontology.local/ns#{pr['id'].replace('-', '_')}" == p1.iri.as_str()), None)
                    p2_seed_id = next((pr["id"] for pr in defn.get("relations", [])
                        if f"http://ontology.local/ns#{pr['id'].replace('-', '_')}" == p2.iri.as_str()), None)

                    mid_instance = None
                    final_instance = None
                    source_instance = None
                    # 实例在 source 位置
                    if any(c in p1_domains_set for c in class_iris):
                        source_instance = db_inst.name
                    # 实例在 mid 位置
                    if any(c in p1_ranges_set for c in class_iris):
                        mid_instance = db_inst.name
                        # 实例在 mid，找 P2 的下一跳
                        if p2_seed_id and p2_seed_id in inst_targets:
                            tgt_id = inst_targets[p2_seed_id]
                            for mi in all_db_instances:
                                if (mi.data or {}).get("_seedId", "") == tgt_id:
                                    final_instance = mi.name
                                    break
                    # 实例在 target 位置
                    if any(c in p2_ranges_set for c in class_iris):
                        final_instance = db_inst.name
                    # 实例在 P1 source 时，trace P1 下一跳
                    if source_instance and p1_seed_id and p1_seed_id in inst_targets:
                        mid_inst_id = inst_targets[p1_seed_id]
                        for mi in all_db_instances:
                            if (mi.data or {}).get("_seedId", "") == mid_inst_id:
                                mid_instance = mi.name
                                mid_rels = (mi.data or {}).get("_relations", [])
                                for mr in mid_rels:
                                    if mr.get("relationId") == p2_seed_id:
                                        tgt_id = mr.get("targetInstanceId", "")
                                        for ti in all_db_instances:
                                            if (ti.data or {}).get("_seedId", "") == tgt_id:
                                                final_instance = ti.name
                                                break
                                break
                    # 只保留与当前实例的类相关的链（与类推理一致）
                    is_relevant = p1_seed_id in inst_targets or p2_seed_id in inst_targets
                    if not is_relevant:
                        if not any(c in p1_ranges_set for c in class_iris) \
                           and not any(c in p2_domains_set for c in class_iris) \
                           and not any(c in p2_ranges_set for c in class_iris) \
                           and not any(c in p1_domains_set for c in class_iris):
                            continue
                    transitive_relations.append({
                        "via": _ilbl(p1.iri.as_str()),
                        "then": _ilbl(p2.iri.as_str()),
                        "mid": _ilbl(p1_ranges[0]),
                        "source": _ilbl(p1_domains[0]) if p1_domains else "",
                        "target": _ilbl(p2_ranges[0]) if p2_ranges else "",
                        "sourceInstance": source_instance or "",
                        "midInstance": mid_instance or "",
                        "finalInstance": final_instance or "",
                    })
                    if len(transitive_relations) >= 99:
                        break
            if len(transitive_relations) >= 99:
                break

        # 计算声明属性 vs 继承属性
        inst_class_id = db_inst.class_id if db_inst else ""
        own_prop_names = set()
        for p in defn.get("properties", []):
            for b in p.get("bindings", []):
                if b.get("classId", "") == inst_class_id:
                    own_prop_names.add(p["name"])

        # 基数约束校验
        cardinality_issues = []
        for p in obj_props:
            prop_domains = [d.iri.as_str() for d in r.object_property_domains(p, direct=False)]
            # 过滤掉 Thing
            prop_domains = [d for d in prop_domains if 'Thing' not in d]
            if not any(d in class_iris for d in prop_domains):
                continue
            rel_def = next((rd for rd in defn.get("relations", [])
                if f"http://ontology.local/ns#{rd['id'].replace('-', '_')}" == p.iri.as_str()), None)
            if not rel_def:
                continue
            for ep in rel_def.get("endpoints", []):
                for rst in ep.get("restrictions", []):
                    if rst.get("type") == "minCardinality":
                        min_n = int(rst.get("cardinality", 0))
                        actual_count = sum(1 for rel in inst_rels if rel.get("relationId") == rel_def["id"])
                        if actual_count < min_n:
                            cardinality_issues.append({
                                "property": _ilbl(p.iri.as_str()),
                                "type": "min_cardinality",
                                "message": f"「{_ilbl(p.iri.as_str())}」至少需要{min_n}个关联，当前{actual_count}个",
                            })

        # 反向关系补全
        inverse_relations = []
        for p in obj_props:
            rel_def = next((rd for rd in defn.get("relations", [])
                if f"http://ontology.local/ns#{rd['id'].replace('-', '_')}" == p.iri.as_str()), None)
            if not rel_def or not rel_def.get("inverseRelationId"):
                continue
            inv_def = next((rd for rd in defn.get("relations", []) if rd["id"] == rel_def["inverseRelationId"]), None)
            if not inv_def:
                continue
            for rel in inst_rels:
                if rel.get("relationId") == rel_def["id"]:
                    tgt_id = rel.get("targetInstanceId", "")
                    for mi in all_db_instances:
                        mi_seed = (mi.data or {}).get("_seedId", "")
                        for mr in (mi.data or {}).get("_relations", []):
                            if mr.get("relationId") == inv_def["id"] and mr.get("targetInstanceId") == mi_seed:
                                inverse_relations.append({
                                    "relation": _ilbl(p.iri.as_str()),
                                    "inverse": inv_def["name"],
                                    "target": mi.name,
                                    "message": f"{mi.name} ←[{inv_def['name']}]← {db_inst.name}",
                                })
                                break
                    if len(inverse_relations) >= 5:
                        break
            if len(inverse_relations) >= 5:
                break

        # 属性值列表（含父类继承，无值显示空）
        inst_data = db_inst.data if db_inst else {}
        inst_class_id = db_inst.class_id if db_inst else ""
        classes_map = {c["id"]: c for c in defn.get("classes", [])}
        all_class_ids = {inst_class_id}
        cur_id = inst_class_id
        while cur_id and cur_id in classes_map:
            all_class_ids.add(cur_id)
            cur_id = classes_map[cur_id].get("parentClassId", "")
        # 收集子类自有属性名
        own_names = set()
        for p in defn.get("properties", []):
            for b in p.get("bindings", []):
                if b.get("classId", "") == inst_class_id:
                    own_names.add(p["name"])
        # 按优先级收集所有属性（子类覆盖父类）
        seen = set()
        all_prop_values = []
        for p in defn.get("properties", []):
            for b in p.get("bindings", []):
                if b.get("classId", "") in all_class_ids and p["name"] not in seen:
                    seen.add(p["name"])
                    val = inst_data.get(p["name"], None)
                    all_prop_values.append({
                        "name": p["name"],
                        "value": str(val) if val is not None and val != "" else "",
                        "inherited": b.get("classId") != inst_class_id and p["name"] not in own_names,
                    })
                    break  # 只取第一个匹配的 binding

        result = {
            "name": _ilbl(target.iri.as_str()),
            "iri": target.iri.as_str(),
            "propertyValues": all_prop_values,
            "directTypes": [{"iri": t.iri.as_str(), "label": _ilbl(t.iri.as_str())} for t in direct_types if t.iri.as_str() in asserted_iris],
            "inferredTypes": [{
                "iri": t.iri.as_str(),
                "label": _ilbl(t.iri.as_str()),
                "chain": [
                    c for c in ([
                        {"type": "domain", "explain": f"定义域推理: {_ilbl(p.iri.as_str())}的定义域包含{_ilbl(t.iri.as_str())}"}
                        for p in obj_props
                        if t.iri.as_str() in [d.iri.as_str() for d in r.object_property_domains(p, direct=True)]
                    ] + [
                        {"type": "range", "explain": f"值域推理: {_ilbl(p.iri.as_str())}的值域包含{_ilbl(t.iri.as_str())}"}
                        for p in obj_props
                        if t.iri.as_str() in [rng.iri.as_str() for rng in r.object_property_ranges(p, direct=True)]
                    ])
                ][:2] or [
                    # 类层级继承链：找到类型在 typeChain 中的位置
                    {"type": "hierarchy", "explain": f"继承链: {' → '.join(tc['label'] for tc in type_chain[:idx+1])}"}
                    if (idx := next((i for i, tc in enumerate(type_chain) if tc['iri'] == t.iri.as_str()), None)) is not None
                    else {"type": "hierarchy", "explain": "继承自父类"}
                ],
            } for t in domain_inferred + inherited_types],
            "typeChain": type_chain,
            "inheritedProperties": inherited_properties[:10],
            "objectRelations": object_relations[:20],
            "implicitConstraints": [],
            "constraintIssues": constraint_issues,
            "completeness": {"filled": filled_count, "total": total_expected, "percent": completeness},
            "disjointIssues": disjoint_issues,
            "transitiveRelations": transitive_relations,
            "cardinalityIssues": cardinality_issues,
            "inverseRelations": inverse_relations,
        }

        r.close()
        return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"个体分析失败: {str(e)}")
    finally:
        try:
            _cleanup(tmp_path)
        except Exception:
            pass


# ============================================================
# POST /path — BFS 路径搜索
# ============================================================

@router.post("/path")
async def path_search(body: PathSearchRequest, db: AsyncSession = Depends(get_db)):
    if body.reasoner not in REASONERS:
        raise HTTPException(status_code=400, detail=f"不支持的推理器: {body.reasoner}")

    tmp_path = None
    try:
        r, onto, tmp_path = await _get_reasoner(body.ontology_id, body.reasoner, db)

        all_classes = list(onto.classes_in_signature())
        all_individuals = list(onto.individuals_in_signature())
        obj_props = list(onto.object_properties_in_signature())

        # 构建标签映射（从数据库获取名称，类/关系用定义，实例用 name 字段）
        ontology_model = await _load_ontology(body.ontology_id, db)
        defn = ontology_model.definition or {}
        db_label_map = {}
        for c in defn.get("classes", []):
            db_label_map[f"http://ontology.local/ns#{c['id'].replace('-', '_')}"] = c.get("label") or c["name"]
        for rel in defn.get("relations", []):
            db_label_map[f"http://ontology.local/ns#{rel['id'].replace('-', '_')}"] = rel["name"]
        for prop in defn.get("properties", []):
            db_label_map[f"http://ontology.local/ns#{prop['id'].replace('-', '_')}"] = prop["name"]
        db_instances = (await db.execute(
            select(Instance).where(Instance.ontology_id == ontology_model.id)
        )).scalars().all()
        for inst in db_instances:
            seed_id = (inst.data or {}).get("_seedId", "")
            if seed_id:
                db_label_map[f"http://ontology.local/ns#{seed_id.replace('-', '_')}"] = inst.name

        def _path_label(entity) -> str:
            if hasattr(entity, "iri") and hasattr(entity.iri, "as_str"):
                key = entity.iri.as_str()
                if key in db_label_map:
                    return db_label_map[key]
            return _label(entity)

        # 构建邻接图: iri → [(relation_iri, relation_label, target_iri, target_label)]
        graph = {}
        entity_labels = {}

        for cls in all_classes:
            entity_labels[cls.iri.as_str()] = _path_label(cls)
        for ind in all_individuals:
            entity_labels[ind.iri.as_str()] = _path_label(ind)

        # 辅助函数：解析类表达式为具体类 IRI 列表（处理 owl:unionOf 匿名类）
        def _resolve_class_iris(expr) -> list:
            """解析 OWL 类表达式，返回具体类 IRI 列表"""
            tname = type(expr).__name__
            # 命名类：直接返回 IRI
            if tname == 'OWLClass':
                return [expr.iri.as_str()]
            # 匿名类（unionOf 等）：递归获取操作数
            if hasattr(expr, 'operands'):
                result = []
                for op in expr.operands():
                    result.extend(_resolve_class_iris(op))
                return result
            # 其他情况尝试 as_str
            if hasattr(expr, 'iri') and hasattr(expr.iri, 'as_str'):
                val = expr.iri.as_str()
                if val and not val.startswith('_:'):
                    return [val]
            return []

        # 类级关系：用推理引擎获取 domain/range，解析 unionOf 匿名类
        for p in obj_props:
            for dom_expr in r.object_property_domains(p, direct=True):
                dom_iris = _resolve_class_iris(dom_expr)
                for rng_expr in r.object_property_ranges(p, direct=True):
                    rng_iris = _resolve_class_iris(rng_expr)
                    for dom_iri in dom_iris:
                        if dom_iri not in graph:
                            graph[dom_iri] = []
                        for rng_iri in rng_iris:
                            graph[dom_iri].append({
                                "relationIri": p.iri.as_str(),
                                "relationLabel": _path_label(p),
                                "target": rng_iri,
                                "targetLabel": entity_labels.get(rng_iri, rng_iri),
                            })

        # 实例级连接：实例 ↔ 类型（所有涉及实例的模式都需要）
        if body.mode in ('individual', 'class-instance', 'instance-class'):
            for ind in all_individuals:
                ind_iri = ind.iri.as_str()
                if ind_iri not in graph:
                    graph[ind_iri] = []
                for t in r.types(ind, direct=True):
                    t_iri = t.iri.as_str()
                    if t_iri not in graph:
                        graph[t_iri] = []
                    # 实例 → 类型
                    graph[ind_iri].append({
                        "relationIri": "rdf:type",
                        "relationLabel": "类型",
                        "target": t_iri,
                        "targetLabel": entity_labels.get(t_iri, t_iri),
                    })
                    # 类型 → 实例（反向）
                    graph[t_iri].append({
                        "relationIri": "rdf:type",
                        "relationLabel": "实例",
                        "target": ind_iri,
                        "targetLabel": entity_labels.get(ind_iri, ind_iri),
                    })

        # BFS
        inst_iri_set = {ind.iri.as_str() for ind in all_individuals}
        paths = []
        queue = deque([(body.start_iri, [])])  # (current_iri, edges_so_far)
        visited = set()

        while queue and len(paths) < 5:
            cur, edges = queue.popleft()
            if cur in visited or len(edges) >= 4:
                continue
            visited.add(cur)

            if cur == body.end_iri and edges:
                # 判断节点类型：类 IRI 不含 "#" 后的 seedId 前缀，实例 IRI 含 seedId
                def _node_type(iri: str) -> str:
                    if iri in inst_iri_set:
                        return "individual"
                    return "class"
                nodes = [{"iri": body.start_iri, "label": entity_labels.get(body.start_iri, body.start_iri), "type": _node_type(body.start_iri)}]
                for e in edges:
                    nodes.append({"iri": e["target"], "label": e["targetLabel"], "type": _node_type(e["target"])})
                paths.append({
                    "length": len(edges),
                    "nodes": nodes,
                    "edges": [{"relation": e["relationLabel"], "relationIri": e["relationIri"], "direction": "forward"} for e in edges],
                })
                continue

            for edge in graph.get(cur, []):
                if edge["target"] not in visited:
                    queue.append((edge["target"], edges + [edge]))

        result = {"paths": paths}
        r.close()
        return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"路径搜索失败: {str(e)}")
    finally:
        try:
            _cleanup(tmp_path)
        except Exception:
            pass


# ============================================================
# POST /class — 类聚焦分析
# ============================================================

@router.post("/class")
async def class_analysis(body: ClassAnalysisRequest, db: AsyncSession = Depends(get_db)):
    if body.reasoner not in REASONERS:
        raise HTTPException(status_code=400, detail=f"不支持的推理器: {body.reasoner}")

    tmp_path = None
    try:
        r, onto, tmp_path = await _get_reasoner(body.ontology_id, body.reasoner, db)

        all_classes = list(onto.classes_in_signature())
        all_individuals = list(onto.individuals_in_signature())
        obj_props = list(onto.object_properties_in_signature())
        data_props = list(onto.data_properties_in_signature())

        # 找到目标类
        target = None
        for cls in all_classes:
            if cls.iri.as_str() == body.class_iri:
                target = cls
                break
        if not target:
            # 调试：列出前几个 IRI
            sample = [cls.iri.as_str() for cls in all_classes[:3]]
            raise HTTPException(status_code=404, detail=f"类不存在，已加载 {len(all_classes)} 个类，示例: {sample}")

        cls_iri = target.iri.as_str()

        # 等价类
        equivalent_classes = []
        for eq in r.equivalent_classes(target):
            if eq.iri.as_str() != cls_iri:
                equivalent_classes.append({"iri": eq.iri.as_str(), "label": _label(eq)})

        # 互斥类
        disjoint_classes = []
        for dj in r.disjoint_classes(target):
            if dj.iri.as_str() != cls_iri:
                disjoint_classes.append({"iri": dj.iri.as_str(), "label": _label(dj)})

        # 直接/推断实例（从数据库精确统计）
        ontology_model = await _load_ontology(body.ontology_id, db)
        inst_count = await db.execute(select(Instance).where(Instance.ontology_id == ontology_model.id))
        db_instances = inst_count.scalars().all()
        direct_instances = []
        for i in db_instances:
            db_iri = f"http://ontology.local/ns#{i.class_id.replace('-', '_')}"
            if db_iri == cls_iri:
                direct_instances.append({"iri": f"http://ontology.local/ns#{str(i.id).replace('-', '_')}", "label": i.name})
        all_instances = []
        for inst in r.instances(target, direct=False):
            if inst.iri.as_str() not in {d["iri"] for d in direct_instances}:
                all_instances.append({"iri": inst.iri.as_str(), "label": _label(inst)})

        # 构建完整标签映射（从数据库定义获取中文名）
        defn = ontology_model.definition or {}

        # XSD 类型友好名称
        XSD_LABELS = {
            "http://www.w3.org/2001/XMLSchema#string": "字符串",
            "http://www.w3.org/2001/XMLSchema#integer": "整数",
            "http://www.w3.org/2001/XMLSchema#decimal": "小数",
            "http://www.w3.org/2001/XMLSchema#boolean": "布尔",
            "http://www.w3.org/2001/XMLSchema#date": "日期",
            "http://www.w3.org/2001/XMLSchema#dateTime": "日期时间",
        }

        # Thing IRI
        THING_IRI = "http://www.w3.org/2002/07/owl#Thing"

        labels_map = {}
        for c in defn.get("classes", []):
            labels_map[f"http://ontology.local/ns#{c['id'].replace('-', '_')}"] = c.get("label") or c["name"]
        for rel in defn.get("relations", []):
            labels_map[f"http://ontology.local/ns#{rel['id'].replace('-', '_')}"] = rel["name"]
        for prop in defn.get("properties", []):
            labels_map[f"http://ontology.local/ns#{prop['id'].replace('-', '_')}"] = prop["name"]

        # 补充 owlapy 的实体标签
        def _friendly_label(iri_str: str) -> str:
            if iri_str == THING_IRI:
                return None  # 过滤掉 Thing
            if iri_str in XSD_LABELS:
                return XSD_LABELS[iri_str]
            if iri_str in labels_map:
                return labels_map[iri_str]
            return iri_str.split("#")[-1]

        for c in all_classes:
            key = c.iri.as_str()
            if key not in labels_map:
                labels_map[key] = _label(c)
        for p in obj_props:
            key = p.iri.as_str()
            if key not in labels_map:
                labels_map[key] = _label(p)
        for p in data_props:
            key = p.iri.as_str()
            if key not in labels_map:
                labels_map[key] = _label(p)
        for ind in all_individuals:
            key = ind.iri.as_str()
            if key not in labels_map:
                labels_map[key] = _label(ind)

        # 自有属性（从 reasoner 获取，同时解析 unionOf domain）
        own_properties = []
        own_prop_names = set()
        # 先收集直接 domain 和 range 的属性
        for p in obj_props:
            if cls_iri in [d.iri.as_str() for d in r.object_property_domains(p, direct=True)]:
                own_prop_names.add(p.iri.as_str())
            if cls_iri in [rng.iri.as_str() for rng in r.object_property_ranges(p, direct=True)]:
                own_prop_names.add(p.iri.as_str())
        for p in data_props:
            if cls_iri in [d.iri.as_str() for d in r.data_property_domains(p, direct=True)]:
                own_prop_names.add(p.iri.as_str())
        # 如果 reasoner 的 direct domain 没找到，用数据库定义补充
        if not own_prop_names:
            cls_short_id = cls_iri.split("#")[-1].replace("_", "-")
            for rel in defn.get("relations", []):
                for ep in rel.get("endpoints", []):
                    if ep.get("sourceClassId") == cls_short_id or ep.get("targetClassId") == cls_short_id:
                        own_prop_names.add(f"http://ontology.local/ns#{rel['id'].replace('-', '_')}")
            for p in defn.get("properties", []):
                for b in p.get("bindings", []):
                    if b.get("classId") == cls_short_id:
                        own_prop_names.add(f"http://ontology.local/ns#{p['id'].replace('-', '_')}")

        # 关系属性
        # 获取父类 IRI，用于准确判断继承（只有来自父类的属性才算继承）
        parent_iris = {sup.iri.as_str() for sup in r.super_classes(cls, direct=True)}
        for p in obj_props:
            domains = [d.iri.as_str() for d in r.object_property_domains(p, direct=False)]
            prop_ranges = [rng.iri.as_str() for rng in r.object_property_ranges(p, direct=False)]
            if cls_iri in domains:
                is_inherited = p.iri.as_str() not in own_prop_names
                if is_inherited and parent_iris:
                    direct_domains = {d.iri.as_str() for d in r.object_property_domains(p, direct=True)}
                    is_inherited = bool(parent_iris & direct_domains)
                own_properties.append({
                    "name": _friendly_label(p.iri.as_str()), "iri": p.iri.as_str(), "type": "object",
                    "direction": "outgoing",
                    "inherited": is_inherited,
                    "ranges": [r for r in [_friendly_label(r) for r in prop_ranges] if r],
                })
            elif cls_iri in prop_ranges:
                is_inherited = p.iri.as_str() not in own_prop_names
                if is_inherited and parent_iris:
                    direct_domains = {d.iri.as_str() for d in r.object_property_domains(p, direct=True)}
                    is_inherited = bool(parent_iris & direct_domains)
                own_properties.append({
                    "name": _friendly_label(p.iri.as_str()), "iri": p.iri.as_str(), "type": "object",
                    "direction": "incoming",
                    "inherited": is_inherited,
                    "ranges": [d for d in [_friendly_label(d) for d in domains] if d],
                })
        # 数据属性：从 reasoner domain 获取，兜底用数据库
        for p in data_props:
            domains = [d.iri.as_str() for d in r.data_property_domains(p, direct=False)]
            if cls_iri in domains:
                is_inherited = p.iri.as_str() not in own_prop_names
                if is_inherited and parent_iris:
                    direct_domains = {d.iri.as_str() for d in r.data_property_domains(p, direct=True)}
                    is_inherited = bool(parent_iris & direct_domains)
                ranges = [_friendly_label(rng.iri.as_str()) for rng in r.data_property_ranges(p, direct=False)]
                ranges = [r for r in ranges if r]
                own_properties.append({
                    "name": _friendly_label(p.iri.as_str()), "iri": p.iri.as_str(), "type": "data",
                    "inherited": is_inherited,
                    "ranges": ranges,
                })
        # 如果 reasoner 没找到数据属性，用数据库定义补充（含父类继承）
        if not any(p["type"] == "data" for p in own_properties):
            DATA_TYPE_LABELS_CN = {"text": "字符串", "integer": "整数", "decimal": "小数", "boolean": "布尔", "date": "日期", "datetime": "日期时间"}
            cls_short_id = cls_iri.split("#")[-1].replace("_", "-")
            all_class_ids = {cls_short_id}
            classes_map = {c["id"]: c for c in defn.get("classes", [])}
            cur_id = cls_short_id
            while cur_id and cur_id in classes_map:
                all_class_ids.add(cur_id)
                cur_id = classes_map[cur_id].get("parentClassId", "")
            # 按父类优先顺序收集属性（子类覆盖父类同名属性）
            seen_props = set()
            # 先收集子类自己的属性名，用于判断继承
            own_prop_names_db = set()
            for p in defn.get("properties", []):
                for b in p.get("bindings", []):
                    if b.get("classId", "") == cls_short_id:
                        own_prop_names_db.add(p["name"])

            for p in defn.get("properties", []):
                for b in p.get("bindings", []):
                    bid = b.get("classId", "")
                    if bid in all_class_ids and p["name"] not in seen_props:
                        seen_props.add(p["name"])
                        is_inherited = bid != cls_short_id and p["name"] not in own_prop_names_db
                        own_properties.append({
                            "name": p["name"],
                            "iri": f"http://ontology.local/ns#{p['id'].replace('-', '_')}",
                            "type": "data",
                            "inherited": is_inherited,
                            "ranges": [DATA_TYPE_LABELS_CN.get(p.get("dataType", "text"), p.get("dataType", "text"))],
                        })

        # TBox 属性层级推导
        property_hierarchy = {"subProperties": [], "equivalentProperties": [], "inverse": [], "chains": []}
        related_props = [p for p in obj_props if cls_iri in [d.iri.as_str() for d in r.object_property_domains(p, direct=False)] or cls_iri in [rng.iri.as_str() for rng in r.object_property_ranges(p, direct=False)]]
        for p in related_props:
            # 子属性
            for sub in r.sub_object_properties(p, direct=True):
                if sub.iri.as_str() != p.iri.as_str():
                    property_hierarchy["subProperties"].append({"parent": _friendly_label(p.iri.as_str()), "child": _friendly_label(sub.iri.as_str())})
            # 等价属性
            for eq in r.equivalent_object_properties(p):
                if eq.iri.as_str() != p.iri.as_str():
                    property_hierarchy["equivalentProperties"].append({"prop1": _friendly_label(p.iri.as_str()), "prop2": _friendly_label(eq.iri.as_str())})

        # 从 RBox 公理中提取逆属性
        for ax in onto.get_rbox_axioms():
            t = type(ax).__name__
            if 'InverseObjectProperties' in t:
                try:
                    p1 = ax.get_first_property()
                    p2 = ax.get_second_property()
                    if p1 and p2:
                        property_hierarchy["inverse"].append({"prop": _label(p1), "inverse": _label(p2)})
                except Exception:
                    pass

        # 传递链推导（只保留与当前类相关的链）
        for r1 in obj_props:
            for r2 in obj_props:
                if r1.iri.as_str() == r2.iri.as_str():
                    continue
                r1_ranges = [rng.iri.as_str() for rng in r.object_property_ranges(r1, direct=True)]
                r2_domains = [d.iri.as_str() for d in r.object_property_domains(r2, direct=True)]
                if any(rr in r2_domains for rr in r1_ranges):
                    r1_domains = [d.iri.as_str() for d in r.object_property_domains(r1, direct=True)]
                    r2_ranges = [rng.iri.as_str() for rng in r.object_property_ranges(r2, direct=True)]
                    src_iris = {d for d in r1_domains}
                    tgt_iris = {r for r in r2_ranges}
                    mid_iris = {r for r in r1_ranges if r in r2_domains}
                    # 只保留与当前类相关的链
                    if cls_iri not in src_iris and cls_iri not in tgt_iris and cls_iri not in mid_iris:
                        continue
                    property_hierarchy["chains"].append({
                        "via": _friendly_label(r1.iri.as_str()),
                        "then": _friendly_label(r2.iri.as_str()),
                        "mid": _friendly_label(r1_ranges[0]),
                        "source": _friendly_label(r1_domains[0]) if r1_domains else "",
                        "target": _friendly_label(r2_ranges[0]) if r2_ranges else "",
                    })
                    if len(property_hierarchy["chains"]) >= 10:
                        break
            if len(property_hierarchy["chains"]) >= 10:
                break

        # 属性约束详情（基数/定义域/值域）
        property_constraints = []
        for p in related_props:
            domains = [_friendly_label(d.iri.as_str()) for d in r.object_property_domains(p, direct=True)]
            ranges = [_friendly_label(rng.iri.as_str()) for rng in r.object_property_ranges(p, direct=True)]
            domains = [d for d in domains if d]
            ranges = [r for r in ranges if r]
            constraint = {"property": _friendly_label(p.iri.as_str()), "iri": p.iri.as_str(), "domains": domains, "ranges": ranges}
            property_constraints.append(constraint)

        # 数据属性约束（含必填、枚举等）
        for p in data_props:
            domains = [d.iri.as_str() for d in r.data_property_domains(p, direct=False)]
            if cls_iri in domains:
                ranges = [_friendly_label(rng.iri.as_str()) for rng in r.data_property_ranges(p, direct=False)]
                ranges = [r for r in ranges if r]
                # 从数据库定义中提取详细约束
                constraints_detail = []
                prop_def = next((pr for pr in defn.get("properties", []) if f"http://ontology.local/ns#{pr['id'].replace('-', '_')}" == p.iri.as_str()), None)
                if prop_def:
                    for b in prop_def.get("bindings", []):
                        if b.get("classId", "").replace('-', '_') == cls_iri.split("#")[-1]:
                            c = b.get("constraints", {}) or {}
                            if b.get("required"):
                                constraints_detail.append("必填")
                            if c.get("minLength") is not None:
                                constraints_detail.append(f"最小长度: {c['minLength']}")
                            if c.get("maxLength") is not None:
                                constraints_detail.append(f"最大长度: {c['maxLength']}")
                            if c.get("pattern"):
                                constraints_detail.append(f"模式: {c['pattern']}")
                            if c.get("minValue") is not None:
                                constraints_detail.append(f"最小值: {c['minValue']}")
                            if c.get("maxValue") is not None:
                                constraints_detail.append(f"最大值: {c['maxValue']}")
                            if c.get("enumValues") and isinstance(c["enumValues"], list) and c["enumValues"]:
                                constraints_detail.append(f"枚举: {', '.join(c['enumValues'])}")
                property_constraints.append({
                    "property": _friendly_label(p.iri.as_str()),
                    "iri": p.iri.as_str(),
                    "domains": [],
                    "ranges": ranges,
                    "type": "data",
                    "constraints": constraints_detail,
                })

        # 影响分析
        impact = {
            "directInstances": len(direct_instances),
            "inferredInstances": len(all_instances),
            "directSubclasses": len(list(r.sub_classes(target, direct=True))),
            "allSubclasses": len(list(r.sub_classes(target, direct=False))),
            "directSuperclasses": len(list(r.super_classes(target, direct=True))),
            "allSuperclasses": len(list(r.super_classes(target, direct=False))),
            "objProperties": len([p for p in own_properties if p["type"] == "object"]),
            "dataProperties": len([p for p in own_properties if p["type"] == "data"]),
        }

        # 从数据库获取类描述
        cls_desc = ""
        for c in defn.get("classes", []):
            key = f"http://ontology.local/ns#{c['id'].replace('-', '_')}"
            if key == cls_iri:
                cls_desc = c.get("description", "")
                break

        result = {
            "iri": cls_iri,
            "label": _friendly_label(cls_iri),
            "description": cls_desc,
            "equivalentClasses": equivalent_classes,
            "disjointClasses": disjoint_classes,
            "directInstances": direct_instances,
            "inferredInstances": all_instances,
            "impact": impact,
            "ownProperties": own_properties,
            "propertyHierarchy": property_hierarchy,
            "propertyConstraints": property_constraints,
        }

        r.close()
        return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"类分析失败: {str(e)}")
    finally:
        try:
            _cleanup(tmp_path)
        except Exception:
            pass


# ============================================================
# POST /hypothetical — 假设推理
# ============================================================

@router.post("/hypothetical")
async def hypothetical_reasoning(body: HypotheticalRequest, db: AsyncSession = Depends(get_db)):
    if body.reasoner not in REASONERS:
        raise HTTPException(status_code=400, detail=f"不支持的推理器: {body.reasoner}")

    tmp_path = None
    try:
        r, onto, tmp_path = await _get_reasoner(body.ontology_id, body.reasoner, db)

        all_individuals = list(onto.individuals_in_signature())
        obj_props = list(onto.object_properties_in_signature())

        # 构建标签映射（类、关系、实例均有中文名）
        ontology_model = await _load_ontology(body.ontology_id, db)
        defn = ontology_model.definition or {}
        hypo_label_map = {}
        for c in defn.get("classes", []):
            hypo_label_map[f"http://ontology.local/ns#{c['id'].replace('-', '_')}"] = c.get("label") or c["name"]
        for rel in defn.get("relations", []):
            hypo_label_map[f"http://ontology.local/ns#{rel['id'].replace('-', '_')}"] = rel["name"]
        for prop in defn.get("properties", []):
            hypo_label_map[f"http://ontology.local/ns#{prop['id'].replace('-', '_')}"] = prop["name"]
        db_instances = (await db.execute(
            select(Instance).where(Instance.ontology_id == ontology_model.id)
        )).scalars().all()
        for inst in db_instances:
            seed_id = (inst.data or {}).get("_seedId", "")
            if seed_id:
                hypo_label_map[f"http://ontology.local/ns#{seed_id.replace('-', '_')}"] = inst.name

        def _hypo_label(entity) -> str:
            if hasattr(entity, "iri") and hasattr(entity.iri, "as_str"):
                key = entity.iri.as_str()
                if key in hypo_label_map:
                    return hypo_label_map[key]
            return _label(entity)

        def _resolve_class_iris(expr) -> list:
            """解析 OWL 类表达式，返回具体类 IRI 列表"""
            tname = type(expr).__name__
            if tname == 'OWLClass':
                return [expr.iri.as_str()]
            if hasattr(expr, 'operands'):
                result = []
                for op in expr.operands():
                    result.extend(_resolve_class_iris(op))
                return result
            if hasattr(expr, 'iri') and hasattr(expr.iri, 'as_str'):
                val = expr.iri.as_str()
                if val and not val.startswith('_:'):
                    return [val]
            return []

        def _resolve_label(expr) -> str:
            """解析类表达式为人类可读名称"""
            iris = _resolve_class_iris(expr)
            if iris:
                return ' 或 '.join(hypo_label_map.get(i, i.split('#')[-1]) for i in iris)
            return _hypo_label(expr)

        # 找到源和目标个体
        source = None
        target = None
        for ind in all_individuals:
            if ind.iri.as_str() == body.source_iri:
                source = ind
            if ind.iri.as_str() == body.target_iri:
                target = ind
        if not source:
            raise HTTPException(status_code=404, detail="源个体不存在")
        if not target:
            raise HTTPException(status_code=404, detail="目标个体不存在")

        # 找到关系
        rel = None
        for p in obj_props:
            if p.iri.as_str() == body.relation_iri:
                rel = p
                break
        if not rel:
            raise HTTPException(status_code=404, detail="关系不存在")

        # 获取源和目标类型
        source_types = [t.iri.as_str() for t in r.types(source, direct=False)]
        target_types = [t.iri.as_str() for t in r.types(target, direct=False)]

        # 获取关系的 domain/range（解析 unionOf 匿名类）
        rel_domain_iris = []
        for d in r.object_property_domains(rel, direct=True):
            rel_domain_iris.extend(_resolve_class_iris(d))
        rel_range_iris = []
        for rng in r.object_property_ranges(rel, direct=True):
            rel_range_iris.extend(_resolve_class_iris(rng))

        # 获取源和目标类型（含父类）
        source_types = [t.iri.as_str() for t in r.types(source, direct=False)]
        target_types = [t.iri.as_str() for t in r.types(target, direct=False)]

        conflicts = []
        consequences = []

        # Domain 检查
        domain_ok = any(d in source_types for d in rel_domain_iris) if rel_domain_iris else True
        if not domain_ok:
            domain_labels = [_resolve_label(d) for d in r.object_property_domains(rel, direct=True)]
            source_type_labels = [_resolve_label(t) for t in r.types(source, direct=True)]
            conflicts.append({
                "type": "domain_violation",
                "severity": "error",
                "description": f"「{_hypo_label(source)}」的类型为 {', '.join(source_type_labels)}，而关系「{_hypo_label(rel)}」要求源类型为 {', '.join(domain_labels)}",
            })

        # Range 检查
        range_ok = any(rng in target_types for rng in rel_range_iris) if rel_range_iris else True
        if not range_ok:
            range_labels = [_resolve_label(rng) for rng in r.object_property_ranges(rel, direct=True)]
            target_type_labels = [_resolve_label(t) for t in r.types(target, direct=True)]
            conflicts.append({
                "type": "range_violation",
                "severity": "error",
                "description": f"「{_hypo_label(target)}」的类型为 {', '.join(target_type_labels)}，而关系「{_hypo_label(rel)}」要求目标类型为 {', '.join(range_labels)}",
            })

        # 推理后果
        if domain_ok and range_ok:
            consequences.append({
                "type": "relation_established",
                "description": f"建立关系：{_hypo_label(source)} —[{_hypo_label(rel)}]→ {_hypo_label(target)}",
            })

            # 检查传递性
            if hasattr(rel, "is_transitive") or True:  # owlapy 可能不直接暴露 is_transitive
                for r2 in obj_props:
                    if r2.iri.as_str() == rel.iri.as_str():
                        continue
                    r2_ranges = [rng.iri.as_str() for rng in r.object_property_ranges(r2, direct=True)]
                    for rng in r2_ranges:
                        if rng in source_types:
                            consequences.append({
                                "type": "chain_inference",
                                "description": f"链式推导：{_hypo_label(target)} —[{_hypo_label(r2)}]→ ？",
                            })

        result = {
            "consistent": len(conflicts) == 0,
            "conflicts": [c["description"] for c in conflicts],
            "newInferences": [c["description"] for c in consequences],
            "explanation": "假设成立，无逻辑冲突" if len(conflicts) == 0 else f"检测到 {len(conflicts)} 个冲突",
        }

        r.close()
        return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"假设推理失败: {str(e)}")
    finally:
        try:
            _cleanup(tmp_path)
        except Exception:
            pass


# ============================================================
# 推理规则请求模型
# ============================================================

class InferenceRuleInstanceRequest(BaseModel):
    ontology_id: str
    instance_id: str

class InferenceRuleRuleRequest(BaseModel):
    ontology_id: str
    rule_id: str

# ============================================================
# 推理规则评估引擎
# ============================================================

def _eval_condition(prop_value, operator: str, target_value: str) -> bool:
    """评估单个属性条件"""
    if prop_value is None:
        return False
    pv_str = str(prop_value)
    try:
        pv_num = float(prop_value) if isinstance(prop_value, (int, float)) else float(pv_str)
        tv_num = float(target_value)
        if operator == 'gt':
            return pv_num > tv_num
        elif operator == 'gte':
            return pv_num >= tv_num
        elif operator == 'lt':
            return pv_num < tv_num
        elif operator == 'lte':
            return pv_num <= tv_num
        elif operator == 'eq':
            return pv_num == tv_num
        elif operator == 'neq':
            return pv_num != tv_num
        elif operator == 'contains':
            return target_value in pv_str
        return False
    except (ValueError, TypeError):
        if operator == 'eq':
            return pv_str == target_value
        elif operator == 'neq':
            return pv_str != target_value
        elif operator == 'contains':
            return target_value in pv_str
        return False


def _evaluate_rules(r, onto, all_classes, all_individuals, obj_props, data_props, defn: dict, inst_name_map: dict = None) -> list:
    """使用推理引擎评估所有推理规则，返回每条规则的命中结果"""
    rules = defn.get("inferenceRules", [])
    if not rules:
        return []

    # 构建属性定义映射：propertyId → (name, IRI)
    prop_id_map = {}
    for p in defn.get("properties", []):
        prop_id_map[p["id"]] = {"name": p["name"], "iri": f"http://ontology.local/ns#{p['id'].replace('-', '_')}"}

    # 构建关系定义映射：relationId → (name, IRI)
    rel_id_map = {}
    for rel in defn.get("relations", []):
        rel_id_map[rel["id"]] = {"name": rel["name"], "iri": f"http://ontology.local/ns#{rel['id'].replace('-', '_')}"}

    # 构建类 IRI → ID 映射
    cls_iri_to_id = {}
    for c in defn.get("classes", []):
        cls_iri_to_id[f"http://ontology.local/ns#{c['id'].replace('-', '_')}"] = c["id"]

    # 构建类 IRI → OWL Class 映射
    cls_iri_to_owls = {}
    for cls in all_classes:
        cls_iri_to_owls[cls.iri.as_str()] = cls

    # 构建属性 IRI → OWL Property 映射
    prop_iri_to_owl = {}
    for p in data_props:
        prop_iri_to_owl[p.iri.as_str()] = p
    for p in obj_props:
        prop_iri_to_owl[p.iri.as_str()] = p

    # 数据库实例：seedId → name, classId（用于人性化展示）
    db_inst_map = {}
    from app.database import get_db
    from sqlalchemy import select as sa_select
    # 这里不直接查数据库，改为从调用方传入

    results = []
    for rule in rules:
        rule_id = rule["id"]
        rule_name = rule.get("name", rule_id)
        variables = rule.get("variables", [])
        conditions = rule.get("conditions", [])
        relation_conditions = rule.get("relationConditions", [])
        conclusions = rule.get("conclusions", [])

        if not variables:
            continue

        # Step 1: 用推理器获取每个变量对应类的所有实例（含子类推断）
        all_instances = list(onto.individuals_in_signature())
        candidates = {}
        for var in variables:
            class_id = var.get("classId", "")
            cls_iri = f"http://ontology.local/ns#{class_id.replace('-', '_')}"
            cls = cls_iri_to_owls.get(cls_iri)
            if cls:
                candidates[var["id"]] = []
                for ind in all_instances:
                    ind_types = set()
                    for t in r.types(ind, direct=False):
                        if hasattr(t, 'iri') and hasattr(t.iri, 'as_str'):
                            ind_types.add(t.iri.as_str())
                    if cls_iri in ind_types:
                        candidates[var["id"]].append(ind)
            else:
                candidates[var["id"]] = []

        # Step 2: 评估属性条件，过滤候选实例
        matched = {}
        for var in variables:
            var_conditions = [c for c in conditions if c.get("variableId") == var["id"]]
            matched[var["id"]] = []
            for ind in candidates[var["id"]]:
                ok = True
                for cond in var_conditions:
                    prop_id = cond.get("propertyId", "")
                    prop_info = prop_id_map.get(prop_id, {})
                    prop_name = prop_info.get("name", prop_id)
                    prop_iri = prop_info.get("iri", "")
                    dp = prop_iri_to_owl.get(prop_iri)
                    if not dp:
                        ok = False
                        break
                    # 用推理器获取属性值
                    try:
                        values = list(r.data_property_values(ind, dp))
                    except Exception:
                        values = []
                    raw = values[0] if values else None
                    # OWL Literal: 用 get_literal() 获取纯值
                    if raw is not None and hasattr(raw, 'get_literal'):
                        prop_value = str(raw.get_literal())
                    else:
                        prop_value = str(raw) if raw is not None else None
                    if not _eval_condition(prop_value, cond.get("operator", "eq"), str(cond.get("value", ""))):
                        ok = False
                        break
                if ok:
                    matched[var["id"]].append(ind)

        # Step 3: 评估关系条件 —— 自动推导 + 拓扑排序
        if not relation_conditions and len(variables) > 1:
            # 自动从类定义推导变量间的关系
            auto_relations = []
            var_class_map = {v["id"]: v.get("classId", "") for v in variables}
            var_ids = list(var_class_map.keys())
            for i in range(len(var_ids)):
                for j in range(i + 1, len(var_ids)):
                    cls_a = var_class_map[var_ids[i]]
                    cls_b = var_class_map[var_ids[j]]
                    # 在类定义中查找连接这两个类的所有关系
                    rel_candidates = []
                    for rel_entry in defn.get("relations", []):
                        for ep in rel_entry.get("endpoints", []):
                            src = ep.get("sourceClassId", "")
                            tgt = ep.get("targetClassId", "")
                            if (src == cls_a and tgt == cls_b):
                                rel_candidates.append((var_ids[i], var_ids[j], rel_entry["id"]))
                            elif (src == cls_b and tgt == cls_a):
                                rel_candidates.append((var_ids[j], var_ids[i], rel_entry["id"]))
                    if len(rel_candidates) == 1:
                        auto_relations.append(rel_candidates[0])
                    # 如果多条关系，跳过（需要手动指定）
            if auto_relations:
                relation_conditions = [
                    {"id": f"auto-rc-{idx}", "sourceVariableId": src, "targetVariableId": tgt, "relationId": rid}
                    for idx, (src, tgt, rid) in enumerate(auto_relations)
                ]

        if relation_conditions:
            # 构建关系图：var → [(target_var, relation, relation_id)]
            rel_graph = {}
            for rc in relation_conditions:
                src = rc.get("sourceVariableId", "")
                tgt = rc.get("targetVariableId", "")
                rel_id = rc.get("relationId", "")
                rel_info = rel_id_map.get(rel_id, {})
                rel_iri = rel_info.get("iri", "")
                rel = prop_iri_to_owl.get(rel_iri)
                if not rel:
                    continue
                if src not in rel_graph:
                    rel_graph[src] = []
                rel_graph[src].append((tgt, rel, rel_id))

            # 找出根变量：不作为任何关系 target 的变量
            all_targets = {rc.get("targetVariableId", "") for rc in relation_conditions}
            var_ids = [v["id"] for v in variables]
            root_vars = [v for v in var_ids if v not in all_targets]
            if not root_vars:
                root_vars = [var_ids[0]]  # 兜底：环路时取第一个

            # 从根变量出发构建初始绑定
            bindings = []
            for root_var in root_vars:
                for ind in matched.get(root_var, []):
                    bindings.append({root_var: ind})

            # 按拓扑序扩展绑定（BFS）
            expanded = set(root_vars)
            queue = list(root_vars)
            while queue:
                src_var = queue.pop(0)
                for (tgt_var, rel, rel_id) in rel_graph.get(src_var, []):
                    new_bindings = []
                    for b in bindings:
                        src_ind = b.get(src_var)
                        if not src_ind:
                            continue
                        try:
                            values = list(r.object_property_values(src_ind, rel))
                        except Exception:
                            values = []
                        for tgt_ind in values:
                            if tgt_ind in matched.get(tgt_var, []):
                                new_bindings.append({**b, tgt_var: tgt_ind})
                    bindings = new_bindings
                    if tgt_var not in expanded:
                        expanded.add(tgt_var)
                        queue.append(tgt_var)
                    if not bindings:
                        break
                if not bindings:
                    break

            # 填充未参与关系的变量（笛卡尔积）
            orphan_vars = [v for v in var_ids if v not in expanded]
            if orphan_vars and bindings:
                new_bindings = []
                for b in bindings:
                    for orphan_var in orphan_vars:
                        for ind in matched.get(orphan_var, []):
                            new_bindings.append({**b, orphan_var: ind})
                if new_bindings:
                    bindings = new_bindings

            matched_bindings = bindings
        else:
            if len(variables) == 1:
                matched_bindings = [{variables[0]["id"]: ind} for ind in matched.get(variables[0]["id"], [])]
            else:
                matched_bindings = []

        # Step 4: 构建结果
        hit_instances = []
        for b in matched_bindings:
            for var in variables:
                ind = b.get(var["id"])
                if ind and ind.iri.as_str() not in [hi["iri"] for hi in hit_instances]:
                    types = list(r.types(ind, direct=True))
                    type_label = _label(types[0]) if types else ""
                    hit_instances.append({
                        "iri": ind.iri.as_str(),
                        "name": inst_name_map.get(ind.iri.as_str(), _label(ind)) if inst_name_map else _label(ind),
                        "typeName": type_label,
                    })

        # 结论描述
        conclusion_descs = []
        for c in conclusions:
            var = next((v for v in variables if v["id"] == c.get("variableId")), None)
            var_name = var["name"] if var else "?"
            prop_id = c.get("propertyId", "")
            prop_name = prop_id_map.get(prop_id, {}).get("name", prop_id)
            ctype = c.get("type", "setProperty")
            val = c.get("value", "")
            if ctype == "setProperty":
                conclusion_descs.append(f"设置 {var_name}.{prop_name} = \"{val}\"")
            elif ctype == "classify":
                conclusion_descs.append(f"将 {var_name} 归类为 {val}")

        results.append({
            "ruleId": rule_id,
            "ruleName": rule_name,
            "description": rule.get("description", ""),
            "hitCount": len(hit_instances),
            "hitInstances": hit_instances,
            "conclusions": conclusion_descs,
            "totalChecked": sum(len(candidates[v["id"]]) for v in variables),
            "conditions": [{
                "propName": prop_id_map.get(c.get("propertyId", ""), {}).get("name", c.get("propertyId", "")),
                "operator": c.get("operator", "eq"),
                "value": c.get("value", ""),
            } for c in conditions],
            "relationConditions": [{
                "relationId": rc.get("relationId", ""),
                "relationName": rel_id_map.get(rc.get("relationId", ""), {}).get("name", rc.get("relationId", "")),
            } for rc in relation_conditions],
        })

    return results

# ============================================================
# POST /inference-rules/evaluate — 评估所有推理规则
# ============================================================

@router.post("/inference-rules/evaluate")
async def evaluate_inference_rules(body: ReasoningRequest, db: AsyncSession = Depends(get_db)):
    tmp_path = None
    try:
        r, onto, tmp_path = await _get_reasoner(body.ontology_id, body.reasoner, db)
        all_classes = list(onto.classes_in_signature())
        all_individuals = list(onto.individuals_in_signature())
        obj_props = list(onto.object_properties_in_signature())
        data_props = list(onto.data_properties_in_signature())
        ontology_model = await _load_ontology(body.ontology_id, db)
        defn = ontology_model.definition or {}

        # 构建实例 seedId → name 映射
        db_instances = (await db.execute(
            select(Instance).where(Instance.ontology_id == ontology_model.id)
        )).scalars().all()
        inst_name_map = {}
        for inst in db_instances:
            seed_id = (inst.data or {}).get("_seedId", "")
            if seed_id:
                inst_name_map[f"http://ontology.local/ns#{seed_id.replace('-', '_')}"] = inst.name

        result = _evaluate_rules(r, onto, all_classes, all_individuals, obj_props, data_props, defn, inst_name_map)
        r.close()
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"规则评估失败: {str(e)}")
    finally:
        try:
            _cleanup(tmp_path)
        except Exception:
            pass


# ============================================================
# POST /inference-rules/instance — 实例触发的规则
# ============================================================

@router.post("/inference-rules/instance")
async def instance_rules(body: InferenceRuleInstanceRequest, db: AsyncSession = Depends(get_db)):
    tmp_path = None
    try:
        r, onto, tmp_path = await _get_reasoner(body.ontology_id, "HermiT", db)
        all_classes = list(onto.classes_in_signature())
        all_individuals = list(onto.individuals_in_signature())
        obj_props = list(onto.object_properties_in_signature())
        data_props = list(onto.data_properties_in_signature())
        ontology_model = await _load_ontology(body.ontology_id, db)
        defn = ontology_model.definition or {}
        all_results = _evaluate_rules(r, onto, all_classes, all_individuals, obj_props, data_props, defn)
        triggered = []
        for rule in all_results:
            for hi in rule["hitInstances"]:
                if hi["iri"].split("#")[-1] == body.instance_id.replace("-", "_"):
                    triggered.append(rule)
                    break
        return {
            "instanceId": body.instance_id,
            "triggeredRules": triggered,
            "totalRules": len(all_results),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"实例规则评估失败: {str(e)}")
    finally:
        try:
            _cleanup(tmp_path)
        except Exception:
            pass


# ============================================================
# POST /inference-rules/rule — 规则触发的实例
# ============================================================

@router.post("/inference-rules/rule")
async def rule_instances(body: InferenceRuleRuleRequest, db: AsyncSession = Depends(get_db)):
    tmp_path = None
    try:
        r, onto, tmp_path = await _get_reasoner(body.ontology_id, "HermiT", db)
        all_classes = list(onto.classes_in_signature())
        all_individuals = list(onto.individuals_in_signature())
        obj_props = list(onto.object_properties_in_signature())
        data_props = list(onto.data_properties_in_signature())
        ontology_model = await _load_ontology(body.ontology_id, db)
        defn = ontology_model.definition or {}
        all_results = _evaluate_rules(r, onto, all_classes, all_individuals, obj_props, data_props, defn)
        for rule in all_results:
            if rule["ruleId"] == body.rule_id:
                r.close()
                return rule
        r.close()
        return {"ruleId": body.rule_id, "error": "规则不存在"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"规则评估失败: {str(e)}")
    finally:
        try:
            _cleanup(tmp_path)
        except Exception:
            pass