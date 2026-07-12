"""OWL Turtle 导出服务 — 将本体 definition + instances 序列化为 Turtle 格式"""
import re
import hashlib
from rdflib import Graph, Literal, URIRef, BNode, RDF, RDFS, OWL, XSD
from rdflib.namespace import Namespace, DC
from app.models.ontology import Ontology, Instance

ONT = Namespace("http://ontology.local/ns#")

DATA_TYPE_MAP = {
    "text": XSD.string,
    "integer": XSD.integer,
    "decimal": XSD.decimal,
    "boolean": XSD.boolean,
    "date": XSD.dateTime,
    "datetime": XSD.dateTime,
}


def _sanitize(name: str) -> str:
    """将名称转为合法的 IRI 片段"""
    return re.sub(r"[^a-zA-Z0-9_]", "_", name)


def _safe_prop_uri(key: str) -> URIRef:
    """为无匹配属性定义的 key 生成唯一 IRI，避免中文名碰撞"""
    # 如果 key 全为 ASCII 合法字符，直接使用
    if re.match(r"^[a-zA-Z][a-zA-Z0-9_]*$", key):
        return ONT[key]
    # 否则用 hash 生成唯一后缀
    hash_suffix = hashlib.sha256(key.encode()).hexdigest()[:8]
    return ONT[f"prop_{hash_suffix}"]


def _cls_uri(class_id: str) -> URIRef:
    return ONT[_sanitize(class_id)]


def _prop_uri(prop_id: str) -> URIRef:
    return ONT[_sanitize(prop_id)]


def _rel_uri(rel_id: str) -> URIRef:
    return ONT[_sanitize(rel_id)]


def _ind_uri(inst_id) -> URIRef:
    return ONT[_sanitize(str(inst_id))]


