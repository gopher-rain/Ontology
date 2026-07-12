"""SPARQL 查询路由"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
from app.database import get_db
from app.models.ontology import Ontology, Instance
from app.services.owl_export import export_turtle
from rdflib import Graph

router = APIRouter(prefix="/api/v1/sparql", tags=["sparql"])


class SparqlRequest(BaseModel):
    ontology_id: str
    query: str


class DescribeRequest(BaseModel):
    ontology_id: str
    uri: str


@router.post("")
async def sparql_query(body: SparqlRequest, db: AsyncSession = Depends(get_db)):
    # 解析本体 ID：支持 UUID、name、slug
    ontology = None
    try:
        oid = UUID(body.ontology_id)
        result = await db.execute(select(Ontology).where(Ontology.id == oid))
        ontology = result.scalar_one_or_none()
    except ValueError:
        pass

    if not ontology:
        # 按 name 或 definition 中的 slug 查找
        result = await db.execute(select(Ontology))
        for o in result.scalars().all():
            defn = o.definition or {}
            if defn.get("slug") == body.ontology_id or o.name == body.ontology_id:
                ontology = o
                break

    if not ontology:
        raise HTTPException(status_code=404, detail="本体不存在")

    inst_result = await db.execute(
        select(Instance).where(Instance.ontology_id == ontology.id).order_by(Instance.name)
    )
    instances = inst_result.scalars().all()

    # 构建 rdflib 图
    ttl = export_turtle(ontology, list(instances))
    g = Graph()
    try:
        g.parse(data=ttl, format="turtle")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"图解析失败: {str(e)}")

    # 执行 SPARQL
    try:
        # 自动补全默认前缀
        defaults = {
            ":": "<http://ontology.local/ns#>",
            "owl:": "<http://www.w3.org/2002/07/owl#>",
            "rdf:": "<http://www.w3.org/1999/02/22-rdf-syntax-ns#>",
            "rdfs:": "<http://www.w3.org/2000/01/rdf-schema#>",
            "xsd:": "<http://www.w3.org/2001/XMLSchema#>",
        }
        prefix_lines = []
        for short, uri in defaults.items():
            if f"PREFIX {short}" not in body.query:
                prefix_lines.append(f"PREFIX {short} {uri}")
        full_query = "\n".join(prefix_lines) + "\n" + body.query if prefix_lines else body.query
        results = g.query(full_query)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"SPARQL 查询错误: {str(e)}")

    # 格式化结果
    if results.type == "ASK":
        return {"type": "ask", "result": bool(results)}
    elif results.type == "SELECT":
        vars_list = [str(v) for v in results.vars]
        bindings = []
        for row in results:
            binding = {}
            for var_name in vars_list:
                val = row.get(var_name)
                if val is None:
                    binding[var_name] = None
                else:
                    binding[var_name] = {
                        "type": val.__class__.__name__.replace("URIRef", "uri").replace("Literal", "literal").replace("BNode", "bnode"),
                        "value": str(val),
                    }
            bindings.append(binding)
        return {"type": "select", "variables": vars_list, "results": bindings}
    else:
        return {"type": "unknown", "result": str(results)}


async def _build_graph(ontology_id: str, db: AsyncSession):
    """构建本体 RDF 图"""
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

    inst_result = await db.execute(
        select(Instance).where(Instance.ontology_id == ontology.id).order_by(Instance.name)
    )
    ttl = export_turtle(ontology, list(inst_result.scalars().all()))
    g = Graph()
    g.parse(data=ttl, format="turtle")
    return g


@router.post("/describe")
async def describe_uri(body: DescribeRequest, db: AsyncSession = Depends(get_db)):
    g = await _build_graph(body.ontology_id, db)

    NS = "http://ontology.local/ns#"

    # 默认前缀
    PREFIXES = """
        PREFIX : <http://ontology.local/ns#>
        PREFIX owl: <http://www.w3.org/2002/07/owl#>
        PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
        PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
    """

    def q(sql: str):
        return g.query(PREFIXES + sql)

    def to_short(u):
        s = str(u)
        return s.replace(NS, ":") \
                .replace("http://www.w3.org/2002/07/owl#", "owl:") \
                .replace("http://www.w3.org/2000/01/rdf-schema#", "rdfs:") \
                .replace("http://www.w3.org/1999/02/22-rdf-syntax-ns#", "rdf:")

    def ask_one(sql: str, var: str):
        rows = list(q(sql))
        return str(rows[0][var]) if rows else ""

    def ask_all(sql: str, var: str):
        return [str(r[var]) for r in q(sql)]

    uri = body.uri
    # 类型
    types = [to_short(r.t) for r in q(f"SELECT ?t WHERE {{ <{uri}> a ?t }}")]
    types_filtered = [t for t in types if not t.startswith("rdf:")]

    result = {
        "uri": uri,
        "shortUri": to_short(uri),
        "type": types_filtered or types,
        "label": ask_one(f"SELECT ?l WHERE {{ <{uri}> rdfs:label ?l }}", "l"),
        "comment": ask_one(f"SELECT ?c WHERE {{ <{uri}> rdfs:comment ?c }}", "c"),
        "properties": [],
        "relations": [],
    }

    # 实例详情
    is_individual = any("NamedIndividual" in t for t in types)
    if is_individual:
        # 所属类
        classes = [to_short(r.c) for r in q(f"SELECT ?c WHERE {{ <{uri}> a ?c . FILTER(?c != owl:NamedIndividual) }}")]
        result["classes"] = [{"uri": c, "label": ask_one(f"SELECT ?l WHERE {{ <{uri.replace(':', NS)}> rdfs:label ?l }}", "l")} for c in classes]
        # 属性值
        for r in q(f"""
            SELECT ?p ?o WHERE {{
                <{uri}> ?p ?o .
                FILTER(?p NOT IN (rdf:type, rdfs:label, rdfs:comment))
                ?p a owl:DatatypeProperty
            }}
        """):
            prop_label = ask_one(f"SELECT ?l WHERE {{ <{str(r.p)}> rdfs:label ?l }}", "l") or to_short(r.p)
            result["properties"].append({"property": prop_label, "value": str(r.o)})
        # 关系
        for r in q(f"""
            SELECT ?p ?o WHERE {{
                <{uri}> ?p ?o .
                FILTER(?p NOT IN (rdf:type, rdfs:label, rdfs:comment))
                ?p a owl:ObjectProperty
            }}
        """):
            prop_label = ask_one(f"SELECT ?l WHERE {{ <{str(r.p)}> rdfs:label ?l }}", "l") or to_short(r.p)
            target_label = ask_one(f"SELECT ?l WHERE {{ <{str(r.o)}> rdfs:label ?l }}", "l") or to_short(r.o)
            result["relations"].append({"property": prop_label, "target": to_short(r.o), "targetLabel": target_label})

    # 类详情
    is_class = any("Class" in t and "NamedIndividual" not in t for t in types)
    if is_class:
        # 父子类
        result["parents"] = []
        for r in q(f"SELECT ?p WHERE {{ <{uri}> rdfs:subClassOf ?p . ?p a owl:Class }}"):
            result["parents"].append({"uri": to_short(r.p), "label": ask_one(f"SELECT ?l WHERE {{ <{str(r.p)}> rdfs:label ?l }}", "l")})
        result["children"] = []
        for r in q(f"SELECT ?c WHERE {{ ?c rdfs:subClassOf <{uri}> . ?c a owl:Class }}"):
            result["children"].append({"uri": to_short(r.c), "label": ask_one(f"SELECT ?l WHERE {{ <{str(r.c)}> rdfs:label ?l }}", "l")})
        # 互斥
        result["disjoints"] = []
        for r in q(f"SELECT ?d WHERE {{ <{uri}> owl:disjointWith ?d }}"):
            result["disjoints"].append({"uri": to_short(r.d), "label": ask_one(f"SELECT ?l WHERE {{ <{str(r.d)}> rdfs:label ?l }}", "l")})
        # 实例数
        count = len(list(q(f"SELECT ?i WHERE {{ ?i a <{uri}> }}")))
        result["instanceCount"] = count

    # 属性详情
    is_prop = any("Property" in t for t in types)
    if is_prop:
        result["domains"] = [{"uri": to_short(r.d), "label": ask_one(f"SELECT ?l WHERE {{ <{str(r.d)}> rdfs:label ?l }}", "l")} for r in q(f"SELECT ?d WHERE {{ <{uri}> rdfs:domain ?d }}")]
        result["ranges"] = [{"uri": to_short(r.rg), "label": ask_one(f"SELECT ?l WHERE {{ <{str(r.rg)}> rdfs:label ?l }}", "l")} for r in q(f"SELECT ?rg WHERE {{ <{uri}> rdfs:range ?rg }}")]

    return result

