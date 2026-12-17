// 不读取 HTML 正文，只保留组件声明的短文本元数据。
export function stateText(value) {
  return typeof value === 'string' ? value.replace(/<[^>]*>/g, '').trim() : '';
}

// 同一次采集只检查一次共享祖先。不能用尺寸判断，移到 body 的弹窗原位可能是空容器。
export function isVisible(element, cache) {
  if (!element || element.nodeType !== 1 || !element.isConnected) return false;
  if (cache.has(element)) return cache.get(element);
  const style = window.getComputedStyle(element);
  const visible = !element.hidden && style.display !== 'none' && style.visibility !== 'hidden' &&
    style.visibility !== 'collapse' && (!element.parentElement || isVisible(element.parentElement, cache));
  cache.set(element, visible);
  return visible;
}

// 等表单项与控件合并后再补临时标识，避免误报字段缺失或重复。
export function completeState(node, context) {
  if (!node) return null;
  if (!node.name && context.instanceIds.has(node)) {
    node.name = node.type + '_' + context.instanceIds.get(node);
    context.warn('missing-name', node.name);
  }
  if (node.children) {
    const names = new Set();
    node.children.forEach(child => {
      completeState(child, context);
      if (child.name && names.has(child.name)) context.warn('duplicate-name', child.name);
      names.add(child.name);
    });
  }
  return node;
}