def export_turtle(ontology: Ontology, instances: list[Instance] | None = None) -> str:
    g = Graph()
    g.bind("owl", OWL)
    g.bind("rdfs", RDFS)
    g.bind("xsd", XSD)
    g.bind("dc", DC)
    g.bind("", ONT)

    onto_uri = ONT[""]
    g.add((onto_uri, RDF.type, OWL.Ontology))
    g.add((onto_uri, DC.title, Literal(ontology.name)))
    g.add((onto_uri, DC.description, Literal(ontology.description)))
    g.add((onto_uri, OWL.versionInfo, Literal(ontology.version)))

    defn = ontology.definition or {}

    # === Classes ===
    classes = defn.get("classes", [])
    for c in classes:
        uri = _cls_uri(c["id"])
        g.add((uri, RDF.type, OWL.Class))
        g.add((uri, RDFS.label, Literal(c.get("label") or c["name"])))
        if c.get("description"):
            g.add((uri, RDFS.comment, Literal(c["description"])))
        if c.get("isDeprecated"):
            g.add((uri, OWL.deprecated, Literal(True)))
        # 父子类
        if c.get("parentClassId"):
            g.add((uri, RDFS.subClassOf, _cls_uri(c["parentClassId"])))
        # 等价类
        for eq_id in c.get("equivalentClassIds", []):
            g.add((uri, OWL.equivalentClass, _cls_uri(eq_id)))
        # 互斥类
        for dj_id in c.get("disjointClassIds", []):
            g.add((uri, OWL.disjointWith, _cls_uri(dj_id)))

    # === Relations (ObjectProperty) ===
    relations = defn.get("relations", [])
    for r in relations:
        uri = _rel_uri(r["id"])
        g.add((uri, RDF.type, OWL.ObjectProperty))
        g.add((uri, RDFS.label, Literal(r["name"])))
        if r.get("description"):
            g.add((uri, RDFS.comment, Literal(r["description"])))
        # 端点 → domain/range（多 domain 用 unionOf 避免交集语义）
        source_ids = []
        target_ids = []
        if r.get("endpoints"):
            for ep in r["endpoints"]:
                if ep.get("sourceClassId"):
                    source_ids.append(ep["sourceClassId"])
                if ep.get("targetClassId"):
                    target_ids.append(ep["targetClassId"])
                # 端点约束
                for rst in ep.get("restrictions", []):
                    _add_restriction(g, uri, ep, rst)
        if len(source_ids) == 1:
            g.add((uri, RDFS.domain, _cls_uri(source_ids[0])))
        elif len(source_ids) > 1:
            union = BNode()
            g.add((union, RDF.type, OWL.Class))
            g.add((union, OWL.unionOf, _make_rdf_list(g, [_cls_uri(sid) for sid in source_ids])))
            g.add((uri, RDFS.domain, union))
        if len(target_ids) == 1:
            g.add((uri, RDFS.range, _cls_uri(target_ids[0])))
        elif len(target_ids) > 1:
            union = BNode()
            g.add((union, RDF.type, OWL.Class))
            g.add((union, OWL.unionOf, _make_rdf_list(g, [_cls_uri(tid) for tid in target_ids])))
            g.add((uri, RDFS.range, union))
        # 关系特性
        props = r.get("properties", [])
        if "Functional" in props:
            g.add((uri, RDF.type, OWL.FunctionalProperty))
        if "InvFunc" in props:
            g.add((uri, RDF.type, OWL.InverseFunctionalProperty))
        if "Transitive" in props:
            g.add((uri, RDF.type, OWL.TransitiveProperty))
        if "Symmetric" in props:
            g.add((uri, RDF.type, OWL.SymmetricProperty))
        if "Asymmetric" in props:
            g.add((uri, RDF.type, OWL.AsymmetricProperty))
        if "Reflexive" in props:
            g.add((uri, RDF.type, OWL.ReflexiveProperty))
        # 反向关系
        if r.get("inverseRelationId"):
            g.add((uri, OWL.inverseOf, _rel_uri(r["inverseRelationId"])))

    # === Properties (DatatypeProperty) ===
    props = defn.get("properties", [])
    for p in props:
        uri = _prop_uri(p["id"])
        g.add((uri, RDF.type, OWL.DatatypeProperty))
        g.add((uri, RDFS.label, Literal(p["name"])))
        if p.get("description"):
            g.add((uri, RDFS.comment, Literal(p["description"])))
        # 数据类型
        dt = DATA_TYPE_MAP.get(p.get("dataType", "text"), XSD.string)
        g.add((uri, RDFS.range, dt))
        # 绑定的 class → domain + 约束
        class_ids = [b["classId"] for b in p.get("bindings", []) if b.get("classId")]
        if len(class_ids) == 1:
            g.add((uri, RDFS.domain, _cls_uri(class_ids[0])))
        elif len(class_ids) > 1:
            union = BNode()
            g.add((union, RDF.type, OWL.Class))
            g.add((union, OWL.unionOf, _make_rdf_list(g, [_cls_uri(cid) for cid in class_ids])))
            g.add((uri, RDFS.domain, union))
        for b in p.get("bindings", []):
            # 导出属性约束到 TTL
            constraints = b.get("constraints", {}) or {}
            if constraints:
                cls_uri = _cls_uri(b["classId"]) if b.get("classId") else None
                if cls_uri:
                    _add_data_constraint(g, cls_uri, uri, constraints, dt)

    # === Instances (NamedIndividual) ===
    # 构建 seedId → IRI 的映射，用于解析实例关系引用
    seed_id_map: dict[str, str] = {}
    for inst in (instances or []):
        seed_id = (inst.data or {}).get("_seedId")
        if seed_id:
            seed_id_map[str(seed_id)] = _ind_uri(seed_id)

    for inst in (instances or []):
        # 优先用 seedId 作为 IRI（可读），回退到 UUID
        seed_id = (inst.data or {}).get("_seedId")
        if seed_id:
            uri = _ind_uri(seed_id)
        else:
            uri = _ind_uri(inst.id)
        g.add((uri, RDF.type, OWL.NamedIndividual))
        g.add((uri, RDF.type, _cls_uri(inst.class_id)))
        g.add((uri, RDFS.label, Literal(inst.name)))
        # 属性值
        for key, val in (inst.data or {}).items():
            if key.startswith("_"):
                continue
            prop_def = next((p for p in props if p["name"] == key), None)
            dt = XSD.string
            if prop_def:
                dt = DATA_TYPE_MAP.get(prop_def.get("dataType", "text"), XSD.string)
                prop_iri = _prop_uri(prop_def["id"])
            else:
                # 无匹配属性定义时，用 hash 生成唯一 IRI 避免中文名碰撞
                prop_iri = _safe_prop_uri(key)
            g.add((uri, prop_iri, Literal(val, datatype=dt)))
        # 实例关系
        for rel in (inst.data or {}).get("_relations", []):
            target_seed_id = rel.get("targetInstanceId", "")
            target_iri = seed_id_map.get(target_seed_id)
            if not target_iri:
                # 兜底：直接用原始 ID
                target_iri = _ind_uri(target_seed_id)
            g.add((uri, _rel_uri(rel["relationId"]), target_iri))

    # === InferenceRules — 跳过：SWRL 原子类会污染 Protege Class 层级 ===
    # 业务校验规则不适合作为 OWL 推理规则导出，保留在 API 层面即可

    return g.serialize(format="turtle")


