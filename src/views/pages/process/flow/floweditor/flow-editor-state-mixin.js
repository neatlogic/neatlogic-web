import BaseStateMixin from '@/resources/page-state/mixins/base-state-mixin.js';
import elements from './element/components/index.js';
import { createElementStateFactory } from './element/core/ElementStateFactory.js';
import { safeText } from './element/state/node-state.js';

const describeNode = createElementStateFactory(elements);

// 表单组件及当前规则面板只有部分属性用于解析，剔除表单值和请求配置。
function fieldIndex(items) {
  const fields = new Map();
  if (!Array.isArray(items)) return fields;
  for (const field of items) {
    if (!field) continue;
    const info = {
      label: field.label, handler: field.handler, config: {type: field.config?.type},
      expressionList: field.expressionList?.map(({expression, expressionName}) => ({expression, expressionName}))
    };
    if (field.uuid) fields.set(field.uuid, info);
    if (field.name) fields.set(field.name, info);
  }
  return fields;
}

export default {
  mixins: [BaseStateMixin],
  methods: {
    // 只在提问时读取当前 X6 实例，不序列化画布、触发节点校验或回写面板。
    nlPageGetSelfState(context) {
      const state = this.pageState;
      if (!state?.graphId || state.ignore || state.sensitive || state.readable === false) return null;
      const graph = this.graph;
      if (state.loading || !graph) {
        context.region.status = 'loading';
        return null;
      }
      const nodes = graph.getNodes();
      const ids = new Map(nodes.map((node, index) => [node.id, 'N' + (index + 1)]));
      const links = new Map(nodes.map(node => [node.id, {sources: [], targets: []}]));
      const selected = new Set((graph.getSelectedCells?.() || []).map(cell => cell.id));
      const edges = [];
      const allEdges = graph.getEdges();
      for (const edge of allEdges) {
        if (edge === this.drawingEdge) continue;
        const from = edge.getSourceCellId();
        const to = edge.getTargetCellId();
        if (!ids.has(from) || !ids.has(to)) continue;
        const source = ids.get(from);
        const target = ids.get(to);
        links.get(from).targets.push(target);
        links.get(to).sources.push(source);
        edges.push({source, target, type: safeText(edge.getProp('type')), name: safeText(edge.getData()?.name ?? edge.getProp('name'))});
      }
      const wrapper = state.getPanel?.();
      const panel = wrapper?.$refs?.nodeSetting?.nlPageGetConfirmedState?.();
      const activeId = panel?.nodeId === wrapper?.nodeConfig?.uuid ? panel?.nodeId : null;
      const fields = fieldIndex(state.getFields?.() || []);
      const panelFields = panel?.fields ? fieldIndex(panel.fields) : null;
      const snapshot = nodes.map(node => {
        const data = node.getData() || {};
        const active = node.id === activeId;
        const config = {...data.stepConfig};
        if (active && panel) Object.assign(config, panel.config);
        // 插件只获得独立配置副本和只读查询能力，不传画布或组件实例。
        return describeNode({
          id: ids.get(node.id), name: data.name ?? node.getProp('name'), type: data.type ?? node.getProp('type'),
          handler: data.handler ?? node.getProp('handler'), selected: selected.has(node.id),
          ...links.get(node.id), config: JSON.parse(JSON.stringify(config)),
          ids: {get: key => ids.get(key)},
          fields: {get: key => (active && panelFields?.get(key)) || fields.get(key)}
        });
      });
      context.nlPageAddGraph(state.graphId, {
        title: safeText(state.title), nodes: snapshot, edges, ignoredEdgeCount: allEdges.length - edges.length,
        pendingChanges: ids.has(activeId) && !!panel?.pendingChanges
      }, {
        // 原始标识只供本地生成版本关联键，未保存的新图以开始节点区分。
        objectKey: state.objectKey || nodes.find(node => node.getProp?.('handler') === 'start')?.id,
        nodeKeys: nodes.map(node => node.id)
      });
      return null;
    },
    // 禁止递归采集图形内部模板。
    nlPageGetChildrenState() {
      return [];
    }
  }
};
