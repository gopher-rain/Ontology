"""OWL Turtle 导入服务 — 将 Turtle 文件解析为 ontology definition + instances"""
import re
from datetime import datetime, timezone
from rdflib import Graph, RDF, RDFS, OWL, XSD, Literal, URIRef
from rdflib.namespace import DC

SWRL = "http://www.w3.org/2003/11/swrl#"
SWRLB = "http://www.w3.org/2003/11/swrlb#"

BUILTIN_OPERATOR_MAP = {
    "equal": "eq",
    "notEqual": "neq",
    "greaterThan": "gt",
    "greaterThanOrEqual": "gte",
    "lessThan": "lt",
    "lessThanOrEqual": "lte",
    "containsIgnoreCase": "contains",
    "contains": "contains",
}

DATA_TYPE_MAP = {
    str(XSD.string): "text",
    str(XSD.integer): "integer",
    str(XSD.decimal): "decimal",
    str(XSD.boolean): "boolean",
    str(XSD.date): "date",
    str(XSD.dateTime): "datetime",
}


def _local_name(uri: str) -> str:
    """提取 URI 的本地名称部分"""
    if "#" in uri:
        return uri.rsplit("#", 1)[-1]
    return uri.rsplit("/", 1)[-1]


def _mk_id(prefix: str, name: str) -> str:
    """生成项目内部 ID"""
    return f"{prefix}-{name}"


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _parse_restriction(g: Graph, rest_node: URIRef) -> dict | None:
    """解析 OWL Restriction"""
    rst = {}
    # onProperty
    on_prop = g.value(rest_node, OWL.onProperty)
    if not on_prop:
        return None
    rst["relationId"] = _local_name(str(on_prop))

    if g.value(rest_node, OWL.someValuesFrom):
        rst["type"] = "someValuesFrom"
        rst["targetClassId"] = _local_name(str(g.value(rest_node, OWL.someValuesFrom)))
    elif g.value(rest_node, OWL.allValuesFrom):
        rst["type"] = "allValuesFrom"
        rst["targetClassId"] = _local_name(str(g.value(rest_node, OWL.allValuesFrom)))
    elif g.value(rest_node, OWL.hasValue):
        rst["type"] = "hasValue"
        rst["value"] = str(g.value(rest_node, OWL.hasValue))
    elif g.value(rest_node, OWL.minCardinality):
        rst["type"] = "minCardinality"
        rst["cardinality"] = int(g.value(rest_node, OWL.minCardinality))
    elif g.value(rest_node, OWL.maxCardinality):
        rst["type"] = "maxCardinality"
        rst["cardinality"] = int(g.value(rest_node, OWL.maxCardinality))
    elif g.value(rest_node, OWL.cardinality):
        rst["type"] = "exactCardinality"
        rst["cardinality"] = int(g.value(rest_node, OWL.cardinality))
    else:
        return None
    return rst


def _parse_rdf_list(g: Graph, list_node):
    """解析 RDF List，返回 URI 列表"""
    items = []
    current = list_node
    while current and current != RDF.nil:
        first = g.value(current, RDF.first)
        if first:
            items.append(first)
        current = g.value(current, RDF.rest)
    return items