def _add_restriction(g: Graph, prop_uri: URIRef, ep: dict, rst: dict):
    """添加 OWL Restriction"""
    rest_type = rst.get("type", "")
    target_uri = _cls_uri(ep.get("targetClassId", ""))
    rest_node = BNode()
    g.add((rest_node, RDF.type, OWL.Restriction))
    g.add((rest_node, OWL.onProperty, prop_uri))

    if rest_type == "someValuesFrom":
        g.add((rest_node, OWL.someValuesFrom, target_uri))
    elif rest_type == "allValuesFrom":
        g.add((rest_node, OWL.allValuesFrom, target_uri))
    elif rest_type in ("minCardinality", "maxCardinality", "exactCardinality"):
        card = int(rst.get("cardinality", 0) or 0)
        owl_term = {"minCardinality": OWL.minCardinality, "maxCardinality": OWL.maxCardinality, "exactCardinality": OWL.cardinality}[rest_type]
        g.add((rest_node, owl_term, Literal(card, datatype=XSD.nonNegativeInteger)))
    elif rest_type == "hasValue":
        g.add((rest_node, OWL.hasValue, Literal(rst.get("value", ""))))

    # 将 restriction 挂到 source class 上
    source_uri = _cls_uri(ep.get("sourceClassId", ""))
    g.add((source_uri, RDFS.subClassOf, rest_node))


