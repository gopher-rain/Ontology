
"""
Pellet 推理微服务 — 智识谱 Ontology Management
基于 Owlready2 + Pellet 2.3.1 的 OWL 推理引擎
端口: 3002
"""

import os
import sys
import json
import subprocess
import tempfile
import traceback
from flask import Flask, request, jsonify
from owlready2 import (
    get_ontology, destroy_entity, sync_reasoner_pellet,
    Thing, Nothing, owl, IRIS, default_world
)

# 设置 Java 路径（Docker 环境优先容器内 JDK，本地开发用 ~/.qoderworkcn/jdk25）
JAVA_HOME = os.environ.get("JAVA_HOME", os.path.expanduser("~/.qoderworkcn/jdk25"))
os.environ["PATH"] = os.path.join(JAVA_HOME, "bin") + os.pathsep + os.environ["PATH"]

app = Flask(__name__)


def cleanup_world():
    """清理 Owlready2 世界，避免多次调用时内存泄漏"""
    for onto in list(default_world.ontologies.values()):
        try:
            onto.destroy()
        except Exception:
            pass


@app.route("/health", methods=["GET"])
def health():
    java_ver = "unknown"
    try:
        result = subprocess.run(["java", "-version"], capture_output=True, text=True, timeout=5)
        # java -version 输出到 stderr
        first_line = result.stderr.strip().split("\n")[0] if result.stderr else ""
        if first_line:
            java_ver = first_line
    except Exception:
        pass
    return jsonify({"status": "ok", "engine": "Pellet 2.3.1", "java": java_ver})


@app.route("/reason", methods=["POST"])
def reason():
    """
    接收 RDF/XML 格式的本体文件，运行 Pellet 推理，返回结构化结果。
    
    请求体: RDF/XML 文本 (Content-Type: application/rdf+xml 或 text/plain)
    """
    rdf_xml = request.data.decode("utf-8")
    if not rdf_xml.strip():
        return jsonify({"error": "请求体为空"}), 400

    try:
        # 写入临时文件供 Owlready2 加载
        tmp = tempfile.NamedTemporaryFile(suffix=".owl", delete=False, mode="w", encoding="utf-8")
        tmp.write(rdf_xml)
        tmp.close()

        # 加载本体（Windows 上 file:// URI 有 bug，使用 fileobj 方式）
        onto = get_ontology("http://zhishipu.local/ontology/")
        with open(tmp.name, "rb") as f:
            onto.load(fileobj=f, only_local=True)

        # 运行 Pellet 推理
        sync_reasoner_pellet(infer_property_values=True)

        # ===== 提取推理结果 =====
        result = extract_results(onto)

        # 清理
        try:
            onto.destroy()
        except Exception:
            pass
        os.unlink(tmp.name)

        return jsonify(result)

    except Exception as e:
        traceback.print_exc()
        # 保存失败的数据用于调试
        try:
            debug_path = os.path.join(os.path.dirname(__file__), "debug_last_request.owl")
            with open(debug_path, "w", encoding="utf-8") as f:
                f.write(rdf_xml)
            print(f"[DEBUG] 请求数据已保存到 {debug_path}")
        except Exception:
            pass
        return jsonify({"error": f"推理失败: {str(e)}"}), 500


@app.route("/reason/turtle", methods=["POST"])
def reason_turtle():
    """
    接收 Turtle 格式本体，先转 RDF/XML 再推理。
    目前直接接收 RDF/XML 即可（Node.js 端已做格式转换）。
    """
    return reason()


