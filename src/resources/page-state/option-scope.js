// 一个作用域对应一次 AI 对话请求，控制台默认按路由使用，不持有已卸载实例。
export function createOptionScope(currentRoute) {
  const entries = new WeakMap();

  // 搜索条件只用于本地比较，范围改变后旧候选不能复用。
  function entryFor({field, actions}) {
    const route = currentRoute();
    const scope = JSON.stringify(actions.scope?.());
    let entry = entries.get(field);
    if (!entry || entry.route !== route || entry.scope !== scope) {
      entry = {route, scope, items: new Map()};
      entries.set(field, entry);
    }
    return entry;
  }

  return {
    // 原始对象只留在当前组件的缓存中，对外只提供展示和选择所需的属性。
    async search(writer, keyword) {
      const entry = entryFor(writer);
      const result = await writer.actions.searchOptions(keyword);
      if (entry !== entryFor(writer)) return {options: [], code: 'state-changed'};
      const options = [];
      for (const item of result.options) {
        if (item.value == null) continue;
        // 同一范围再次搜索发现候选被禁用时，旧结果同步失效。
        if (writer.actions.isDisabled?.(item)) {
          entry.items.delete(item.value);
          continue;
        }
        entry.items.set(item.value, item);
        options.push({value: item.value, text: item.text, path: writer.actions.optionPath?.(item) || ''});
      }
      return {options, more: !!result.more};
    },

    // 优先已选项，其次本轮候选；仅显式提供安全回显能力时才解析陌生标识。
    async prepare(writer, value, multiple) {
      const {actions} = writer;
      const keys = multiple ? value : [value];
      if (!Array.isArray(keys) || new Set(keys).size !== keys.length ||
        !keys.every(key => typeof key === 'string' || Number.isFinite(key))) return {code: 'invalid-value'};
      const entry = entryFor(writer);
      const selected = new Map(actions.selectedOptions().map(item => [item.value, item]));
      // 替换多选结果时也不能移除已锁定的选项。
      if (multiple && [...selected.values()].some(item => actions.isDisabled?.(item) && !keys.includes(item.value))) return {code: 'field-unavailable'};
      const missing = keys.filter(key => !selected.has(key) && !entry.items.has(key));
      if (missing.length && actions.resolveOptions) {
        const resolved = await actions.resolveOptions(missing);
        for (const item of resolved) {
          if (missing.includes(item.value)) entry.items.set(item.value, item);
        }
      }
      const items = keys.map(key => selected.get(key) || entry.items.get(key));
      if (items.some(item => !item)) return {code: 'search-required'};
      if (items.some(item => (!multiple || !selected.has(item.value)) && actions.isDisabled?.(item))) return {code: 'field-unavailable'};
      return {
        valid: () => entry === entryFor(writer),
        apply: () => actions.selectOptions(items)
      };
    }
  };
}
