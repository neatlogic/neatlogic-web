// 每片预留工具回执外壳的空间。所有分类共享请求的明细预算。
const encoder = new TextEncoder();
const bytes = value => encoder.encode(JSON.stringify(value)).length;
const maxPart = 30 * 1024;

// 分片只接受等宽的完整数据行，避免宽字符或单行超长破坏 JSON。
function * splitRows({columns, rows}) {
  const base = bytes({columns, rows: []});
  let size = base;
  let part = [];
  for (const row of rows) {
    const length = bytes(row);
    if (length + base > maxPart) {
      if (part.length) yield {columns, rows: part};
      return;
    }
    if (size + length + 1 > maxPart) {
      yield {columns, rows: part};
      part = [];
      size = base;
    }
    size += length + (part.length ? 1 : 0);
    part.push(row);
  }
  if (part.length) yield {columns, rows: part};
}

// 只在选择活动层后调用组件提供者，未选择的画布不进入详情或版本身份。
export function projectCharts(region, root, details, identity) {
  if (region.status) return {};
  const scopes = region.chartScopes || [];
  const sources = region.charts || [];
  const owners = new Map();
  const keyCounts = new Map();
  // 同名组件只在不同画布间可区分。缺少主键或同一画布内重复时仅保留摘要。
  for (const scope of scopes) owners.set(JSON.stringify(scope.objectKey), scope.objectKey);
  for (const {owner, key} of sources) {
    owners.set(JSON.stringify(owner), owner);
    const id = JSON.stringify([owner, key]);
    keyCounts.set(id, (keyCounts.get(id) || 0) + 1);
  }
  if (identity && owners.size) identity.chartOwner = owners.size === 1 ? owners.values().next().value : [...owners.values()];
  if (!sources.length) return scopes.some(scope => scope.count) ? {status: 'loading'} : {};
  let remaining = 1024 * 1024 - bytes(Object.fromEntries(details || []));
  let sequence = 0;
  // 同序时使用稳定的挂载顺序，不改变组件列表。
  const ordered = sources.slice().sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) ||
    (a.base.grid?.y ?? Infinity) - (b.base.grid?.y ?? Infinity) || (a.base.grid?.x ?? Infinity) - (b.base.grid?.x ?? Infinity));
  const charts = ordered.map(({owner, key, collect, base}, index) => {
    const chart = {...base, id: 'W' + (index + 1)};
    let result;
    try {
      result = collect();
    } catch {
      return {...chart, status: 'unavailable'};
    }
    const {groups = [], stats, ...state} = result;
    Object.assign(chart, state);
    if (chart.status !== 'ready') return chart;
    const count = groups.reduce((sum, group) => sum + (group.count ?? group.rows.length), 0);
    const summary = chart.summary = {count, includedCount: 0};
    if (stats?.length) summary.stats = stats.slice(0, 12);
    chart.truncated = stats?.length > 12 || groups.some(group => group.truncated);
    if (details && key && keyCounts.get(JSON.stringify([owner, key])) === 1) {
      const parts = [];
      for (const [groupIndex, group] of groups.entries()) {
        let partIndex = 0;
        for (const part of splitRows(group)) {
          const ref = 'C' + (sequence + 1);
          const length = bytes(ref) + 1 + bytes(part) + (details.size ? 1 : 0);
          if (length > remaining) break;
          remaining -= length;
          sequence++;
          const from = summary.includedCount + 1;
          summary.includedCount += part.rows.length;
          parts.push({ref, from, to: summary.includedCount});
          details.set(ref, part);
          identity?.nodes.set(ref, ['charts', owner, key, groupIndex, partIndex++]);
        }
      }
      if (parts.length) chart.parts = parts;
    }
    if (summary.includedCount < count) chart.truncated = true;
    return chart;
  });
  return {charts};
}
