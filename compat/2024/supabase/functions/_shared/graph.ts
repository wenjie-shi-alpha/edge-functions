type Row = Record<string, unknown>;

function row(value: unknown): Row {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Expected a graph object');
  }
  return value as Row;
}

function label(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim()) {
    throw new Error('Missing or untrimmed graph field');
  }
  return value;
}

export function validateGraph<T>(graph: T): T {
  const root = row(graph);
  const pending = [root];
  const ids = new Set<string>();
  while (pending.length) {
    const node = pending.pop()!;
    const id = label(node.node_id);
    label(node.name);
    if (ids.has(id)) throw new Error('Duplicate node identifier');
    ids.add(id);
    if (!Array.isArray(node.children)) throw new Error('Missing children');
    for (const child of node.children) {
      pending.push(row(child));
    }
  }

  if (!Array.isArray(root.relations)) throw new Error('Missing relations');
  const seen = new Set<string>();
  for (const entry of root.relations) {
    const relation = row(entry);
    const source = label(relation.source_node_id);
    const target = label(relation.target_node_id);
    const name = label(relation.relation_name);
    if (!ids.has(source) || !ids.has(target)) {
      throw new Error('Relation points outside the graph');
    }
    const key = JSON.stringify([source, name, target]);
    if (seen.has(key)) throw new Error('Duplicate graph relation');
    seen.add(key);
  }
  return graph;
}
