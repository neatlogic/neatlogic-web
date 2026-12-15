// 与执行引擎一致，变量仅允许使用安全标识符。
export function validVariable(name) {
  return typeof name === 'string' && /^[a-zA-Z_][a-zA-Z_0-9]{0,63}$/.test(name) && !['constructor', '__proto__', 'prototype'].includes(name);
}

/** 仅列出已启用步骤声明的输出。同名变量运行时可能被覆盖，不能按步骤唯一定位。 */
export function variableGroups(items, schemas) {
  const groups = [];
  const counts = new Map();
  (items || []).forEach((item, index) => {
    if (item.isActive !== 1 && item.isActive !== true) return;
    const outputs = (item.executionConfig && item.executionConfig.outputs) || [];
    const fields = schemas.get(item.apiToken) || [];
    const children = outputs.map(output => {
      const field = fields.find(f => 'response.' + f.path === output.path);
      counts.set(output.name, (counts.get(output.name) || 0) + 1);
      return {
        value: output.name,
        text: output.name,
        path: output.path,
        type: field && field.typeDisplay,
        description: field && field.descriptionText
      };
    });
    if (children.length) {
      groups.push({ value: index + 1, text: (index + 1) + '. ' + (item.apiName || item.apiToken), children });
    }
  });
  for (const group of groups) {
    for (const variable of group.children) variable._disabled = counts.get(variable.value) > 1;
  }
  return groups;
}

/** 将可视化规则转为原有前置脚本。仅使用固定运算符和转义后的字面量，缺失值只满足“为空”。 */
export function compileCondition(rules) {
  if (!rules || !['all', 'any'].includes(rules.join) || !Array.isArray(rules.rows) || !rules.rows.length) return '';
  const expressions = [];
  for (const row of rules.rows) {
    if (!row || !validVariable(row.name)) return '';
    const ref = 'context.variables.' + row.name;
    const present = `(${ref} != null && ${ref} !== "")`;
    let expression;
    if (row.operator === 'empty' || row.operator === 'notempty') {
      expression = row.operator === 'empty' ? '!' + present : present;
    } else {
      if (typeof row.value !== 'string' || !row.value.trim()) return '';
      const literal = JSON.stringify(row.value).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
      let comparison;
      switch (row.operator) {
        case 'eq':
        case 'ne':
          comparison = `String(${ref}) ${row.operator === 'eq' ? '===' : '!=='} ${literal}`;
          break;
        case 'contains':
          comparison = `String(${ref}).indexOf(${literal}) >= 0`;
          break;
        case 'gt':
        case 'lt':
          if (!Number.isFinite(Number(row.value))) return '';
          comparison = `Number(${ref}) ${row.operator === 'gt' ? '>' : '<'} Number(${literal})`;
          break;
        default:
          return '';
      }
      expression = `(${present} && ${comparison})`;
    }
    expressions.push(expression);
  }
  return 'return ' + expressions.join(rules.join === 'all' ? ' && ' : ' || ') + ';';
}

/** 重排、删除或禁用步骤后，重新检查可视化条件是否仍有唯一的上游来源。 */
export function invalidConditionStep(items) {
  const counts = new Map();
  for (const [index, item] of items.entries()) {
    if (item.isActive !== 1 && item.isActive !== true) continue;
    const config = item.executionConfig || {};
    if (config.conditionRules && compileCondition(config.conditionRules) === config.conditionScript &&
      (!config.conditionScript || config.conditionRules.rows.some(row => counts.get(row.name) !== 1))) {
      return index + 1;
    }
    for (const output of config.outputs || []) counts.set(output.name, (counts.get(output.name) || 0) + 1);
  }
  return 0;
}
