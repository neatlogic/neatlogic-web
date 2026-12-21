// 只在活动层定位唯一表单，嵌套表单的字段不能由外层名称寻址。
function findForms(node, name) {
  if (!node) return [];
  if (node.type === 'form' && node.name === name) return [node];
  return (node.children || []).flatMap(child => findForms(child, name));
}

// 只比较支持的基本类型和选择器标识列表，保留 0、false 和空字符串的区别。
function sameValue(previous, value) {
  if (!Array.isArray(previous)) return previous === value;
  return Array.isArray(value) && previous.length === value.length && previous.every((item, index) => item === value[index]);
}

// 先核对整批输入，再通过控件自己的变更入口写入。异步查询期间发生的编辑优先。
export async function fillForm(snapshot, scope, name, values, isCurrent = () => true) {
  const updated = [];
  const errors = [];
  const result = async() => ({ ok: !errors.length, updated, errors, state: await snapshot({ activeOnly: true, formsOnly: true }) });
  const targets = new WeakMap();
  const read = () => snapshot({ activeOnly: true, formsOnly: true }, undefined, targets);
  const forms = findForms(await read(), name);
  if (typeof name !== 'string' || !name || !values || typeof values !== 'object' || Array.isArray(values) || !Object.keys(values).length) {
    errors.push({ code: 'invalid-request' });
  } else if (forms.length !== 1 || !forms[0].editable) {
    errors.push({ code: 'form-unavailable' });
  }
  if (errors.length) return result();

  const pending = [];
  for (const [field, value] of Object.entries(values)) {
    const matches = (forms[0].children || []).filter(node => node.name === field);
    const node = matches[0];
    const writer = targets.get(node);
    if (matches.length !== 1 || !node.writable || !node.editable || !writer) {
      errors.push({ field, code: 'field-unavailable' });
      continue;
    }
    if (node.value !== undefined && sameValue(node.value, value)) continue;
    try {
      const plan = writer.actions.selectOptions
        ? await scope.prepare(writer, value, node.multiple)
        : {apply: await writer.prepare(value)};
      if (plan.apply) pending.push({field, node, writer, ...plan});
      else errors.push({field, code: plan.code || 'invalid-value'});
    } catch {
      errors.push({ field, code: 'prepare-failed' });
    }
  }
  if (errors.length || !pending.length) return result();

  // 每次写入前等待上一个字段的 Vue 联动，避免写入已隐藏、禁用或重新挂载的控件。
  for (const [index, { field, apply }] of pending.entries()) {
    const current = findForms(await read(), name);
    const fields = current.length === 1 && current[0].editable ? current[0].children || [] : [];
    const changed = pending.slice(index).find(entry => {
      const matches = fields.filter(item => item.name === entry.field);
      return (entry.valid && !entry.valid()) || matches.length !== 1 || targets.get(matches[0])?.field !== entry.writer.field ||
        JSON.stringify(matches[0]) !== JSON.stringify(entry.node);
    });
    if (!isCurrent()) {
      errors.push({ field, code: 'cancelled' });
      break;
    }
    if (changed) {
      errors.push({ field: changed.field, code: 'state-changed' });
      break;
    }
    try {
      apply();
      updated.push(field);
    } catch {
      errors.push({ field, code: 'write-failed' });
      break;
    }
  }
  return result();
}

// 仅允许在当前活动层唯一可写的选择器中搜索，复用组件的范围和权限过滤。
export async function searchOptions(snapshot, scope, form, field, keyword) {
  if (typeof keyword !== 'string' || !keyword.trim() || keyword.length > 100) return {options: [], code: 'invalid-keyword'};
  const targets = new WeakMap();
  const forms = findForms(await snapshot({activeOnly: true, formsOnly: true}, undefined, targets), form);
  if (forms.length !== 1 || !forms[0].editable) return {options: [], code: 'form-unavailable'};
  const matches = (forms[0].children || []).filter(node => node.name === field);
  const node = matches[0];
  const writer = targets.get(node);
  if (matches.length !== 1 || !node.writable || !node.editable || !writer?.actions.searchOptions) {
    return {options: [], code: 'search-unavailable'};
  }
  return scope.search(writer, keyword.trim());
}
