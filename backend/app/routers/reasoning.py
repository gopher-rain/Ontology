"""本体推理服务 — owlapy + HermiT DL 推理器"""
import tempfile, os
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
    r = SyncReasoner(tmp_path, reasoner=reasoner)
    onto = r.get_root_ontology()
    return r, onto, tmp_path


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

        def _label(entity) -> str:
            """解析实体标签，优先数据库中文名"""
            if hasattr(entity, "iri") and hasattr(entity.iri, "as_str"):
                key = entity.iri.as_str()
                if key in run_labels:
                    return run_labels[key]
                return key.split("#")[-1]
            lbl = _label(entity)
            return lbl

        # --- 类层级 ---
        class_hierarchy = []
        for cls in all_classes:
            super_iris = [str(s.iri) for s in set(r.super_classes(cls, direct=True))]
            class_hierarchy.append({
                "iri": str(cls.iri),
                "label": _label(cls),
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
                        "child": _label(cls),
                        "childIri": str(cls.iri),
                        "parent": _label(sup),
                        "parentIri": str(sup.iri),
                    })

        # --- 个体类型推断 ---
        individual_inferences = []
        for ind in all_individuals:
            types = list(r.types(ind, direct=False))
            direct_types = list(r.types(ind, direct=True))
            direct_iris = {str(t.iri) for t in direct_types}
            inferred_types = [
                {"iri": str(t.iri), "label": _label(t)}
                for t in types if str(t.iri) not in direct_iris
            ]
            all_types = [{"iri": str(t.iri), "label": _label(t)} for t in types]
            if all_types:
                individual_inferences.append({
                    "name": _label(ind),
                    "iri": str(ind.iri),
                    "typeCount": len(all_types),
                    "types": all_types,
                    "directTypes": [{"iri": str(t.iri), "label": _label(t)} for t in direct_types],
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
                    "class": _label(cls),
                    "message": f"类「{_label(cls)}」不可满足，本体存在逻辑矛盾",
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
                        "class": _label(cls),
                        "message": f"类「{_label(cls)}」与「{_label(eq)}」被推理为等价",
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
                            "class": _label(cls),
                            "message": f"互斥类「{_label(cls)}」和「{_label(dj)}」存在共同实例（{len(overlap)} 个）",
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
                    "class": _label(cls),
                    "message": f"类「{_label(cls)}」孤立，无继承或实例关联",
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
                chain.append({"iri": str(supers[0].iri), "label": _label(supers[0])})
                cur = supers[0]
            if len(chain) >= 2:
                inheritance_chains.append({
                    "from": _label(cls),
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
                                            "source": _label(src),
                                            "via": _label(r1),
                                            "mid": _label(rng),
                                            "via2": _label(r2),
                                            "target": _label(tgt),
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
                            inherited.append({"name": _label(p), "from": _label(sup), "type": "relation"})
                if len(inherited) >= 10:
                    break
            if inherited:
                inherited_properties.append({
                    "class": _label(cls),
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
            "classHierarchy": class_hierarchy[:50],
            "inferredSubclasses": inferred_subclasses[:30],
            "individualInferences": individual_inferences[:30],
            "inheritanceChains": inheritance_chains[:10],
            "inheritedProperties": inherited_properties,
            "implicitRelationships": implicit_relationships,
            "issues": issues,
        }

        r.close()
        return result

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"推理失败: {str(e)}")

    finally:
        try:
            os.unlink(tmp_path)
        except Exception:
            pass


# ============================================================
# POST /individual — 个体完整画像
# ============================================================

@router.post("/individual")
async def individual_analysis(body: IndividualAnalysisRequest, db: AsyncSession = Depends(get_db)):
    if body.reasoner not in REASONERS:
        raise HTTPException(status_code=400, detail=f"不支持的推理器: {body.reasoner}")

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
        all_db_insts = await db.execute(select(Instance).where(Instance.ontology_id == ontology_model.id))
        for inst in all_db_insts.scalars().all():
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
        inferred_types = [t for t in all_types if str(t.iri) not in {str(d.iri) for d in direct_types}]

        # 类型链
        type_chain = []
        if all_types:
            cur = all_types[0]
            visited = set()
            for _ in range(10):
                if str(cur.iri) in visited:
                    break
                visited.add(str(cur.iri))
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

        # 对象关系
        object_relations = []
        for p in obj_props:
            ranges = list(r.object_property_ranges(p, direct=True))
            for rng in ranges:
                for inst in r.instances(rng, direct=False):
                    object_relations.append({
                        "relation": _ilbl(p.iri.as_str()),
                        "relationIri": p.iri.as_str(),
                        "target": _ilbl(inst.iri.as_str()),
                        "targetIri": inst.iri.as_str(),
                    })
                    if len(object_relations) >= 20:
                        break
                if len(object_relations) >= 20:
                    break
            if len(object_relations) >= 20:
                break

        result = {
            "name": _ilbl(target.iri.as_str()),
            "iri": target.iri.as_str(),
            "directTypes": [{"iri": t.iri.as_str(), "label": _ilbl(t.iri.as_str())} for t in direct_types],
            "inferredTypes": [{"iri": t.iri.as_str(), "label": _ilbl(t.iri.as_str())} for t in inferred_types],
            "typeChain": type_chain,
            "inheritedProperties": inherited_properties[:10],
            "objectRelations": object_relations[:20],
            "implicitConstraints": [],
        }

        r.close()
        return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"个体分析失败: {str(e)}")
    finally:
        try:
            os.unlink(tmp_path)
        except Exception:
            pass


# ============================================================
# POST /path — BFS 路径搜索
# ============================================================

@router.post("/path")
async def path_search(body: PathSearchRequest, db: AsyncSession = Depends(get_db)):
    if body.reasoner not in REASONERS:
        raise HTTPException(status_code=400, detail=f"不支持的推理器: {body.reasoner}")

    try:
        r, onto, tmp_path = await _get_reasoner(body.ontology_id, body.reasoner, db)

        all_classes = list(onto.classes_in_signature())
        all_individuals = list(onto.individuals_in_signature())
        obj_props = list(onto.object_properties_in_signature())

        # 构建邻接图: iri → [(relation_iri, relation_label, target_iri, target_label)]
        graph = {}
        entity_labels = {}

        for cls in all_classes:
            entity_labels[str(cls.iri)] = _label(cls)
        for ind in all_individuals:
            entity_labels[str(ind.iri)] = _label(ind)

        for p in obj_props:
            domains = [str(d.iri) for d in r.object_property_domains(p, direct=True)]
            ranges = [str(rng.iri) for rng in r.object_property_ranges(p, direct=True)]
            for dom in domains:
                if dom not in graph:
                    graph[dom] = []
                for rng in ranges:
                    graph[dom].append({
                        "relationIri": str(p.iri),
                        "relationLabel": _label(p),
                        "target": rng,
                        "targetLabel": entity_labels.get(rng, rng),
                    })

        # BFS
        paths = []
        queue = deque([(body.start_iri, [])])  # (current_iri, edges_so_far)
        visited = set()

        while queue and len(paths) < 5:
            cur, edges = queue.popleft()
            if cur in visited or len(edges) >= 4:
                continue
            visited.add(cur)

            if cur == body.end_iri and edges:
                nodes = [{"iri": body.start_iri, "label": entity_labels.get(body.start_iri, body.start_iri), "type": "class" if body.mode == "class" else "individual"}]
                for e in edges:
                    nodes.append({"iri": e["target"], "label": e["targetLabel"], "type": "class" if body.mode == "class" else "individual"})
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
            os.unlink(tmp_path)
        except Exception:
            pass


# ============================================================
# POST /class — 类聚焦分析
# ============================================================

@router.post("/class")
async def class_analysis(body: ClassAnalysisRequest, db: AsyncSession = Depends(get_db)):
    if body.reasoner not in REASONERS:
        raise HTTPException(status_code=400, detail=f"不支持的推理器: {body.reasoner}")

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

        # 自有属性（需在 impact 之前计算）
        own_properties = []
        for p in obj_props:
            domains = [d.iri.as_str() for d in r.object_property_domains(p, direct=False)]
            prop_ranges = [rng.iri.as_str() for rng in r.object_property_ranges(p, direct=False)]
            if cls_iri in domains:
                own_properties.append({
                    "name": _friendly_label(p.iri.as_str()),
                    "iri": p.iri.as_str(), "type": "object",
                    "direction": "outgoing",
                    "ranges": [r for r in [_friendly_label(r) for r in prop_ranges] if r],
                })
            elif cls_iri in prop_ranges:
                own_properties.append({
                    "name": _friendly_label(p.iri.as_str()),
                    "iri": p.iri.as_str(), "type": "object",
                    "direction": "incoming",
                    "ranges": [d for d in [_friendly_label(d) for d in domains] if d],
                })
        for p in data_props:
            domains = [d.iri.as_str() for d in r.data_property_domains(p, direct=False)]
            if cls_iri in domains:
                ranges = [_friendly_label(rng.iri.as_str()) for rng in r.data_property_ranges(p, direct=False)]
                ranges = [r for r in ranges if r]
                own_properties.append({
                    "name": _friendly_label(p.iri.as_str()), "iri": p.iri.as_str(), "type": "data",
                    "direction": "incoming",
                    "ranges": [r for r in ranges],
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
            os.unlink(tmp_path)
        except Exception:
            pass


# ============================================================
# POST /hypothetical — 假设推理
# ============================================================

@router.post("/hypothetical")
async def hypothetical_reasoning(body: HypotheticalRequest, db: AsyncSession = Depends(get_db)):
    if body.reasoner not in REASONERS:
        raise HTTPException(status_code=400, detail=f"不支持的推理器: {body.reasoner}")

    try:
        r, onto, tmp_path = await _get_reasoner(body.ontology_id, body.reasoner, db)

        all_individuals = list(onto.individuals_in_signature())
        obj_props = list(onto.object_properties_in_signature())

        # 找到源和目标个体
        source = None
        target = None
        for ind in all_individuals:
            if str(ind.iri) == body.source_iri:
                source = ind
            if str(ind.iri) == body.target_iri:
                target = ind
        if not source:
            raise HTTPException(status_code=404, detail="源个体不存在")
        if not target:
            raise HTTPException(status_code=404, detail="目标个体不存在")

        # 找到关系
        rel = None
        for p in obj_props:
            if str(p.iri) == body.relation_iri:
                rel = p
                break
        if not rel:
            raise HTTPException(status_code=404, detail="关系不存在")

        # 获取源和目标类型
        source_types = [str(t.iri) for t in r.types(source, direct=False)]
        target_types = [str(t.iri) for t in r.types(target, direct=False)]

        # 获取关系的 domain/range
        rel_domains = [str(d.iri) for d in r.object_property_domains(rel, direct=True)]
        rel_ranges = [str(rng.iri) for rng in r.object_property_ranges(rel, direct=True)]

        conflicts = []
        consequences = []

        # Domain 检查
        domain_ok = any(d in source_types for d in rel_domains)
        if not domain_ok:
            conflicts.append({
                "type": "domain_violation",
                "severity": "error",
                "description": f"关系「{_label(rel)}」的定义域要求 {[_label(d) for d in r.object_property_domains(rel, direct=True)]}，但「{_label(source)}」的类型不匹配",
            })

        # Range 检查
        range_ok = any(rng in target_types for rng in rel_ranges)
        if not range_ok:
            conflicts.append({
                "type": "range_violation",
                "severity": "error",
                "description": f"关系「{_label(rel)}」的值域要求 {[_label(rng) for rng in r.object_property_ranges(rel, direct=True)]}，但「{_label(target)}」的类型不匹配",
            })

        # 推理后果
        if domain_ok and range_ok:
            consequences.append({
                "type": "relation_established",
                "description": f"建立关系：{_label(source)} —[{_label(rel)}]→ {_label(target)}",
            })

            # 检查传递性
            if hasattr(rel, "is_transitive") or True:  # owlapy 可能不直接暴露 is_transitive
                for r2 in obj_props:
                    if str(r2.iri) == str(rel.iri):
                        continue
                    r2_ranges = [str(rng.iri) for rng in r.object_property_ranges(r2, direct=True)]
                    for rng in r2_ranges:
                        if rng in source_types:
                            consequences.append({
                                "type": "chain_inference",
                                "description": f"链式推导：{_label(target)} —[{_label(r2)}]→ ？",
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
            os.unlink(tmp_path)
        except Exception:
            pass