def _parse_swrl_rule(g: Graph, rule_node: URIRef) -> dict | None:
    """解析 SWRL 规则"""
    body_node = g.value(rule_node, URIRef(SWRL + "body"))
    head_node = g.value(rule_node, URIRef(SWRL + "head"))

    conditions = []
    relation_conditions = []
    conclusions = []
    var_map = {}
    cond_counter = [0]
    var_counter = [0]

    def _get_var_id(uri: str) -> str:
        if uri not in var_map:
            var_counter[0] += 1
            var_map[uri] = f"v{var_counter[0]}"
        return var_map[uri]

    def _parse_atoms(list_node):
        for atom_node in _parse_rdf_list(g, list_node):
            atom_type = g.value(atom_node, RDF.type)
            if not atom_type:
                continue

            if str(atom_type) == SWRL + "ClassAtom":
                cls_pred = g.value(atom_node, URIRef(SWRL + "classPredicate"))
                arg1 = g.value(atom_node, URIRef(SWRL + "argument1"))
                if cls_pred and arg1:
                    conclusions.append({
                        "id": f"irc-{cond_counter[0]}",
                        "variableId": _get_var_id(str(arg1)),
                        "type": "classify",
                        "targetClassId": _local_name(str(cls_pred)),
                        "value": _local_name(str(cls_pred)),
                    })
                    cond_counter[0] += 1

            elif str(atom_type) == SWRL + "DataPropertyAtom":
                prop_pred = g.value(atom_node, URIRef(SWRL + "propertyPredicate"))
                arg1 = g.value(atom_node, URIRef(SWRL + "argument1"))
                arg2 = g.value(atom_node, URIRef(SWRL + "argument2"))
                if prop_pred and arg1:
                    conclusions.append({
                        "id": f"irc-{cond_counter[0]}",
                        "variableId": _get_var_id(str(arg1)),
                        "type": "setProperty",
                        "propertyId": _local_name(str(prop_pred)),
                        "value": str(arg2) if arg2 else "",
                    })
                    cond_counter[0] += 1

            elif str(atom_type) == SWRL + "BuiltinAtom":
                builtin = g.value(atom_node, URIRef(SWRL + "builtin"))
                args = _parse_rdf_list(g, g.value(atom_node, URIRef(SWRL + "arguments")))
                builtin_name = _local_name(str(builtin)) if builtin else ""
                op = BUILTIN_OPERATOR_MAP.get(builtin_name, "eq")
                if len(args) >= 2:
                    var1 = _get_var_id(str(args[0]))
                    val = str(args[1])
                    conditions.append({
                        "id": f"irc-{cond_counter[0]}",
                        "variableId": var1,
                        "propertyId": "",
                        "operator": op,
                        "value": val,
                    })
                    cond_counter[0] += 1

            elif str(atom_type) == SWRL + "IndividualPropertyAtom":
                prop_pred = g.value(atom_node, URIRef(SWRL + "propertyPredicate"))
                arg1 = g.value(atom_node, URIRef(SWRL + "argument1"))
                arg2 = g.value(atom_node, URIRef(SWRL + "argument2"))
                if prop_pred and arg1 and arg2:
                    relation_conditions.append({
                        "id": f"rrc-{cond_counter[0]}",
                        "sourceVariableId": _get_var_id(str(arg1)),
                        "targetVariableId": _get_var_id(str(arg2)),
                        "relationId": _local_name(str(prop_pred)),
                    })
                    cond_counter[0] += 1

    if body_node:
        _parse_atoms(body_node)
    if head_node:
        _parse_atoms(head_node)

    # 构建 variables 列表
    variables = [{"id": vid, "name": vname, "classId": ""} for vname, vid in var_map.items()]

    return {
        "id": _local_name(str(rule_node)),
        "name": _local_name(str(rule_node)),
        "description": "",
        "classId": variables[0]["classId"] if variables else "",
        "variables": variables,
        "conditions": conditions,
        "relationConditions": relation_conditions,
        "conclusions": conclusions,
        "ontologyId": "",
    }


