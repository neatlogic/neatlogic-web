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
  if (!region.chartScope || region.status) return {};
  const owner = region.chartScope.objectKey;
  if (identity) identity.chartOwner = owner;
  const sources = region.charts || [];
  // 单个隐藏组件不影响已挂载的其他组件。整个区域尚未挂载时不把它报告为空画布。
  if (region.chartScope.count && !sources.length) return {status: 'loading'};
  if (!sources.length) return {};
  let remaining = 1024 * 1024 - bytes(Object.fromEntries(details || []));
  let sequence = 0;
  const charts = sources.sort((a, b) => a.order - b.order).map(({key, collect, base}, index) => {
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
    if (details && key) {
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
