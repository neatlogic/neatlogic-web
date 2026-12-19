// 仅投影活动区域的图。详情通过请求私有 Map 交付，页面快照及诊断均不持有详情。
export function projectGraphs(region, root, details, identity) {
  let graphs = region.graphs || [];
  if (region.relatedGraph) {
    graphs = (root.graphs || []).filter(item => item.key === region.relatedGraph);
    if (graphs.length !== 1 || root.status) return {status: 'unavailable'};
  }
  if (!graphs.length) return {};
  let sequence = 0;
  const result = [];
  for (const {key, graph, identity: source} of graphs) {
    // 与公开的节点投影分开传递，关联弹窗只带所属画布的标识。
    const owner = [key, source?.objectKey];
    if (identity) identity.graphs.push(owner);
    if (!graph?.nodes?.length) return {status: 'unavailable'};
    const nodes = graph.nodes.map(({id, name, handler, type, selected, details: data}, index) => {
      const node = {id, name, handler, type, selected};
      if (details && data && Object.keys(data).length) {
        node.ref = 'R' + ++sequence;
        const nodeKey = source?.nodeKeys?.[index];
        if (identity && nodeKey != null) identity.nodes.set(node.ref, [owner, nodeKey]);
        node.availableDetails = Object.keys(data);
        // 断开已确认配置的嵌套引用，禁止后续编辑改变同轮回执。
        details.set(node.ref, JSON.parse(JSON.stringify(data)));
      }
      return node;
    });
    result.push({
      title: graph.title, pendingChanges: !!graph.pendingChanges, nodes,
      ...(graph.ignoredEdgeCount ? {ignoredEdgeCount: graph.ignoredEdgeCount} : {}),
      edges: graph.edges.map(({source, target, type, name}) => ({source, target, type, name}))
    });
  }
  return {graphs: result};
}
