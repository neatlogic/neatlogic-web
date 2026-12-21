import {collectDeclaredGroups} from '@/resources/page-state/declared-groups.js';
import {collectChildren} from '@/resources/page-state/state-collector.js';
import {safeField, scalar} from '../fields.js';
import {projectRows} from './plot.js';

// 文本组件仅展示一段正文。数字组件的静态名称和值分别存放在两行。
export function textContent({chart, fields}) {
  return projectRows(fields, [{text: chart.content}]);
}

// 使用实际绑定到文字和数值区域的数据，不从容器拼接文本。
export function indicators({chart, fields}) {
  return projectRows(fields, chart.data, 'number');
}

// 仅保留用户看到的值。选择器缺少展示名称时不回退到选项主键。
function addFields(node, groups) {
  if (node.capabilities && node.inputType !== 'password') {
    const label = scalar(node.label || node.name);
    const display = node.displayValue ?? (['input', 'number', 'filter', 'switch'].includes(node.type) ? node.value : null);
    const value = Array.isArray(display) ? display.map(scalar).filter(Boolean).join(', ') : scalar(display);
    if (label && value != null && value !== '' && scalar(value) != null) groups.push({columns: [label], rows: [[value]]});
  }
  node.children?.forEach(child => addFields(child, groups));
}

// 使用隔离区域复用表格、展示分组、选择器等标准组件的可见性与敏感字段规则。
export function nestedContent({chart, context, table}) {
  const region = {tables: []};
  const local = {...context, region, readonly: true, inChart: true, targets: undefined, layers: []};
  if (table) {
    // 数据仓库使用无语义的 field_ 编号，只为这个表格授权审核过名称及标签的显示列。
    const target = chart.$refs.table;
    if (!target || target.tbodyList !== chart.tableData.tbodyList) return {status: 'loading'};
    local.tableColumns = new Map([[target, chart.theadList.filter(safeField).map(head => head.key)]]);
  }
  const children = collectChildren(chart, local);
  if (!table) collectDeclaredGroups(chart, chart.$el, local);
  if (region.status) return {status: region.status === 'loading' ? 'loading' : 'unavailable'};
  const groups = [];
  for (const item of region.tables) {
    const columns = item.columns.map(scalar);
    if (!columns.every(Boolean)) continue;
    const rows = item.rows.map(row => row.values.map(scalar)).filter(row => row.some(value => value != null));
    if (rows.length) groups.push({columns, rows, count: Math.max(rows.length, item.selectedCount || item.loadedCount || 0), truncated: item.truncated});
  }
  children.forEach(child => addFields(child, groups));
  return groups.length ? {status: 'ready', groups} : {status: 'unavailable'};
}