def _add_data_constraint(g: Graph, cls_uri: URIRef, prop_uri: URIRef, constraints: dict, dt):
    """将数据属性约束导出为 OWL Restriction"""
    # 必填 → minCardinality 1
    if constraints.get("required"):
        rest = BNode()
        g.add((rest, RDF.type, OWL.Restriction))
        g.add((rest, OWL.onProperty, prop_uri))
        g.add((rest, OWL.minCardinality, Literal(1, datatype=XSD.nonNegativeInteger)))
        g.add((cls_uri, RDFS.subClassOf, rest))

    # 枚举值 → owl:allValuesFrom + rdfs:Datatype + owl:oneOf
    enum_vals = constraints.get("enumValues", [])
    if isinstance(enum_vals, list) and enum_vals:
        rest = BNode()
        g.add((rest, RDF.type, OWL.Restriction))
        g.add((rest, OWL.onProperty, prop_uri))
        dt_rest = BNode()
        g.add((dt_rest, RDF.type, RDFS.Datatype))
        g.add((dt_rest, OWL.onDatatype, dt))
        one_of = _make_rdf_list(g, [Literal(v) for v in enum_vals])
        g.add((dt_rest, OWL.oneOf, one_of))
        g.add((rest, OWL.allValuesFrom, dt_rest))
        g.add((cls_uri, RDFS.subClassOf, rest))

    # 数值范围约束
    if "minValue" in constraints and constraints["minValue"] is not None:
        rest = BNode()
        g.add((rest, RDF.type, OWL.Restriction))
        g.add((rest, OWL.onProperty, prop_uri))
        dt_rest = BNode()
        g.add((dt_rest, RDF.type, RDFS.Datatype))
        g.add((dt_rest, OWL.onDatatype, dt))
        facet = BNode()
        g.add((facet, XSD.minInclusive, Literal(constraints["minValue"], datatype=dt)))
        g.add((dt_rest, OWL.withRestrictions, _make_rdf_list(g, [facet])))
        g.add((rest, OWL.allValuesFrom, dt_rest))
        g.add((cls_uri, RDFS.subClassOf, rest))

    if "maxValue" in constraints and constraints["maxValue"] is not None:
        rest = BNode()
        g.add((rest, RDF.type, OWL.Restriction))
        g.add((rest, OWL.onProperty, prop_uri))
        dt_rest = BNode()
        g.add((dt_rest, RDF.type, RDFS.Datatype))
        g.add((dt_rest, OWL.onDatatype, dt))
        facet = BNode()
        g.add((facet, XSD.maxInclusive, Literal(constraints["maxValue"], datatype=dt)))
        g.add((dt_rest, OWL.withRestrictions, _make_rdf_list(g, [facet])))
        g.add((rest, OWL.allValuesFrom, dt_rest))
        g.add((cls_uri, RDFS.subClassOf, rest))

    # 字符串约束
    if "minLength" in constraints and constraints["minLength"] is not None:
        rest = BNode()
        g.add((rest, RDF.type, OWL.Restriction))
        g.add((rest, OWL.onProperty, prop_uri))
        dt_rest = BNode()
        g.add((dt_rest, RDF.type, RDFS.Datatype))
        g.add((dt_rest, OWL.onDatatype, dt))
        facet = BNode()
        g.add((facet, XSD.minLength, Literal(int(constraints["minLength"]), datatype=XSD.nonNegativeInteger)))
        g.add((dt_rest, OWL.withRestrictions, _make_rdf_list(g, [facet])))
        g.add((rest, OWL.allValuesFrom, dt_rest))
        g.add((cls_uri, RDFS.subClassOf, rest))

    if "maxLength" in constraints and constraints["maxLength"] is not None:
        rest = BNode()
        g.add((rest, RDF.type, OWL.Restriction))
        g.add((rest, OWL.onProperty, prop_uri))
        dt_rest = BNode()
        g.add((dt_rest, RDF.type, RDFS.Datatype))
        g.add((dt_rest, OWL.onDatatype, dt))
        facet = BNode()
        g.add((facet, XSD.maxLength, Literal(int(constraints["maxLength"]), datatype=XSD.nonNegativeInteger)))
        g.add((dt_rest, OWL.withRestrictions, _make_rdf_list(g, [facet])))
        g.add((rest, OWL.allValuesFrom, dt_rest))
        g.add((cls_uri, RDFS.subClassOf, rest))

    if "pattern" in constraints and constraints["pattern"]:
        rest = BNode()
        g.add((rest, RDF.type, OWL.Restriction))
        g.add((rest, OWL.onProperty, prop_uri))
        dt_rest = BNode()
        g.add((dt_rest, RDF.type, RDFS.Datatype))
        g.add((dt_rest, OWL.onDatatype, dt))
        facet = BNode()
        g.add((facet, XSD.pattern, Literal(constraints["pattern"])))
        g.add((dt_rest, OWL.withRestrictions, _make_rdf_list(g, [facet])))
        g.add((rest, OWL.allValuesFrom, dt_rest))
        g.add((cls_uri, RDFS.subClassOf, rest))


def _make_rdf_list(g: Graph, items: list) -> BNode:
    """构建 RDF List"""
    if not items:
        return RDF.nil
    head = BNode()
    g.add((head, RDF.first, items[0]))
    g.add((head, RDF.rest, _make_rdf_list(g, items[1:])))
    return head