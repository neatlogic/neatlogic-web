// 已绑定的项目根插件不能再作为项目独有插件停用，绑定只在选中对应配置时提交。
export function activeBindings(project) {
  const bindings = {};
  project.selected.forEach(key => {
    if (project.bindings[key]) bindings[key] = project.bindings[key];
  });
  return bindings;
}

// 服务端保留业务匹配和校验逻辑，前端只提交确认的差异键和映射。
export function selectionOf(project) {
  return { projectId: project.projectId, selected: project.selected.slice(), bindings: activeBindings(project) };
}

// 已绑定的历史插件由匹配操作覆盖，暂时移除对应的停用项，保留原始差异供解除绑定时恢复。
export function visibleItems(project) {
  const targets = new Set(Object.values(activeBindings(project)).filter(uuid => uuid !== 'new'));
  if (!targets.size) return project.items;
  return project.items.filter(item => {
    if (item.type !== 'event' || item.action !== 'disable') return true;
    return !targets.has(item.key.split(':project:').pop());
  });
}

// 重试只使用服务端重新预览后确认可复用的范围，禁止将旧覆盖变为停用。
export function prepareProject(data, previous, retry = false) {
  const items = data.items || [];
  const selected = retry ? data.selected || [] : previous ? previous.selected : [];
  const project = {
    ...data,
    items,
    selected: [],
    bindings: { ...(retry || !previous ? data.bindings : previous.bindings) }
  };
  project.selected = items.filter(item => {
    if (item.blocked || item.action === 'conflict' || !selected.includes(item.key)) return false;
    if (retry || !previous) return true;
    const old = previous.items.find(row => row.key === item.key);
    return old && (item.action === 'disable') === (old.action === 'disable');
  }).map(item => item.key);
  const chosen = new Set(project.selected);
  project.selected = visibleItems(project).filter(item => chosen.has(item.key)).map(item => item.key);
  return project;
}
