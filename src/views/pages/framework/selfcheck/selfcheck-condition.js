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

/** 请求只替换值中的占位符，不解析对象的键。 */
function collectRequestVariables(value, names) {
  if (typeof value === 'string') {
    const pattern = /\$\{([a-zA-Z_][a-zA-Z_0-9]{0,63})\}/g;
    let match;
    while ((match = pattern.exec(value))) names.add(match[1]);
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach(child => collectRequestVariables(child, names));
  }
}

/** 仅识别脚本中直接访问的变量名，跳过注释和普通字符串，不执行用户脚本。 */
function collectScriptVariables(script, names) {
  const pattern = /\/\/[^\n\r]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\bcontext\s*\??\.\s*variables\s*(?:\??\.\s*(\w+)|(?:\?\.)?\[\s*["'](\w+)["']\s*\])/g;
  let match;
  while ((match = pattern.exec(script))) {
    if (match[1] || match[2]) names.add(match[1] || match[2]);
  }
}

/** 已保存的请求是 JSON 文本，草稿中的请求已经解析为对象。 */
function requestValues(request) {
  if (typeof request !== 'string') return request;
  try {
    return JSON.parse(request);
  } catch {
    return request;
  }
}

/** 按执行顺序更新来源，同名输出以后写入的步骤为准。 */
function recordOutputs(sources, item) {
  for (const output of (item.executionConfig || {}).outputs || []) {
    sources.set(output.name, { item, duplicate: sources.has(output.name) });
  }
}

/** 区分同一变量在不同配置中的用途，详情和排序校验共用来源。 */
function stepReferences(item, sources) {
  const config = item.executionConfig || {};
  const rules = config.conditionRules;
  const visual = rules && config.conditionScript && compileCondition(rules) === config.conditionScript;
  const uses = { condition: new Set(), requestparam: new Set(), script: new Set() };
  if (visual) {
    rules.rows.forEach(row => uses.condition.add(row.name));
  } else if (config.conditionScript) {
    collectScriptVariables(config.conditionScript, uses.condition);
  }
  collectRequestVariables(requestValues(item.requestParam), uses.requestparam);
  if (item.verifyScript) collectScriptVariables(item.verifyScript, uses.script);
  const refs = [];
  for (const name of new Set([...uses.condition, ...uses.requestparam, ...uses.script])) {
    const source = sources.get(name);
    // 不锁定原本就没有来源的引用，允许用户通过排序修复。
    if (source) {
      refs.push({
        name,
        producer: source.item,
        unique: !!visual && uses.condition.has(name) && !source.duplicate,
        fields: Object.keys(uses).filter(field => uses[field].has(name))
      });
    }
  }
  return refs;
}

/** 按对象身份匹配尚未保存的步骤，禁用步骤不消费也不产生变量。 */
function stepDependencies(items) {
  const sources = new Map();
  const dependencies = new Map();
  for (const item of items) {
    if (item.isActive !== 1 && item.isActive !== true) continue;
    dependencies.set(item, stepReferences(item, sources));
    recordOutputs(sources, item);
  }
  return dependencies;
}

/** 比较原来的引用和新顺序中的实际来源。 */
function findConflict(dependencies, after) {
  const sources = new Map();
  for (const item of after) {
    if (!dependencies.has(item)) continue;
    for (const { name, producer, unique } of dependencies.get(item)) {
      const next = sources.get(name);
      if (!next || next.item !== producer || (unique && next.duplicate)) return { item, name };
    }
    recordOutputs(sources, item);
  }
  return null;
}

/** 拖拽结束后用当前配置再次确认依赖关系。 */
export function brokenStepDependency(before, after) {
  return findConflict(stepDependencies(before), after);
}

/** 同一对检查项只显示一个序号，详情保留每个变量和使用位置。 */
function addRelation(groups, index, ref) {
  let group = groups.find(entry => entry.index === index);
  if (!group) {
    group = { index, refs: [] };
    groups.push(group);
  }
  group.refs.push(ref);
}

/** 普通依赖由最近的上下游限定位置，同名输出可能产生不连续的可用位置。 */
export function stepRelations(items) {
  const dependencies = stepDependencies(items);
  const indexes = new Map(items.map((item, index) => [item, index]));
  const relations = items.map(() => ({ upstream: [], downstream: [], min: 0, max: items.length - 1 }));
  const outputs = new Map();
  for (const [item, refs] of dependencies) {
    const index = indexes.get(item);
    for (const ref of refs) {
      const from = indexes.get(ref.producer);
      addRelation(relations[index].upstream, from, ref);
      addRelation(relations[from].downstream, index, ref);
      relations[index].min = Math.max(relations[index].min, from + 1);
      relations[from].max = Math.min(relations[from].max, index - 1);
    }
    recordOutputs(outputs, item);
  }
  for (const [item, refs] of dependencies) {
    const index = indexes.get(item);
    const relation = relations[index];
    relation.upstream.sort((a, b) => a.index - b.index);
    const names = [...refs, ...((item.executionConfig || {}).outputs || [])];
    if (!names.some(ref => outputs.get(ref.name).duplicate)) continue;
    // 仅对涉及同名变量的步骤模拟落点，避免重复解析脚本。
    const positions = [];
    const rest = items.slice();
    rest.splice(index, 1);
    for (let i = relation.min; i <= relation.max; i++) {
      rest.splice(i, 0, item);
      if (!findConflict(dependencies, rest)) positions.push(i);
      rest.splice(i, 1);
    }
    relation.min = positions[0];
    relation.max = positions[positions.length - 1];
    if (positions.length !== relation.max - relation.min + 1) relation.positions = positions;
  }
  return relations;
}
