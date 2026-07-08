import json, sys
with open("C:\\Users\\11457\\.qoderworkcn\\workspace\\mqhs0lzxdimd4ask\\outputs\\zhishipu\\server\\test_result.json", encoding="utf-8") as f:
    data = json.load(f)
print("Engine:", data.get("engine", "unknown"))
s = data.get("summary", {})
for k,v in s.items():
    print(f"  {k}: {v}")
inds = data.get("individualInferences", [])
print(f"Individual Inferences: {len(inds)}")
for ind in inds[:3]:
    types = [t["label"] for t in ind.get("types",[])]
    print(f"  {ind['name']} -> {types}")
chains = data.get("inheritanceChains", [])
print(f"Inheritance chains: {len(chains)}")
for ch in chains[:5]:
    chain_str = " -> ".join([c["label"] for c in ch.get("chain",[])])
    print(f"  {ch['concept']['label']} -> {chain_str}")
