import {safeDisplayText} from './display-policy.js';
import {isVisible} from './state-filter.js';
import {sensitive, visibleText} from './visible-text.js';

// 用已渲染的 Vue 节点确认声明来源，避免 v-html 正文伪造分组、字段或授权标记。
export function collectDeclaredGroups(vm, root, ctx) {
  const config = vm.pageState || {};
  if (process.env.NODE_ENV !== 'development' || config.ignore || config.sensitive || config.readable === false ||
    ctx.region.status || ctx.inTable || !root || (!root.matches('[data-page-group]') && !root.querySelector('[data-page-group]'))) return;
  const groups = [];
  // 穿透布局和插槽，但不跨入独立感知组件、隐藏区域或其他弹窗。
  function walk(node, group, item) {
    if (!node?.tag) return;
    const attrs = node.data?.attrs || {};
    if (attrs['data-page-ignore'] != null || attrs.hidden === true || attrs['aria-hidden'] === 'true') return;
    const child = node.componentInstance;
    if (child) {
      if (!child.$options.pageStateProvider && !child._inactive && !child._isDestroyed && !child.pageState?.ignore && !child.pageState?.sensitive) {
        walk(child._vnode, group, item);
      }
      return;
    }
    const el = node.elm;
    if (['button', 'table', 'script', 'style', 'svg', 'canvas'].includes(node.tag)) return;
    if (attrs['data-page-group'] != null) {
      if (!root.contains(el) || !isVisible(el, ctx.visibility)) return;
      group = {title: safeDisplayText(attrs['data-page-group']), columns: new Map(), items: [], truncated: false};
      groups.push(group);
      item = null;
    }
    if (group && attrs['data-page-title'] != null && !item) {
      group.title = safeDisplayText(visibleText(el, ctx));
      return;
    }
    if (group && attrs['data-page-item'] != null) {
      if (!isVisible(el, ctx.visibility)) return;
      item = new Map();
      group.items.push(item);
      if (group.items.length > 50) return;
    }
    const key = attrs['data-page-field'];
    if (item && key) {
      const label = String(attrs['data-page-label'] || key).trim();
      if (!label) return;
      if (!root.contains(el) || sensitive.test(key + ' ' + label) || !isVisible(el, ctx.visibility)) return;
      const chars = Array.from(safeDisplayText(visibleText(el, ctx, [key])));
      if (chars.length > 500) group.truncated = true;
      group.columns.set(key, label.slice(0, 128));
      item.set(key, chars.slice(0, 500).join(''));
      return;
    }
    node.children?.forEach(n => walk(n, group, item));
  }
  walk(vm._vnode);
  for (const group of groups) {
    const keys = [...group.columns.keys()];
    const rows = [];
    for (const [i, item] of group.items.entries()) {
      const values = keys.map(key => item.get(key) || '');
      if (values.some(Boolean)) rows.push({rowNumber: i + 1, values});
      if (rows.length === 50) break;
    }
    if (!rows.length) continue;
    // 复用列表协议，所有分组与表格共享最终行数和字节预算。
    ctx.region.tables.push({
      type: 'card', name: 'group_' + ctx.region.tables.length, title: group.title.slice(0, 128),
      scope: 'currentPage', loadedCount: group.items.length, selectedCount: 0, includedCount: rows.length,
      columns: [...group.columns.values()], rows, truncated: group.truncated || rows.length < group.items.length
    });
  }
}
