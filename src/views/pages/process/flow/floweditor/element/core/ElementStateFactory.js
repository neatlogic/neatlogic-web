import { baseState } from '../state/node-state.js';

// 复用渲染注册集合，纯类型和具体处理器分别匹配。组合结果只缓存能力，不缓存节点数据。
export function createElementStateFactory(elements) {
  const types = new Map();
  const handlers = new Map();
  const cache = new Map();
  for (const item of elements) {
    const registry = item.handler ? handlers : types;
    const key = item.handler || item.type;
    if (key && !registry.has(key)) registry.set(key, item);
  }

  // 只按实际匹配到的定义缓存，避免未知处理器名称长期积累。
  function compose(type, handler) {
    const common = types.get(type);
    const specific = handlers.get(handler);
    if (!cache.has(common)) cache.set(common, new Map());
    const variants = cache.get(common);
    if (!variants.has(specific)) {
      const blocks = new Map();
      for (const item of [common, specific]) {
        for (const block of item?.nlPageStateMixins || []) {
          if (block?.key && !['id', 'name', 'type', 'handler', 'selected', 'details', '__proto__', 'constructor', 'prototype'].includes(block.key)) {
            blocks.set(block.key, block);
          }
        }
      }
      variants.set(specific, [...blocks.values()]);
    }
    return variants.get(specific);
  }

  // 每个节点独立投影。单个扩展读取异常时，保留结构和其他可用详情。
  return function nlPageDescribeNode(context) {
    const node = baseState.nlPageGetState(context);
    for (const block of compose(context.type, context.handler)) {
      try {
        const value = block.nlPageGetState(context);
        if (value != null) node.details[block.key] = JSON.parse(JSON.stringify(value));
      } catch {
        node.details[block.key] = { unavailable: true };
      }
    }
    return node;
  };
}
