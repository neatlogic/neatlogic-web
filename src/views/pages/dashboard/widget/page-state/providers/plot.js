import {scalar} from '../fields.js';

// 只对具有数值语义的同一系列计算极值。保留数值零，不把缺失值转成零。
function statistics(fields, rows, measure, series) {
  const index = fields.findIndex(field => field.key === measure);
  if (index < 0) return [];
  const grouping = fields.findIndex(field => field.key === series);
  // 只有所有有效点的时间格式一致且可排序时，才提供范围和最新值。
  const dimension = fields.findIndex(field => field.key === (measure === 'xField' ? 'yField' : 'xField'));
  const ranges = new Map();
  for (const row of rows) {
    const value = row[index];
    if (!Number.isFinite(value)) continue;
    const label = row[grouping] ?? '';
    const date = row[dimension];
    if (!ranges.has(label)) ranges.set(label, {min: value, max: value, count: 0, dated: true, first: date, last: date});
    const range = ranges.get(label);
    if (range.dated) {
      range.dated = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/.test(date) &&
        Number.isFinite(Date.parse(date)) && date.length === range.first?.length && date[10] === range.first[10];
      if (range.dated) {
        if (date < range.first) range.first = date;
        if (date >= range.last) {
          range.latest = range.count && date === range.last ? undefined : value;
          range.last = date;
        }
      }
    }
    range.min = Math.min(range.min, value);
    range.max = Math.max(range.max, value);
    range.count++;
  }
  return [...ranges].map(([label, range]) => {
    const stats = [label, fields[index].label, 'n=' + range.count, 'min=' + range.min, 'max=' + range.max];
    if (range.dated) {
      stats.push(range.first + ' ~ ' + range.last);
      if (range.latest !== undefined) stats.push('latest=' + range.latest);
    }
    return scalar(stats.filter(v => v !== '').join(' '));
  }).filter(Boolean);
}

// 图例过滤后使用图层实际展示的记录。没有过滤时使用交给绘图库的最终数据，避免再次执行会修改原数组的 finalData。
function displayed(plot) {
  if (!plot?.chart || plot.chart.destroyed) return null;
  const chart = plot.chart;
  const views = [chart, ...(chart.views || [])];
  const filtered = views.filter(view => Object.keys(view.getOptions?.()?.filters || {}).length);
  if (filtered.length) return views.length === 1 ? chart.getData?.() : null;
  return plot.options?.data;
}

// 按字段角色选择展示值，不复制原始对象。单元格含不安全内容时整行排除并标明范围。
export function projectRows(fields, records, measure, series) {
  if (!Array.isArray(records) || !fields.length || fields.some(field => !field.label || !field.allowed)) return {status: 'unavailable'};
  if (!records.length) return {status: 'empty'};
  const rows = [];
  for (const record of records) {
    const values = fields.map(field => scalar(record[field.key]));
    if (values.every(value => value === null)) continue;
    if (values.some((value, index) => value === null && record[fields[index].key] != null && record[fields[index].key] !== '')) continue;
    rows.push(values);
  }
  if (!rows.length) return {status: 'unavailable'};
  return {
    status: 'ready',
    groups: [{columns: fields.map(field => field.label), rows, count: records.length, truncated: rows.length < records.length}],
    stats: statistics(fields, rows, measure, series)
  };
}

// 共用维度、指标、系列及权重投影，不依赖不同图形的 SVG 或画布结构。
export function plotRows(measure, series) {
  return ({chart, fields}) => projectRows(fields, displayed(chart.plot), measure, series);
}

// 以当前展示的扇区为分母。部分排除、负数或全零时不推算占比。
export function pie({chart, fields}) {
  const result = projectRows(fields, displayed(chart.plot), 'angleField');
  const group = result.groups?.[0];
  if (!group || group.truncated) return result;
  const index = fields.findIndex(field => field.key === 'angleField');
  if (!group.rows.every(row => Number.isFinite(row[index]) && row[index] >= 0)) return result;
  const total = group.rows.reduce((sum, row) => sum + row[index], 0);
  if (total > 0 && Number.isFinite(total)) {
    group.columns.push('%');
    for (const row of group.rows) row.push(Number((100 * (row[index] / total)).toFixed(4)));
  }
  return result;
}

// 柱线图渲染时补齐缺失的日期和系列。仅保留存在对应业务记录的点，保留实际零值。
export function dualAxes({chart, fields}) {
  const data = displayed(chart.plot);
  if (!Array.isArray(data) || !data.every(Array.isArray)) return {status: 'unavailable'};
  const key = row => JSON.stringify([row.type, row.xField, row.type === 'line' ? row.seriesField : null]);
  const actual = new Set(chart.data.map(key));
  const groups = [];
  const stats = [];
  for (const series of data) {
    const rows = series.filter(row => actual.has(key(row)));
    if (!rows.length) continue;
    const result = projectRows(fields, rows, 'yField', 'seriesField');
    if (!result.groups) return result;
    groups.push(...result.groups);
    stats.push(...result.stats.map(text => scalar(rows[0].type + ' ' + text)).filter(Boolean));
  }
  return groups.length ? {status: 'ready', groups, stats} : {status: 'empty'};
}

// 进度图直接读取绘图库接收的比例，避免把 0.5 当成 0.5%。
export function percent({chart, fields}) {
  const value = chart.plot?.options?.percent;
  if (!Number.isFinite(value)) return {status: 'unavailable'};
  const percentText = Number((value * 100).toFixed(6)) + '%';
  const result = projectRows(fields, [{number: percentText}]);
  if (result.status === 'ready') result.stats = [percentText];
  return result;
}