def import_turtle(turtle_data: str, fmt: str = "turtle") -> dict:
    """解析 Turtle/OWL 字符串，返回导入结果"""
    g = Graph()
    g.parse(data=turtle_data, format=fmt)

    result = {
        "name": "",
        "description": "",
        "version": "1.0.0",
        "definition": {
            "classes": [],
            "relations": [],
            "properties": [],
            "inferenceRules": [],
            "actionTypes": [],
            "graphState": None,
        },
        "instances": [],
    }

    # 提取 ontology 元数据
    for s in g.subjects(RDF.type, OWL.Ontology):
        title = g.value(s, DC.title)
        if title:
            result["name"] = str(title)
        desc = g.value(s, DC.description)
        if desc:
            result["description"] = str(desc)
        ver = g.value(s, OWL.versionInfo)
        if ver:
            result["version"] = str(ver)

    if not result["name"]:
        result["name"] = "Imported Ontology"

    now = _now()

    # === Classes ===
    class_map = {}  # URI → internal id
    subclass_map = {}  # child → parent
    for s in g.subjects(RDF.type, OWL.Class):
        cls_id = _local_name(str(s))
        label = g.value(s, RDFS.label)
        comment = g.value(s, RDFS.comment)
        deprecated = g.value(s, OWL.deprecated)

        class_map[str(s)] = cls_id

        cls = {
            "id": cls_id,
            "name": cls_id,
            "label": str(label) if label else cls_id,
            "description": str(comment) if comment else "",
            "icon": "Folder",
            "iconColor": "#a855f7",
            "properties": [],
            "parentClassId": None,
            "isDeprecated": bool(deprecated) if deprecated else False,
            "borderStyle": "solid",
            "disjointClassIds": [],
            "equivalentClassIds": [],
            "disjointUnionOf": [],
            "hasKey": [],
            "createdAt": now,
            "updatedAt": now,
            "ontologyId": "",
        }

        # 父子类
        parent = g.value(s, RDFS.subClassOf)
        if parent and (parent, RDF.type, OWL.Class) in g:
            subclass_map[cls_id] = _local_name(str(parent))

        # 等价类
        for eq in g.objects(s, OWL.equivalentClass):
            if (eq, RDF.type, OWL.Class) in g:
                cls["equivalentClassIds"].append(_local_name(str(eq)))

        # 互斥类
        for dj in g.objects(s, OWL.disjointWith):
            cls["disjointClassIds"].append(_local_name(str(dj)))

        result["definition"]["classes"].append(cls)

    # 回填 parentClassId
    for cls in result["definition"]["classes"]:
        if cls["id"] in subclass_map:
            cls["parentClassId"] = subclass_map[cls["id"]]

    # === ObjectProperties (Relations) ===
    for s in g.subjects(RDF.type, OWL.ObjectProperty):
        rel_id = _local_name(str(s))
        label = g.value(s, RDFS.label)
        comment = g.value(s, RDFS.comment)

        # 端点：从 domain/range 收集
        domains = list(g.objects(s, RDFS.domain))
        ranges = list(g.objects(s, RDFS.range))
        endpoints = []
        domain_class_ids = []
        range_class_ids = []
        for d in domains:
            did = _local_name(str(d))
            endpoints.append({"sourceClassId": did, "targetClassId": "", "restrictions": []})
            domain_class_ids.append(did)
        for r in ranges:
            rid = _local_name(str(r))
            if endpoints:
                for ep in endpoints:
                    ep["targetClassId"] = rid
            range_class_ids.append(rid)

        if not endpoints:
            endpoints = [{"sourceClassId": "", "targetClassId": "", "restrictions": []}]

        # 关系特性
        props = []
        if (s, RDF.type, OWL.FunctionalProperty) in g:
            props.append("Functional")
        if (s, RDF.type, OWL.InverseFunctionalProperty) in g:
            props.append("InvFunc")
        if (s, RDF.type, OWL.TransitiveProperty) in g:
            props.append("Transitive")
        if (s, RDF.type, OWL.SymmetricProperty) in g:
            props.append("Symmetric")
        if (s, RDF.type, OWL.AsymmetricProperty) in g:
            props.append("Asymmetric")
        if (s, RDF.type, OWL.ReflexiveProperty) in g:
            props.append("Reflexive")

        # 反向关系
        inverse = g.value(s, OWL.inverseOf)
        inverse_id = _local_name(str(inverse)) if inverse else None

        result["definition"]["relations"].append({
            "id": rel_id,
            "name": str(label) if label else rel_id,
            "description": str(comment) if comment else "",
            "endpoints": endpoints,
            "properties": props,
            "inverseRelationId": inverse_id,
            "domainClassIds": domain_class_ids,
            "rangeClassIds": range_class_ids,
            "ontologyId": "",
        })

    # 解析 Class Restrictions（端点约束）
    for s in g.subjects(RDF.type, OWL.Class):
        source_cls_id = _local_name(str(s))
        for rest_node in g.objects(s, RDFS.subClassOf):
            if (rest_node, RDF.type, OWL.Restriction) in g:
                rst = _parse_restriction(g, rest_node)
                if rst:
                    rel_id = rst["relationId"]
                    # 找到对应的 relation 和 endpoint
                    for rel in result["definition"]["relations"]:
                        if rel["id"] == rel_id:
                            for ep in rel["endpoints"]:
                                if ep["sourceClassId"] == source_cls_id:
                                    ep.setdefault("restrictions", []).append({
                                        "id": f"{rel_id}-rst-{len(ep['restrictions'])}",
                                        "type": rst["type"],
                                        "cardinality": rst.get("cardinality"),
                                        "value": rst.get("value"),
                                    })

    # === DatatypeProperties (Properties) ===
    for s in g.subjects(RDF.type, OWL.DatatypeProperty):
        prop_id = _local_name(str(s))
        label = g.value(s, RDFS.label)
        comment = g.value(s, RDFS.comment)
        range_type = g.value(s, RDFS.range)
        data_type = DATA_TYPE_MAP.get(str(range_type), "text") if range_type else "text"

        bindings = []
        for domain in g.objects(s, RDFS.domain):
            bindings.append({
                "classId": _local_name(str(domain)),
                "required": False,
            })

        result["definition"]["properties"].append({
            "id": prop_id,
            "name": str(label) if label else prop_id,
            "description": str(comment) if comment else "",
            "dataType": data_type,
            "bindings": bindings or [{"classId": "", "required": False}],
            "ontologyId": "",
        })

    # === NamedIndividuals (Instances) ===
    for s in g.subjects(RDF.type, OWL.NamedIndividual):
        inst_id = _local_name(str(s))
        label = g.value(s, RDFS.label)
        name = str(label) if label else inst_id

        # 找到所属 class
        class_id = ""
        for obj in g.objects(s, RDF.type):
            if obj != OWL.NamedIndividual and (obj, RDF.type, OWL.Class) in g:
                class_id = _local_name(str(obj))
                break

        # 收集 data properties 和 object properties
        data = {}
        relations = []
        for p, o in g.predicate_objects(s):
            p_str = str(p)
            if p_str in (str(RDF.type), str(RDFS.label), str(RDFS.comment)):
                continue
            if isinstance(o, Literal):
                data[_local_name(p_str)] = str(o)
            elif isinstance(o, URIRef):
                relations.append({
                    "relationId": _local_name(p_str),
                    "targetInstanceId": _local_name(str(o)),
                })

        data["_relations"] = relations

        result["instances"].append({
            "class_id": class_id,
            "name": name,
            "data": data,
        })

    # === SWRL Rules ===
    for s in g.subjects(RDF.type, URIRef(SWRL + "Imp")):
        rule = _parse_swrl_rule(g, s)
        if rule:
            rule["ontologyId"] = ""
            result["definition"]["inferenceRules"].append(rule)

    return result