def extract_results(onto):
    """从 Owlready2 本体中提取完整的推理结果"""

    all_classes = [c for c in onto.classes() if c not in (Thing, Nothing)]
    all_props = list(onto.properties())
    all_individuals = list(onto.individuals())

    # ---- 1. 类层级（完整继承链）----
    class_hierarchy = []
    for c in all_classes:
        ancestors = []
        for a in c.ancestors():
            if a is not c and a not in (Thing, Nothing):
                ancestors.append({
                    "iri": a.iri,
                    "label": _label(a),
                })
        # 直接父类
        parents = []
        for p in c.is_a:
            if hasattr(p, "iri") and p not in (Thing, Nothing):
                parents.append({"iri": p.iri, "label": _label(p)})
            elif hasattr(p, "Class") and hasattr(p, "Property"):
                # Restriction
                pass

        class_hierarchy.append({
            "iri": c.iri,
            "label": _label(c),
            "parents": parents,
            "ancestors": ancestors,
            "depth": len(ancestors),
            "isLeaf": not any(
                sub for sub in all_classes
                if c in [a for a in sub.ancestors() if a is not sub]
            ),
        })

    # ---- 2. 继承链推导 ----
    inheritance_chains = []
    for c in all_classes:
        chain = []
        cur = c
        visited = set()
        while True:
            if cur in visited or cur in (Thing, Nothing):
                break
            visited.add(cur)
            direct_parents = [p for p in cur.is_a if hasattr(p, "iri") and p not in (Thing, Nothing)]
            if not direct_parents:
                break
            parent = direct_parents[0]
            chain.append({"iri": parent.iri, "label": _label(parent)})
            cur = parent
        if len(chain) >= 2:
            inheritance_chains.append({
                "concept": {"iri": c.iri, "label": _label(c)},
                "chain": chain,
                "description": f"{_label(c)} → {' → '.join(_label(x) for x in [type('X',(),{'iri':e['iri'],'label':e['label']}) for e in chain])}",
            })

    # ---- 3. 属性继承推导 ----
    inherited_properties = []
    for c in all_classes:
        own_props = set()
        for p in all_props:
            if c in _safe_domains(p):
                own_props.add(p.iri)

        inherited_rels = []
        inherited_dps = []
        for ancestor in c.ancestors():
            if ancestor is c or ancestor in (Thing, Nothing):
                continue
            for p in all_props:
                if ancestor in _safe_domains(p) and p.iri not in own_props:
                    prop_info = {
                        "iri": p.iri,
                        "name": _label(p),
                        "type": "object" if isinstance(p, owl.ObjectProperty) else "data",
                    }
                    if isinstance(p, owl.ObjectProperty):
                        inherited_rels.append({**prop_info, "fromAncestor": _label(ancestor)})
                    else:
                        inherited_dps.append({**prop_info, "fromAncestor": _label(ancestor)})

        if inherited_rels or inherited_dps:
            inherited_properties.append({
                "concept": {"iri": c.iri, "label": _label(c)},
                "inheritedRelationships": inherited_rels,
                "inheritedDataProperties": inherited_dps,
            })

    # ---- 4. 隐式关系推导（传递性 + 链推导）----
    implicit_relationships = []

    # 4a. 传递性属性推导
    transitive_props = [p for p in all_props if hasattr(p, "is_transitive") or
                        (hasattr(p, 'TransitiveProperty') and owl.TransitiveProperty in p.__class__.__mro__)]

    # 4b. 关系链推导 (A --R1--> B --R2--> C  =>  A --derived--> C)
    obj_props = [p for p in all_props if isinstance(p, owl.ObjectProperty)]
    for r1 in obj_props:
        for r2 in obj_props:
            if r1 is r2:
                continue
            # r1.range ∩ r2.domain ≠ ∅
            for rng in _safe_ranges(r1):
                if not hasattr(rng, "iri"):
                    continue
                for dom in _safe_domains(r2):
                    if not hasattr(dom, "iri"):
                        continue
                    if rng.iri == dom.iri:
                        # 推导: r1.domain 中的概念 → r2.range 中的概念
                        for src in _safe_domains(r1):
                            if not hasattr(src, "iri"):
                                continue
                            for tgt in _safe_ranges(r2):
                                if not hasattr(tgt, "iri"):
                                    continue
                                if src.iri != tgt.iri:
                                    implicit_relationships.append({
                                        "type": "chain",
                                        "sourceConcept": {"iri": src.iri, "label": _label(src)},
                                        "viaRelation": _label(r1),
                                        "midConcept": {"iri": rng.iri, "label": _label(rng)},
                                        "viaRelation2": _label(r2),
                                        "targetConcept": {"iri": tgt.iri, "label": _label(tgt)},
                                        "description": f"{_label(src)} —[{_label(r1)}]→ {_label(rng)} —[{_label(r2)}]→ {_label(tgt)}",
                                    })

    # ---- 5. 一致性检验 ----
    issues = []

    # 5a. 检查 Nothing 子类（不一致的概念）
    for c in all_classes:
        if Nothing in c.ancestors() and c is not Nothing:
            issues.append({
                "level": "error",
                "type": "unsatisfiable_class",
                "message": f"概念「{_label(c)}」不可满足（被推导为 owl:Nothing 的子类），本体存在逻辑矛盾",
            })

    # 5b. 等价类检测
    for c1 in all_classes:
        for c2 in all_classes:
            if c1.iri >= c2.iri:
                continue
            if c2 in c1.equivalent_to and c1 in c2.equivalent_to:
                issues.append({
                    "level": "warning",
                    "type": "equivalent_classes",
                    "message": f"概念「{_label(c1)}」和「{_label(c2)}」被推导为等价类",
                })

    # 5c. 断裂引用检查
    for p in all_props:
        for d in _safe_domains(p):
            if hasattr(d, "iri") and d not in all_classes and d not in (Thing, Nothing):
                issues.append({
                    "level": "error",
                    "type": "broken_domain",
                    "message": f"属性「{_label(p)}」的定义域引用了未知概念 {d.iri}",
                })
        for r in _safe_ranges(p):
            if hasattr(r, "iri") and r not in all_classes and r not in (Thing, Nothing):
                if not isinstance(r, str):
                    issues.append({
                        "level": "warning",
                        "type": "unusual_range",
                        "message": f"属性「{_label(p)}」的值域引用了 {r.iri if hasattr(r, 'iri') else str(r)}",
                    })

    # 5d. 孤立概念
    for c in all_classes:
        has_parent = any(p for p in c.is_a if hasattr(p, "iri") and p not in (Thing, Nothing))
        has_children = any(
            sub for sub in all_classes
            if c in [a for a in sub.is_a if hasattr(a, "iri")]
        )
        has_props = any(c in _safe_domains(p) for p in all_props)
        has_individuals = any(c in [t for t in ind.is_a if hasattr(t, "iri")] for ind in all_individuals)
        if not has_parent and not has_children and not has_props and not has_individuals:
            issues.append({
                "level": "warning",
                "type": "isolated_concept",
                "message": f"概念「{_label(c)}」是孤立的，没有任何关联",
            })

    # ---- 6. 个体推理 ----
    individual_inferences = []
    for ind in all_individuals:
        types = []
        for t in ind.is_a:
            if hasattr(t, "iri") and t not in (Thing,):
                types.append({"iri": t.iri, "label": _label(t)})
        if types:
            individual_inferences.append({
                "name": _label(ind),
                "iri": ind.iri,
                "types": types,
                "inferredTypeCount": len(types),
            })

    # ---- 7. 路径发现 (BFS) ----
    paths = []
    # 构建关系图
    graph = {}
    for p in obj_props:
        for d in _safe_domains(p):
            if not hasattr(d, "iri"):
                continue
            for r in _safe_ranges(p):
                if not hasattr(r, "iri"):
                    continue
                if d.iri not in graph:
                    graph[d.iri] = []
                graph[d.iri].append({
                    "relation": _label(p),
                    "target": r.iri,
                    "targetLabel": _label(r),
                })

    def bfs_path(start_iri, end_iri, max_depth=3):
        queue = [{"iri": start_iri, "path": [], "depth": 0}]
        visited = set()
        results = []
        while queue and len(results) < 3:
            cur = queue.pop(0)
            if cur["depth"] > max_depth or cur["iri"] in visited:
                continue
            visited.add(cur["iri"])
            if cur["iri"] == end_iri and cur["path"]:
                results.append(cur["path"])
                continue
            for edge in graph.get(cur["iri"], []):
                if edge["target"] not in visited:
                    queue.append({
                        "iri": edge["target"],
                        "path": cur["path"] + [{"relation": edge["relation"], "target": edge["targetLabel"]}],
                        "depth": cur["depth"] + 1,
                    })
        return results

    # 选顶层概念之间找路径
    top_classes = [c for c in class_hierarchy if c["depth"] == 0][:6]
    for i in range(len(top_classes)):
        for j in range(i + 1, len(top_classes)):
            found = bfs_path(top_classes[i]["iri"], top_classes[j]["iri"])
            for p in found:
                paths.append({
                    "from": {"label": top_classes[i]["label"]},
                    "to": {"label": top_classes[j]["label"]},
                    "steps": p,
                })
            if len(paths) >= 10:
                break
        if len(paths) >= 10:
            break

    # ---- 汇总 ----
    error_count = sum(1 for i in issues if i["level"] == "error")
    warning_count = sum(1 for i in issues if i["level"] == "warning")
    health_score = max(0, 100 - error_count * 15 - warning_count * 5)

    return {
        "engine": "Pellet",
        "summary": {
            "totalClasses": len(all_classes),
            "totalObjectProperties": len(obj_props),
            "totalDataProperties": len([p for p in all_props if not isinstance(p, owl.ObjectProperty)]),
            "totalIndividuals": len(all_individuals),
            "totalInheritanceChains": len(inheritance_chains),
            "totalInheritedProperties": len(inherited_properties),
            "totalImplicitRelationships": len(implicit_relationships),
            "totalIssues": len(issues),
            "errorCount": error_count,
            "warningCount": warning_count,
            "totalPaths": len(paths),
            "healthScore": health_score,
        },
        "classHierarchy": class_hierarchy,
        "inheritanceChains": inheritance_chains[:20],
        "inheritedProperties": inherited_properties[:20],
        "implicitRelationships": implicit_relationships[:20],
        "issues": issues,
        "individualInferences": individual_inferences[:30],
        "paths": paths[:10],
    }


def _safe_domains(prop):
    """安全获取属性的 domain 列表"""
    try:
        return list(prop.domains)
    except Exception:
        return []

def _safe_ranges(prop):
    """安全获取属性的 range 列表"""
    try:
        return list(prop.ranges)
    except Exception:
        return []

def _label(entity):
    """获取实体的中文标签或名称"""
    if hasattr(entity, "label") and entity.label:
        labels = entity.label
        if isinstance(labels, list) and labels:
            # 优先中文标签
            for l in labels:
                val = l if isinstance(l, str) else str(l)
                if any("\u4e00" <= c <= "\u9fff" for c in val):
                    return val
            return str(labels[0])
        return str(labels)
    if hasattr(entity, "name"):
        return entity.name
    return str(entity).split("#")[-1].split("/")[-1]


if __name__ == "__main__":
    print(f"\n  ╔══════════════════════════════════════╗")
    print(f"  ║   Pellet 推理微服务  v1.0            ║")
    print(f"  ║   Engine: Pellet 2.3.1 + JDK 25     ║")
    print(f"  ║   http://localhost:3002               ║")
    print(f"  ╚══════════════════════════════════════╝\n")
    app.run(host="0.0.0.0", port=3002, debug=False)
